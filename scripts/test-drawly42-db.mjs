import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
// PostgreSQL local com substitutos de Auth/Storage/Realtime; não valida o Supabase remoto.
const db = new PGlite({ extensions: { pgcrypto } });
const [A, B, C] = Array.from({ length: 3 }, () => crypto.randomUUID());
const id = () => crypto.randomUUID();
const sql = (s, p = []) => db.query(s, p);
const val = async (s, p = []) => Object.values((await sql(s, p)).rows[0])[0];
async function user(u) {
  await db.exec("reset role");
  await sql("select set_config('request.jwt.claim.sub',$1,false)", [u ?? ""]);
  await db.exec("set role " + (u ? "authenticated" : "anon"));
}
const negado = (s, p = [], code = "42501") => assert.rejects(() => sql(s, p), (e) => e.code === code || assert.fail(`${e.code} ${e.message}`));
let count = 0;
async function test(name, f) { await f(); count++; console.log("PASS " + name); }
await db.exec(await readFile("supabase/tests/local-bootstrap.sql", "utf8"));
for (const f of (await readdir("supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) await db.exec(await readFile("supabase/migrations/" + f, "utf8"));
for (const [u, nome] of [[A, "ana"], [B, "bia"], [C, "caio"]]) await sql("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)", [u, nome + "@example.com", { full_name: nome }]);
const Q = id();
await user(A);
await sql("select public.criar_quadro($1,'Loja',$2)", [Q, id()]);
const convidar = async (quem, permissao, sufixo) => {
  const token = sufixo.repeat(64);
  await user(A); await sql("select public.drawly_criar_convite($1,$2,$3)", [Q, token, permissao]);
  await user(quem);
  return token;
};
const permissao = () => val("select public.drawly_permissao($1)", [Q]);
const renomear = () => sql("select public.salvar_quadro($1,1,'Outro',$2::jsonb,$3)", [Q, JSON.stringify({ type: "excalidraw", elements: [] }), id()]);

await test("Convite: 'só ver' vale mesmo para quem já editava, e 'editar' devolve", async () => {
  await sql("select public.drawly_aceitar_convite($1)", [await convidar(B, "editor", "a")]);
  assert.equal(await permissao(), "editor");
  await sql("select public.drawly_aceitar_convite($1)", [await convidar(B, "visualizador", "b")]);
  assert.equal(await permissao(), "visualizador");
  await assert.rejects(renomear());
  await negado("select public.drawly_ia_pedir($1,$2,'oi','claude')", [id(), Q]);
  await sql("select public.drawly_aceitar_convite($1)", [await convidar(B, "editor", "c")]);
  assert.equal(await permissao(), "editor");
});
await test("Convite: o dono que abre o próprio link continua dono", async () => {
  const token = await convidar(A, "visualizador", "d");
  await sql("select public.drawly_aceitar_convite($1)", [token]).catch(() => undefined);
  assert.equal(await permissao(), "proprietario");
});
await test("Convite: a tela mostra quadro, dono e o acesso de verdade; anônimo não vê", async () => {
  const token = await convidar(C, "visualizador", "e");
  const visto = await val("select public.drawly_convite_ver($1)", [token]);
  assert.equal(visto.titulo, "Loja"); assert.equal(visto.dono, "ana"); assert.equal(visto.permissao, "visualizador");
  assert.equal(await val("select public.drawly_convite_ver('0')"), null);
  await user(null); await negado("select public.drawly_convite_ver($1)", [token]);
});
await test("Otto: guarda a conversa sem a foto e cada um só apaga a própria", async () => {
  await user(A);
  const pedido = id(), papo = id();
  await sql("select public.drawly_ia_pedir($1,$2,'oi','claude',$3)", [pedido, Q, { papo, foto: "abc", modelo: "claude-opus-5-6", conversa: [{ pedido: "x", resposta: "y" }] }]);
  assert.equal((await sql("select id from public.drawly_ia_pegar($1)", [["claude"]])).rows[0].id, pedido);
  await sql("select public.drawly_ia_atualizar($1,'fazendo',$2,'meia resp')", [pedido, JSON.stringify(["Leu"])]);
  await sql("select public.drawly_ia_atualizar($1,'feito',$2,'resposta')", [pedido, JSON.stringify(["Leu"])]);
  const linha = (await sql("select resposta,contexto from public.pedidos_ia where id=$1", [pedido])).rows[0];
  assert.equal(linha.resposta, "resposta"); assert.deepEqual(linha.contexto, { papo, modelo: "claude-opus-5-6" });
  await user(B); await sql("select public.drawly_ia_apagar_conversa($1)", [papo]);
  await user(A); assert.equal(Number(await val("select count(*) from public.pedidos_ia where id=$1", [pedido])), 1);
  await sql("select public.drawly_ia_apagar_conversa($1)", [papo]);
  assert.equal(Number(await val("select count(*) from public.pedidos_ia where id=$1", [pedido])), 0);
  await user(null); await negado("select public.drawly_ia_apagar_conversa($1)", [papo]);
});
await test("Otto: aceita o opencode e continua recusando quem não conhece", async () => {
  await user(A);
  const pedido = id();
  await sql("select public.drawly_ia_pedir($1,$2,'oi','opencode')", [pedido, Q]);
  assert.equal(await val("select id from public.drawly_ia_pegar(array['opencode'])"), pedido);
  await negado("select public.drawly_ia_pedir($1,$2,'oi','outro')", [id(), Q], "23514");
});
console.log(`${count} testes passaram (PostgreSQL local).`);
