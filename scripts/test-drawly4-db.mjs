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
const token = "a".repeat(64);
await val("select public.drawly_criar_convite($1,$2,'visualizador')", [Q, token]);
await user(B);
await sql("select public.drawly_aceitar_convite($1)", [token]);
const publicar = (q, mostra = "os_dois", texto = "um") => val("select public.drawly_pagina_publicar($1,$2,$3)", [q, mostra, { texto }]);

await test("Rosto: cada pessoa muda só o próprio, os outros veem, nome estranho não entra", async () => {
  await user(A); await sql("select public.drawly_mudar_rosto('lia')");
  await negado("select public.drawly_mudar_rosto('../x')", [], "22023");
  await user(B); assert.deepEqual(await val("select public.drawly_rostos($1)", [[A, B]]), { [A]: "lia" });
  await user(null); await negado("select public.drawly_rostos($1)", [[A]]); await negado("select public.drawly_mudar_rosto('lia')");
});
let codigo;
await test("Página: só o dono publica; visitante lê a cópia com o código e mais nada", async () => {
  await user(B); await negado("select public.drawly_pagina_publicar($1,'quadro','{}')", [Q]);
  await user(A); ({ codigo } = await publicar(Q));
  assert.match(codigo, /^[0-9a-f]{32}$/);
  await user(null);
  const lida = await val("select public.drawly_pagina_ler($1)", [codigo]);
  assert.equal(lida.titulo, "Loja"); assert.equal(lida.autor, "ana"); assert.equal(lida.conteudo.texto, "um"); assert.equal(lida.rosto, "lia");
  assert.equal(await val("select public.drawly_pagina_ler('0')"), null);
  await negado("select * from public.paginas_publicas"); await negado("select * from public.quadros");
  await user(A); await negado("select * from public.paginas_publicas"); await negado("insert into public.paginas_publicas values(null)");
});
await test("Página: publicar de novo mantém o link; desligar fecha na hora e o próximo link é outro", async () => {
  await user(A); assert.equal((await publicar(Q, "quadro", "dois")).codigo, codigo);
  await user(B); assert.equal(await val("select public.drawly_pagina_do_quadro($1)", [Q]), null); await negado("select public.drawly_pagina_desligar($1)", [Q]);
  await user(A); assert.equal((await val("select public.drawly_pagina_do_quadro($1)", [Q])).mostra, "quadro");
  await sql("select public.drawly_pagina_desligar($1)", [Q]);
  await user(null); assert.equal(await val("select public.drawly_pagina_ler($1)", [codigo]), null);
  await user(A); assert.notEqual((await publicar(Q)).codigo, codigo);
  await negado("select public.drawly_pagina_publicar($1,'tudo','{}')", [Q], "23514");
  await user(C); await negado("select public.drawly_pagina_publicar($1,'quadro','{}')", [Q]);
});
await test("Comentários: o dono é avisado sem @; quem só vê não encerra conversa alheia, só a própria", async () => {
  const deBia = id(), deAna = id();
  await user(B); await sql("select public.drawly_comentar($1,$2,'E o frete?')", [deBia, Q]);
  await user(A); assert.equal((await val("select public.drawly_meus_comentarios()")).length, 1);
  await sql("select public.drawly_comentar($1,$2,'Minha nota')", [deAna, Q]);
  assert.equal((await val("select public.drawly_meus_comentarios()")).length, 1);
  await user(B); await negado("select public.drawly_comentario_resolver($1,true)", [deAna]);
  await sql("select public.drawly_comentario_resolver($1,true)", [deBia]);
  await user(A); await sql("select public.drawly_comentario_resolver($1,true)", [deAna]);
});
await test("Citação no documento: avisa só a pessoa e não conta como conversa até alguém responder", async () => {
  const conta = async () => (await val("select public.drawly_contagem_comentarios()"))[Q] ?? 0;
  const c = id(), ancora = JSON.stringify({ bloco: "b", trecho: "oi", citacao: true });
  await user(A); const antes = await conta();
  await sql("select public.drawly_comentar($1,$2,'Veja isto',null,$3,$4)", [c, Q, ancora, [B]]);
  assert.equal(await conta(), antes);
  await user(B); assert.ok((await val("select public.drawly_meus_comentarios()")).some((x) => x.id === c));
  await sql("select public.drawly_comentar($1,$2,'Vi',$3)", [id(), Q, c]);
  await user(A); assert.equal(await conta(), antes + 1);
});
console.log(`${count} testes passaram (PostgreSQL local).`);
