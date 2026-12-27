// Cliente MCP real + SDK real no navegador + migrations reais em PostgreSQL local (PGlite).
// Não é o Supabase: login e Realtime ficam de fora, e o Storage é um substituto que só confere as permissões.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

process.env.DRAWLY_MCP_PASTA = mkdtempSync(path.join(tmpdir(), "drawly-mcp-"));
const { Nuvem } = await import("./nuvem.mjs");
const { criarServidor } = await import("./servidor.mjs");
const { fecharEditor } = await import("./editor.mjs");

const FOTOS = process.env.DRAWLY_MCP_FOTOS;
export const [ana, bia] = [crypto.randomUUID(), crypto.randomUUID()];
export const db = new PGlite({ extensions: { pgcrypto } });
let antesDeSalvar;
export const antesDoProximoSalvar = (acao) => (antesDeSalvar = acao);

export async function como(usuario) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [usuario]);
  await db.exec("set role authenticated");
}
const resultado = async (consulta) => {
  try {
    return { data: (await consulta()).rows, error: null };
  } catch (erro) {
    return { data: null, error: { message: erro.message, code: erro.code } };
  }
};
// O mínimo da interface do supabase-js que o MCP usa.
const cliente = {
  auth: { getSession: async () => ({ data: { session: { user: { id: ana } } }, error: null }) },
  from: (tabela) => {
    const filtro = [];
    let ordem = "";
    const consulta = {
      select: () => consulta,
      eq: (coluna, valor) => (filtro.push([coluna, valor]), consulta),
      order: (coluna, { ascending = true } = {}) => ((ordem = ` order by ${coluna} ${ascending ? "asc" : "desc"}`), consulta),
      then: (ok, falha) => {
        const onde = filtro.map(([c], i) => `${c}=$${i + 1}`).join(" and ");
        return resultado(() =>
          db.query(`select * from public.${tabela}${onde && ` where ${onde}`}${ordem}`, filtro.map(([, v]) => v)),
        ).then(ok, falha);
      },
    };
    return consulta;
  },
  storage: {
    from: (bucket) => ({
      upload: async (nome, bytes, { contentType }) => {
        const { error } = await resultado(() =>
          db.query("insert into storage.objects(bucket_id,name,metadata) values($1,$2,$3)", [
            bucket,
            nome,
            { size: bytes.length, mimetype: contentType },
          ]),
        );
        return { error };
      },
    }),
  },
  rpc: async (nome, argumentos) => {
    if (nome.startsWith("salvar") && antesDeSalvar) {
      const acao = antesDeSalvar;
      antesDeSalvar = undefined;
      await acao();
    }
    const chaves = Object.keys(argumentos);
    const saida = await resultado(() =>
      db.query(
        `select * from public.${nome}(${chaves.map((c, i) => `${c}=>$${i + 1}`).join(",")})`,
        Object.values(argumentos),
      ),
    );
    // Como no PostgREST, função que devolve um valor só não vem dentro de uma linha.
    if (saida.data?.length === 1 && nome in saida.data[0]) saida.data = saida.data[0][nome];
    return saida;
  },
};

const mcp = new Client({ name: "teste", version: "1" });
export async function usar(nome, argumentos = {}) {
  const { content, isError } = await mcp.callTool({ name: nome, arguments: argumentos });
  if (isError) throw new Error(content[0].text);
  return { ...JSON.parse(content[0].text), imagem: content[1]?.data, extras: content.slice(1) };
}
export const cena = async (id) => (await db.query("select * from public.quadros where id=$1", [id])).rows[0];
export const instrucoes = () => mcp.getInstructions();
export const vivos = (quadro) => quadro.conteudo.elements.filter((e) => !e.isDeleted);
export function guardar(nome, imagem) {
  assert.equal(Buffer.from(imagem, "base64").subarray(1, 4).toString(), "PNG");
  if (!FOTOS) return;
  mkdirSync(FOTOS, { recursive: true });
  writeFileSync(path.join(FOTOS, `${nome}.png`), Buffer.from(imagem, "base64"));
}
export const DUPLA = [
  { tipo: "retangulo", ref: "a", x: 0, y: 0, largura: 220, altura: 90, texto: "Começo" },
  { tipo: "elipse", ref: "b", x: 420, y: 160, largura: 180, altura: 120, texto: "Fim" },
  { tipo: "seta", ref: "s", de: "a", para: "b", curva: 0.2, texto: "vai" },
];

before(async () => {
  await db.exec(readFileSync("supabase/tests/local-bootstrap.sql", "utf8"));
  for (const arquivo of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync(`supabase/migrations/${arquivo}`, "utf8"));
  for (const id of [ana, bia]) await db.query("insert into auth.users(id) values($1)", [id]);
  await como(ana);
  const [lado1, lado2] = InMemoryTransport.createLinkedPair();
  await criarServidor({ nuvem: new Nuvem(cliente), entrar: async () => "http://127.0.0.1:5173/" }).connect(lado1);
  await mcp.connect(lado2);
});
after(async () => {
  await mcp.close();
  await fecharEditor();
  await db.close();
});

