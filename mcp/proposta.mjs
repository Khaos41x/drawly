import { randomUUID } from "node:crypto";
import { acrescentar, mudarBlocos, textoDe } from "./documento.mjs";
import { aplicarMudancas } from "./kanban.mjs";
import { blocosDe } from "./markdown.mjs";
import { gravarJson, Nuvem } from "./nuvem.mjs";

export const arquivoDaProposta = (pedido) => `propostas/${pedido}.json`;
export const juntarTexto = (antes, depois) => [antes, depois].filter(Boolean).join("\n\n");

/**
 * Lê a conta de verdade, mas tudo que gravaria fica num arquivo: quem grava é o site, que mostra
 * o trabalho aparecendo. Aqui a IA relê o que já fez como se estivesse gravado.
 */
export class NuvemProposta extends Nuvem {
  #base;
  #elementos;
  #revisao = 0;
  #fundo = [];
  #titulo;
  #kanban = [];
  #kanbans = [];
  #lidos = new Map();
  #documento = "";
  #blocos = [];
  #folha;
  #camadas;
  constructor(cliente, quadro, pedido) {
    super(cliente);
    this.quadro = quadro;
    this.pedido = pedido;
  }
  async abrir(id) {
    if (id !== this.quadro) throw new Error(`Este pedido é só sobre o quadro ${this.quadro}.`);
    this.#base ??= await super.abrir(id);
    this.#elementos ??= this.#base.conteudo.elements;
    return {
      ...this.#base,
      titulo: this.#titulo ?? this.#base.titulo,
      revisao: this.#revisao,
      conteudo: { ...this.#base.conteudo, elements: this.#elementos },
    };
  }
  async salvar(quadro, elementos) {
    // O que entrou atrás de tudo precisa entrar atrás também no site.
    const antes = new Set(this.#elementos.map((e) => e.id));
    const primeiro = elementos.findIndex((e) => antes.has(e.id));
    this.#fundo.push(...elementos.slice(0, Math.max(0, primeiro)).map((e) => e.id));
    this.#elementos = elementos;
    this.#guardar();
    return { ...quadro, revisao: ++this.#revisao };
  }
  async organizar(quadro, { titulo, pastaId }) {
    if (pastaId !== undefined) throw new Error("Daqui só dá para mudar o título. A pasta a pessoa muda na lista de quadros.");
    this.#titulo = titulo;
    this.#guardar();
    return { ...quadro, titulo };
  }
  async enviarImagem() {
    // Os únicos arquivos daqui são ícones, que o site já tem.
  }
  async kanban(id) {
    const novo = this.#kanbans.find((k) => k.id === id);
    if (!this.#lidos.has(id))
      this.#lidos.set(id, novo ? { id, titulo: novo.titulo, quadro_id: this.quadro, revisao: 0, conteudo: { colunas: novo.colunas } } : await super.kanban(id));
    const lido = this.#lidos.get(id);
    const mudancas = this.#kanban.filter((k) => k.kanban === id).flatMap((k) => k.mudancas);
    return { ...lido, conteudo: { ...lido.conteudo, colunas: aplicarMudancas(lido.conteudo.colunas, mudancas) } };
  }
  async kanbanMudar(kanban, mudancas) {
    this.#kanban.push({ kanban: kanban.id, titulo: kanban.titulo, mudancas });
    this.#guardar();
  }
  async kanbanCriar(titulo, colunas) {
    const id = randomUUID();
    this.#kanbans.push({ id, titulo, colunas });
    this.#guardar();
    return { id, titulo };
  }
  async documento(quadro) {
    this.#folha ??= (await super.documento(quadro)) ?? { quadro_id: quadro, estado: "", blocos: [], texto: "" };
    return this.#folha;
  }
  #folhear(estado, blocos) {
    this.#folha = { ...this.#folha, estado, blocos, texto: textoDe(blocos) };
  }
  async documentoAcrescentar(quadro, markdown) {
    const { estado, blocos } = await this.documento(quadro);
    const antes = blocosDe(this.#documento, this.pedido).length;
    this.#documento = juntarTexto(this.#documento, markdown);
    const novos = blocosDe(this.#documento, this.pedido).slice(antes);
    this.#folhear(acrescentar(estado, novos), [...blocos, ...novos]);
    this.#guardar();
  }
  async documentoMudar(quadro, mudancas) {
    const folha = await this.documento(quadro);
    if (!folha.estado) throw new Error("O documento está vazio. Use escrever_documento.");
    const novas = mudancas.map((m, i) => ({ ...m, id: `${this.pedido}-m${this.#blocos.length + i}` }));
    const { estado, blocos } = mudarBlocos(folha.estado, folha.blocos, novas);
    this.#folhear(estado, blocos);
    this.#blocos.push(...novas);
    this.#guardar();
    return blocos;
  }
  separarFoto(foto, objetos) {
    this.#camadas = { foto, objetos };
    this.#guardar();
  }
  #guardar() {
    gravarJson(arquivoDaProposta(this.pedido), {
      ...diferenca(this.#base?.conteudo.elements ?? [], this.#elementos ?? []),
      fundo: this.#fundo,
      titulo: this.#titulo,
      kanban: this.#kanban,
      kanbans: this.#kanbans,
      documento: this.#documento,
      blocos: this.#blocos,
      camadas: this.#camadas,
    });
  }
}

export function diferenca(antes, depois) {
  const base = new Map(antes.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  const vivos = new Map(depois.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  return {
    adicionar: [...vivos.values()].filter((e) => !base.has(e.id)),
    mudar: [...vivos.values()]
      .filter((e) => base.has(e.id) && base.get(e.id).version !== e.version)
      .map((elemento) => ({ antes: base.get(elemento.id), elemento })),
    apagar: [...base.keys()].filter((id) => !vivos.has(id)),
    apagados: [...base.values()].filter((e) => !vivos.has(e.id)),
  };
}
const LISTAS = ["adicionar", "mudar", "apagar", "kanban", "kanbans", "blocos"];
export const temProposta = (p) => Boolean(p && (LISTAS.some((lista) => p[lista]?.length) || p.documento || p.titulo || p.camadas));
const VAZIA = { adicionar: [], mudar: [], apagar: [], apagados: [], kanban: [], kanbans: [], documento: "", blocos: [] };

const NO_ESBOCO = ["tipo", "ref", "x", "y", "largura", "altura", "texto", "tamanho", "tamanho_fonte", "de", "para", "pontos"];
/**
 * O que já dá para mostrar enquanto a IA ainda está escrevendo a chamada: o texto que vai para o documento e
 * o contorno das peças. `chamadas` são as desta resposta, com o que chegou de cada uma; `base` é a proposta
 * como estava antes delas, para não repetir a que já foi gravada.
 */
export function comRascunho(pedido, gravada, base, chamadas) {
  const proposta = { ...VAZIA, ...gravada };
  const antes = { ...VAZIA, ...base };
  let documento = antes.documento;
  const blocos = [];
  let mao;
  for (const { nome, dados, completa } of chamadas) {
    if (nome === "escrever_documento") documento = juntarTexto(documento, String(dados.texto ?? "").trim());
    if (nome === "mudar_documento" && Array.isArray(dados.mudancas)) blocos.push(...dados.mudancas);
    if (DESENHOS.has(nome)) {
      const itens = nome === "desenhar" && Array.isArray(dados.adicionar) ? dados.adicionar.slice(0, completa ? undefined : -1) : [];
      mao = { esboco: itens.slice(0, 300).map((item) => Object.fromEntries(NO_ESBOCO.flatMap((k) => (item?.[k] === undefined ? [] : [[k, item[k]]])))) };
    }
  }
  if (documento.length > proposta.documento.length) proposta.documento = documento;
  // Só o que é texto pode ir aparecendo; apagar e marcar esperam a conferência.
  const escritos = blocos
    .slice(proposta.blocos.length - antes.blocos.length)
    .map((m, i) => ({ ...m, id: `${pedido}-m${proposta.blocos.length + i}` }))
    .filter((m) => m.bloco && m.texto && m.acao);
  return { ...proposta, blocos: [...proposta.blocos, ...escritos], ...(mao && { mao }) };
}
const DESENHOS = new Set(["desenhar", "diagrama", "wireframe", "planta", "transcrever", "arrumar", "criar_kanban", "tabela", "design_system", "circuito", "desenho_tecnico", "pintar"]);
