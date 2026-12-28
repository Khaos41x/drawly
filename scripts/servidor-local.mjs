// Supabase de mentira para desenvolver e testar sem nuvem: PostgreSQL real (PGlite) com as migrations e o RLS do projeto.
// node scripts/servidor-local.mjs [porta]   Contas: ana, bia e caio @example.com, senha "teste1234".
// Não valida o serviço remoto: Auth, Storage e Realtime aqui são imitações mínimas.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";

const PORTA = Number(process.argv[2] || 54321);
const SENHA = "teste1234";
export const PESSOAS = ["ana", "bia", "caio"].map((nome, i) => ({
  id: `10000000-0000-4000-8000-00000000000${i + 1}`,
  email: `${nome}@example.com`,
  nome: nome[0].toUpperCase() + nome.slice(1),
}));
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(await readFile("supabase/tests/local-bootstrap.sql", "utf8"));
for (const nome of (await readdir("supabase/migrations")).filter((n) => n.endsWith(".sql")).sort())
  await db.exec(await readFile(`supabase/migrations/${nome}`, "utf8"));
for (const p of PESSOAS)
  await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)", [p.id, p.email, { full_name: p.nome }]);
const funcoes = new Map(
  (
    await db.query(`select p.proname nome,p.proretset conjunto,t.typtype tipo,coalesce(p.proargnames,'{}') nomes,
      array(select format_type(x,null) from unnest(p.proargtypes::oid[]) x) tipos
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_type t on t.oid=p.prorettype where n.nspname='public'`)
  ).rows.map((f) => [f.nome, f]),
);

// Uma conexão só: cada pedido roda inteiro, com o papel de quem pediu.
let fila = Promise.resolve();
const como = (usuario, acao) => {
  const vez = fila.then(() =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [usuario ?? ""]);
      await tx.exec(`set local role ${usuario ? "authenticated" : "anon"}`);
      return acao(tx);
    }),
  );
  fila = vez.catch(() => undefined).then(entregar);
  return vez;
};

const b64 = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
const sessao = (p) => {
  const expira = Math.floor(Date.now() / 1000) + 36000;
  return {
    access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: p.id, exp: expira, role: "authenticated" })}.local`,
    refresh_token: p.id,
    token_type: "bearer",
    expires_in: 36000,
    expires_at: expira,
    user: { id: p.id, email: p.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: { full_name: p.nome }, created_at: new Date().toISOString() },
  };
};
const quem = (token) => {
  try {
    return JSON.parse(Buffer.from(token.replace(/^Bearer /, "").split(".")[1], "base64url")).sub ?? null;
  } catch {
    return null;
  }
};

const nomeSeguro = (n) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(n)) throw Object.assign(new Error("nome inválido"), { code: "22023" });
  return `"${n}"`;
};
async function consultar(tabela, busca, usuario) {
  const valores = [], onde = [];
  let ordem = "", limite = "";
  for (const [campo, bruto] of busca) {
    if (campo === "select" || campo === "columns") continue;
    if (campo === "order") ordem = ` order by ${bruto.split(",").map((o) => `${nomeSeguro(o.split(".")[0])} ${o.includes(".desc") ? "desc" : "asc"}`).join(",")}`;
    else if (campo === "limit") limite = ` limit ${Number(bruto)}`;
    else if (campo === "offset") continue;
    else {
      const [, op, valor] = bruto.match(/^(eq|neq|in|is|gt|lt|not\.is)\.(.*)$/s);
      if (op === "is" || op === "not.is") onde.push(`${nomeSeguro(campo)} is ${op === "not.is" ? "not " : ""}null`);
      else if (op === "in") {
        const itens = valor.slice(1, -1).split(",").map((v) => v.replace(/^"|"$/g, ""));
        onde.push(`${nomeSeguro(campo)}::text in (${itens.map((v) => `$${valores.push(v)}`).join(",")})`);
      } else onde.push(`${nomeSeguro(campo)}::text ${{ eq: "=", neq: "<>", gt: ">", lt: "<" }[op]} $${valores.push(valor)}`);
    }
  }
  const colunas = (busca.get("select") || "*").split(",").map((c) => {
    // Também o formato do PostgREST "apelido:coluna->chave".
    const [, apelido, coluna, chave] = c.match(/^(\w+):(\w+)->(\w+)$/) ?? [];
    if (chave) return `${nomeSeguro(coluna)}->'${nomeSeguro(chave).slice(1, -1)}' as ${nomeSeguro(apelido)}`;
    return c === "*" ? c : nomeSeguro(c.trim());
  }).join(",");
  return como(usuario, (tx) => tx.query(`select ${colunas} from public.${nomeSeguro(tabela)}${onde.length ? ` where ${onde.join(" and ")}` : ""}${ordem}${limite}`, valores)).then((r) => r.rows);
}
async function chamar(nome, corpo, usuario) {
  const f = funcoes.get(nome);
  if (!f) throw Object.assign(new Error(`Could not find the function public.${nome}`), { code: "PGRST202" });
  const valores = [];
  const partes = Object.entries(corpo).map(([k, v]) => {
    const tipo = f.tipos[f.nomes.indexOf(k)];
    if (!tipo) throw Object.assign(new Error(`parâmetro ${k}`), { code: "PGRST202" });
    valores.push(v === null ? null : tipo === "jsonb" ? JSON.stringify(v) : tipo.endsWith("[]") ? `{${v.map((i) => `"${i}"`).join(",")}}` : String(v));
    return `${nomeSeguro(k)}=>$${valores.length}::text::${tipo}`;
  });
  const linhas = (await como(usuario, (tx) => tx.query(`select * from public.${nomeSeguro(nome)}(${partes.join(",")})`, valores))).rows;
  if (f.tipo === "c") return f.conjunto ? linhas : linhas[0];
  return f.conjunto ? linhas.map((l) => l[nome]) : (linhas[0]?.[nome] ?? null);
}

// ---------- Realtime: Phoenix 2.0 com broadcast e presença
const canais = new Map();
let ultima = 0;
const mandar = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
const difundir = (topico, event, payload, menos) => {
  for (const [ws, c] of canais.get(topico) ?? []) if (ws !== menos) mandar(ws, [c.ref, null, `realtime:${topico}`, "broadcast", { type: "broadcast", event, payload }]);
};
async function entregar() {
  const { rows } = await db.query("select id,topic,event,payload from realtime.messages where id>$1 order by id", [ultima]);
  for (const m of rows) {
    ultima = m.id;
    difundir(m.topic, m.event, m.payload);
  }
}
const presentes = (topico) => {
  const estado = {};
  for (const [, c] of canais.get(topico) ?? []) if (c.meta) (estado[c.chave] ??= { metas: [] }).metas.push(c.meta);
  return estado;
};
function sair(ws, topico) {
  const c = canais.get(topico)?.get(ws);
  canais.get(topico)?.delete(ws);
  if (c?.meta) for (const [outro, o] of canais.get(topico) ?? []) mandar(outro, [o.ref, null, `realtime:${topico}`, "presence_diff", { joins: {}, leaves: { [c.chave]: { metas: [c.meta] } } }]);
}
const permitido = (usuario, topico, escrita) =>
  usuario ? como(usuario, (tx) => tx.query("select public.drawly_canal_permitido($1,$2) v", [topico, escrita])).then((r) => r.rows[0].v) : false;

const objetos = new Map();
const lerCorpo = async (req) => {
  const partes = [];
  for await (const p of req) partes.push(p);
  return Buffer.concat(partes);
};
/** O supabase-js manda arquivos do navegador como multipart; do Node, crus. */
function arquivo(corpo, tipo) {
  const limite = tipo?.match(/boundary=(.+)$/)?.[1];
  if (!limite) return { bytes: corpo, tipo };
  const texto = corpo.toString("latin1");
  const parte = texto.split(`--${limite}`).find((p) => /content-type/i.test(p.split("\r\n\r\n")[0]));
  const corte = parte.indexOf("\r\n\r\n");
  return { bytes: Buffer.from(parte.slice(corte + 4, -2), "latin1"), tipo: parte.slice(0, corte).match(/content-type: *([^\r]+)/i)[1] };
}

const servidor = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), usuario = quem(req.headers.authorization ?? "");
  const responder = (status, corpo, tipo = "application/json") => {
    res.writeHead(status, { "content-type": tipo, "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" });
    res.end(corpo === undefined ? "" : Buffer.isBuffer(corpo) ? corpo : JSON.stringify(corpo));
  };
  if (req.method === "OPTIONS") return responder(200);
  try {
    const corpo = await lerCorpo(req), json = () => (corpo.length ? JSON.parse(corpo) : {});
    const p = url.pathname;
    if (p === "/auth/v1/token") {
      const d = json();
      const pessoa = PESSOAS.find((x) => (url.searchParams.get("grant_type") === "refresh_token" ? x.id === d.refresh_token : x.email === d.email && d.password === SENHA));
      return pessoa ? responder(200, sessao(pessoa)) : responder(400, { code: "invalid_credentials", message: "Invalid login credentials" });
    }
    if (p === "/auth/v1/user") return responder(200, sessao(PESSOAS.find((x) => x.id === usuario)).user);
    if (p.startsWith("/auth/v1/")) return responder(204);
    if (p.startsWith("/rest/v1/rpc/")) {
      const saida = await chamar(p.slice(13), json(), usuario);
      return responder(200, saida ?? null);
    }
    if (p.startsWith("/rest/v1/")) {
      const linhas = await consultar(p.slice(9), url.searchParams, usuario);
      if (!/pgrst\.object/.test(req.headers.accept ?? "")) return responder(200, linhas);
      return linhas.length === 1 ? responder(200, linhas[0]) : responder(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" });
    }
    const envio = p.match(/^\/realtime\/v1\/api\/broadcast\/([^/]+)\/events\/([^/]+)$/);
    if (envio) {
      const topico = decodeURIComponent(envio[1]);
      if (!(await permitido(usuario, topico, true))) return responder(403, { message: "Unauthorized" });
      difundir(topico, decodeURIComponent(envio[2]), json());
      return responder(202, {});
    }
    const objeto = p.match(/^\/storage\/v1\/object\/(?:authenticated\/)?(list\/)?([^/]+)\/?(.*)$/);
    if (objeto) {
      const [, listar, balde, caminho] = objeto;
      if (listar) {
        const prefixo = `${json().prefix}/`;
        const { rows } = await como(usuario, (tx) => tx.query("select name from storage.objects where bucket_id=$1 and name like $2", [balde, `${prefixo}%`]));
        return responder(200, rows.map((l) => ({ name: l.name.slice(prefixo.length) })));
      }
      if (req.method === "GET") {
        const { rows } = await como(usuario, (tx) => tx.query("select 1 from storage.objects where bucket_id=$1 and name=$2", [balde, caminho]));
        return rows.length ? responder(200, objetos.get(caminho).bytes, objetos.get(caminho).tipo) : responder(404, { message: "Object not found" });
      }
      if (req.method === "DELETE") {
        const nomes = json().prefixes;
        await como(usuario, (tx) => tx.query("delete from storage.objects where bucket_id=$1 and name=any($2)", [balde, nomes]));
        return responder(200, nomes.map((name) => ({ name })));
      }
      const { bytes, tipo } = arquivo(corpo, req.headers["content-type"]);
      if (objetos.has(caminho)) return responder(400, { statusCode: "409", error: "Duplicate", message: "The resource already exists" });
      await como(usuario, (tx) => tx.query("insert into storage.objects(bucket_id,name,metadata) values($1,$2,$3)", [balde, caminho, { size: bytes.length, mimetype: tipo }]));
      objetos.set(caminho, { bytes, tipo });
      return responder(200, { Key: `${balde}/${caminho}`, path: caminho });
    }
    responder(404, { message: "não imitado aqui" });
  } catch (erro) {
    if (!erro.code) console.error(erro);
    responder(erro.code === "42501" ? 403 : erro.code === "PGRST202" ? 404 : 400, { code: erro.code ?? "500", message: erro.message });
  }
});
new WebSocketServer({ server: servidor }).on("connection", (ws) => {
  const meus = new Set();
  ws.on("message", async (bruto) => {
    let m;
    try {
      m = JSON.parse(bruto);
    } catch {
      return; // envio binário não é imitado
    }
    const [ref, seq, t, evento, dados] = m, topico = t.replace(/^realtime:/, "");
    const ok = (status = "ok", response = {}) => mandar(ws, [ref, seq, t, "phx_reply", { status, response }]);
    if (evento === "heartbeat") return ok();
    if (evento === "phx_join") {
      const usuario = quem(dados.access_token ?? "");
      if (!(await permitido(usuario, topico, false).catch(() => false))) return ok("error", { reason: "Unauthorized" });
      if (!canais.has(topico)) canais.set(topico, new Map());
      canais.get(topico).set(ws, { ref, usuario, chave: dados.config?.presence?.key || crypto.randomUUID() });
      meus.add(topico);
      ok("ok", { postgres_changes: [] });
      return mandar(ws, [ref, null, t, "presence_state", presentes(topico)]);
    }
    const c = canais.get(topico)?.get(ws);
    if (!c) return;
    if (evento === "phx_leave") {
      sair(ws, topico);
      return ok();
    }
    if (evento === "presence" && dados.event === "track") {
      const antes = c.meta;
      c.meta = { ...dados.payload, phx_ref: crypto.randomUUID() };
      ok();
      for (const [outro, o] of canais.get(topico))
        mandar(outro, [o.ref, null, t, "presence_diff", { joins: { [c.chave]: { metas: [c.meta] } }, leaves: antes ? { [c.chave]: { metas: [antes] } } : {} }]);
    }
  });
  ws.on("close", () => meus.forEach((t) => sair(ws, t)));
});
servidor.listen(PORTA, "127.0.0.1", () => console.log(`Backend local em http://127.0.0.1:${PORTA}`));
