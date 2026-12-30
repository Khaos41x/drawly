import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { acrescentar, blocosDe, mudarBlocos, textoDe } from "./documento.mjs";
import { aplicarMudancas } from "./kanban.mjs";

export const PASTA = process.env.DRAWLY_MCP_PASTA || path.join(homedir(), ".drawly-mcp");
const LIMITE_CENA = 5 * 1024 * 1024;
const BUCKET = "quadros-imagens";
const METADADOS =
  "id,proprietario_id,pasta_id,titulo,revisao,estado,colaborativo,criado_em,atualizado_em";

export function lerJson(nome) {
  try {
    return JSON.parse(readFileSync(path.join(PASTA, nome), "utf8"));
  } catch (erro) {
    if (erro.code === "ENOENT") return null;
    throw erro;
  }
}
export function gravarJson(nome, valor) {
  const destino = path.join(PASTA, nome);
  mkdirSync(path.dirname(destino), { recursive: true, mode: 0o700 });
  const temporario = `${destino}.${process.pid}.tmp`;
  writeFileSync(temporario, JSON.stringify(valor), { mode: 0o600 });
  chmodSync(temporario, 0o600);
  // No Windows, trocar um arquivo que alguém está lendo falha por um instante.
  for (let tentativa = 1; ; tentativa++)
    try {
      return renameSync(temporario, destino);
    } catch (erro) {
      if (erro.code !== "EPERM" || tentativa >= 20) throw erro;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15);
    }
}

const armazenamento = {
  getItem: (chave) => lerJson("sessao.json")?.[chave] ?? null,
  setItem: (chave, valor) => gravarJson("sessao.json", { ...lerJson("sessao.json"), [chave]: valor }),
  removeItem: (chave) => {
    const { [chave]: _, ...resto } = lerJson("sessao.json") ?? {};
    gravarJson("sessao.json", resto);
  },
};

export function criarCliente() {
  // Valores públicos, os mesmos do site. O acesso é o da conta que entrou, sob RLS.
  process.loadEnvFile(fileURLToPath(new URL("../.env.vercel", import.meta.url)));
  return createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      flowType: "pkce",
      storage: armazenamento,
      persistSession: true,
      detectSessionInUrl: false,
      // Renova só quando usado: vários processos do MCP dividem a mesma sessão.
      autoRefreshToken: false,
    },
  });
}

export class ErroNuvem extends Error {
  constructor({ message, code }) {
    super(message);
    this.code = code;
  }
}

export class Nuvem {
  constructor(cliente) {
    this.cliente = cliente;
    this.imagens = new Map();
  }
  async conta() {
    const { data, error } = await this.cliente.auth.getSession();
    if (error || !data.session)
      throw new Error('Ninguém entrou no Drawly por este MCP. Use a ferramenta "entrar".');
    return data.session.user;
  }
  async #pedir(consulta) {
    const { data, error } = await consulta;
    if (error) throw new ErroNuvem(error);
    return data;
  }
  async #rpc(nome, argumentos) {
    const dados = await this.#pedir(this.cliente.rpc(nome, argumentos));
    return Array.isArray(dados) ? dados[0] : dados;
  }
  async listar() {
    await this.conta();
    const [quadros, pastas] = await Promise.all([
      this.#pedir(this.cliente.from("quadros").select(METADADOS).order("atualizado_em", { ascending: false })),
      this.#pedir(this.cliente.from("pastas").select("id,nome,proprietario_id").order("nome")),
    ]);
    return { quadros: quadros.filter((q) => q.estado === "ativo"), pastas };
  }
  async abrir(id) {
    await this.conta();
    const [quadro] = await this.#pedir(this.cliente.from("quadros").select("*").eq("id", id));
    if (!quadro) throw new Error("Quadro não encontrado, ou esta conta não tem acesso a ele.");
    if (quadro.estado !== "ativo") throw new Error("Este quadro está sendo excluído.");
    return quadro;
  }
  async criar(titulo, pastaId) {
    await this.conta();
    return this.#rpc("criar_quadro", {
      p_id: crypto.randomUUID(),
      p_titulo: titulo,
      p_operacao_id: crypto.randomUUID(),
      p_pasta_id: pastaId ?? null,
    });
  }
  async organizar(quadro, { titulo, pastaId }) {
    return this.#rpc("atualizar_quadro", {
      p_id: quadro.id,
      p_revisao: quadro.revisao,
      p_operacao_id: crypto.randomUUID(),
      p_titulo: titulo ?? quadro.titulo,
      p_pasta_id: pastaId === undefined ? quadro.pasta_id : pastaId,
    });
  }
  /** Guarda uma imagem no Storage do quadro. Repetir com os mesmos bytes não duplica. */
  async enviarImagem(quadro, { id, tipo, base64, criado }) {
    const bytes = Buffer.from(base64, "base64");
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const { error } = await this.cliente.storage
      .from(BUCKET)
      .upload(`${quadro.proprietario_id}/${quadro.id}/${sha256}`, bytes, { contentType: tipo, upsert: false });
    if (error && !/already exists|duplicate/i.test(error.message)) throw new ErroNuvem(error);
    await this.#rpc("registrar_arquivo", {
      p_quadro_id: quadro.id,
      p_file_id: id,
      p_sha256: sha256,
      p_mime_type: tipo,
      p_tamanho_bytes: bytes.length,
      p_criado_nativo: criado,
    });
    this.imagens.set(sha256, base64);
  }
  async salvar(quadro, elementos) {
    // Em quadro compartilhado a exclusão viaja como marca; ausência não apaga nada.
    const cena = {
      ...quadro.conteudo,
      elements: quadro.colaborativo ? elementos : elementos.filter((e) => !e.isDeleted),
    };
    if (Buffer.byteLength(JSON.stringify(cena)) > LIMITE_CENA)
      throw new Error("O desenho passaria do limite de 5 MiB do Drawly.");
    return this.#rpc(quadro.colaborativo ? "salvar_quadro_compartilhado" : "salvar_quadro", {
      p_id: quadro.id,
      p_revisao: quadro.revisao,
      p_operacao_id: crypto.randomUUID(),
      p_conteudo: cena,
    });
  }
  async buscar(termo) {
    await this.conta();
    return this.#pedir(this.cliente.rpc("drawly_buscar", { p_termo: termo }));
  }
  async kanbans() {
    await this.conta();
    return this.#pedir(this.cliente.from("kanbans").select("id,titulo,quadro_id,pasta_id,atualizado_em").order("atualizado_em", { ascending: false }));
  }
  async kanban(id) {
    await this.conta();
    const [kanban] = await this.#pedir(this.cliente.from("kanbans").select("*").eq("id", id));
    if (!kanban) throw new Error("Kanban não encontrado, ou esta conta não tem acesso a ele.");
    return kanban;
  }
  async kanbanCriar(titulo, colunas, { quadro, pasta } = {}) {
    await this.conta();
    return this.#rpc("drawly_kanban_criar", {
      p_id: crypto.randomUUID(),
      p_titulo: titulo,
      p_conteudo: { colunas },
      p_quadro: quadro ?? null,
      p_pasta: pasta ?? null,
    });
  }
  async kanbanMudar(kanban, mudancas) {
    for (let tentativa = 1; ; tentativa++)
      try {
        return await this.#rpc("drawly_kanban_salvar", {
          p_id: kanban.id,
          p_revisao: kanban.revisao,
          p_titulo: kanban.titulo,
          p_conteudo: { ...kanban.conteudo, colunas: aplicarMudancas(kanban.conteudo.colunas, mudancas) },
        });
      } catch (erro) {
        if (erro.code !== "40001" || tentativa >= 5) throw erro;
        kanban = await this.kanban(kanban.id);
      }
  }
  /** Quem pode cuidar de um cartão: todos que abrem o quadro do Kanban. */
  async pessoas(quadro) {
    const { id, user_metadata: dados } = await this.conta();
    if (!quadro) return [{ id, nome: dados?.nome_exibicao ?? "eu" }];
    return (await this.#rpc("drawly_sala", { p_id: quadro })).participantes.map((p) => ({ id: p.id, nome: p.nome }));
  }
  async documento(quadro) {
    await this.conta();
    const [documento] = await this.#pedir(this.cliente.from("documentos").select("*").eq("quadro_id", quadro));
    return documento;
  }
  async documentoAcrescentar(quadro, markdown) {
    const novos = blocosDe(markdown);
    for (let tentativa = 1; ; tentativa++) {
      const atual = await this.documento(quadro);
      const blocos = [...(atual?.blocos ?? []), ...novos];
      try {
        return await this.#rpc("drawly_documento_salvar", {
          p_quadro: quadro,
          p_revisao: atual?.revisao ?? 0,
          p_estado: acrescentar(atual?.estado, novos),
          p_blocos: blocos,
          p_texto: [atual?.texto, textoDe(novos)].filter(Boolean).join("\n"),
          p_principal: false,
        });
      } catch (erro) {
        if (erro.code !== "40001" || tentativa >= 5) throw erro;
      }
    }
  }
  async documentoMudar(quadro, mudancas) {
    for (let tentativa = 1; ; tentativa++) {
      const atual = await this.documento(quadro);
      if (!atual?.estado) throw new Error("O documento está vazio. Use escrever_documento.");
      const { estado, blocos } = mudarBlocos(atual.estado, atual.blocos, mudancas);
      try {
        await this.#rpc("drawly_documento_salvar", {
          p_quadro: quadro,
          p_revisao: atual.revisao,
          p_estado: estado,
          p_blocos: blocos,
          p_texto: textoDe(blocos),
          p_principal: atual.principal,
        });
        return blocos;
      } catch (erro) {
        if (erro.code !== "40001" || tentativa >= 5) throw erro;
      }
    }
  }
  async comentarios(quadro) {
    await this.conta();
    return this.#pedir(this.cliente.rpc("drawly_comentarios", { p_quadro: quadro }));
  }
  async comentar(quadro, texto, { conversa, ancora }) {
    await this.conta();
    return this.#pedir(
      this.cliente.rpc("drawly_comentar", {
        p_id: crypto.randomUUID(),
        p_quadro: quadro,
        p_texto: texto,
        p_pai: conversa ?? null,
        p_ancora: ancora ?? null,
        p_mencoes: [],
      }),
    );
  }
  /** Imagens usadas na cena, para a foto. Uma imagem que falha não impede as demais. */
  async arquivos(quadro) {
    const usados = new Set(
      quadro.conteudo.elements.filter((e) => e.type === "image" && !e.isDeleted).map((e) => e.fileId),
    );
    if (!usados.size) return {};
    const registros = await this.#pedir(
      this.cliente.from("arquivos_quadro").select("*").eq("quadro_id", quadro.id),
    );
    const saida = {};
    await Promise.all(
      registros
        .filter((r) => usados.has(r.file_id))
        .map(async (r) => {
          if (!this.imagens.has(r.sha256)) {
            const { data, error } = await this.cliente.storage
              .from(BUCKET)
              .download(`${quadro.proprietario_id}/${quadro.id}/${r.sha256}`);
            if (error) return;
            const bytes = Buffer.from(await data.arrayBuffer());
            if (createHash("sha256").update(bytes).digest("hex") !== r.sha256) return;
            this.imagens.set(r.sha256, bytes.toString("base64"));
          }
          saida[r.file_id] = {
            id: r.file_id,
            mimeType: r.mime_type,
            dataURL: `data:${r.mime_type};base64,${this.imagens.get(r.sha256)}`,
            created: Number(r.criado_nativo),
          };
        }),
    );
    return saida;
  }
}
