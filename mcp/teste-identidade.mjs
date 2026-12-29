import assert from "node:assert/strict";
import test from "node:test";
import * as Y from "yjs";
import { ana, bia, cena, como, db, guardar, instrucoes, usar, vivos } from "./teste-base.mjs";
import { acrescentar, blocosDe, mudarBlocos, roteiro, textoDe } from "./documento.mjs";

const novo = async (titulo) => (await usar("criar_quadro", { titulo })).id;
const doY = (estado) => {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, Buffer.from(estado, "base64"));
  return doc.getXmlFragment("documento").toString();
};

test("identidade: instruções, guia, rosto, cena, IA e marca", async () => {
  assert.match(instrucoes(), /#2b6cff/);
  assert.ok(instrucoes().length < 2000, `${instrucoes().length} letras`);
  assert.match((await usar("guia", { assunto: "identidade" })).como_fazer, /rosto-\*/);
  const ids = async (termo) => (await usar("buscar_icones", { termo })).icones.map((i) => i.id);
  assert.equal((await ids("rosto")).filter((i) => i.startsWith("rosto-")).length, 12);
  assert.ok((await ids("tarefas")).includes("arte-kanban"));
  assert.ok((await ids("ia")).includes("ia-pensando"));
  assert.ok((await ids("redis")).includes("redis"));
  for (const [termo, marca] of [["mercado livre", "mercadolivre"], ["itaú", "itau"], ["correios", "correios"]]) assert.ok((await ids(termo)).includes(marca));
  const id = await novo("Identidade");
  const { imagem } = await usar("desenhar", {
    quadro: id,
    adicionar: [
      { tipo: "icone", icone: "rosto-bia", x: 0, y: 0 },
      { tipo: "icone", icone: "arte-pedir", x: 200, y: 0, tamanho: 320 },
      { tipo: "marca", marca: "circulo", x: 0, y: 200, largura: 160, altura: 80 },
    ],
  });
  guardar("identidade-pecas", imagem);
  const marcas = await usar("desenhar", { quadro: await novo("Marcas"), adicionar: ["itau", "bancodobrasil", "correios", "petrobras", "mercadolivre", "disneyplus", "app99", "xpinvestimentos", "tim", "magalu"].map((icone, i) => ({ tipo: "icone", icone, x: (i % 5) * 170, y: Math.floor(i / 5) * 170, tamanho: 120 })) });
  guardar("marcas", marcas.imagem);
  const pecas = vivos(await cena(id));
  assert.deepEqual(pecas.filter((e) => e.type === "image").map((e) => [e.fileId, e.width, e.height]), [["rosto-bia", 88, 88], ["arte-pedir", 320, 260]]);
  assert.equal(pecas.find((e) => e.type === "line").strokeColor, "#2b6cff");
  await assert.rejects(usar("desenhar", { quadro: id, adicionar: [{ tipo: "icone", icone: "rosto-ninguem", x: 0, y: 0 }] }), /buscar_icones/);
});

test("documento: Markdown rico e mudança por bloco sem mexer no resto", async () => {
  const blocos = blocosDe("# Plano\n\n- pai\n  - filho\n- [ ] Testar\n\n| A | B |\n| --- | --- |\n| 1 | **2** |\n\n> [!nota] Cuidado\n\n[site](https://example.com) e [ruim](javascript:alert(1))\n\n```diagrama\nA > B\n```\n\n---");
  assert.deepEqual(blocos.map((b) => b.type), ["heading", "bulletListItem", "checkListItem", "table", "quote", "paragraph", "diagrama", "divider"]);
  assert.equal(blocos[1].children[0].type, "bulletListItem");
  assert.equal(blocos[5].content.filter((c) => c.type === "link").length, 1);
  const estado = acrescentar("", blocos);
  const [titulo, pai, tarefa, tabela] = blocos;
  const mudado = mudarBlocos(estado, blocos, [
    { acao: "trocar", bloco: pai.id, texto: "- mãe" },
    { acao: "marcar", bloco: tarefa.id, feito: true },
    { acao: "inserir_depois", bloco: titulo.id, texto: "Uma linha.\n\nOutra." },
    { acao: "apagar", bloco: tabela.id },
    { acao: "apagar", bloco: pai.children[0].id },
  ]);
  assert.equal(textoDe(mudado.blocos), "Plano\nUma linha.\nOutra.\nmãe\nTestar\nCuidado\nsite e [ruim](javascript:alert(1))");
  assert.ok(roteiro(mudado.blocos).find((b) => b.id === tarefa.id).feito);
  assert.equal(mudado.blocos.find((b) => b.id === pai.id).children.length, 0);
  const y = doY(mudado.estado);
  assert.match(y, /mãe/);
  assert.doesNotMatch(y, /filho|<table/);
  assert.throws(() => mudarBlocos(estado, blocos, [{ acao: "apagar", bloco: "x" }]), /ler_documento/);
  // Apagar tudo ainda deixa um documento que abre.
  assert.match(doY(mudarBlocos(estado, blocos, blocos.map((b) => ({ acao: "apagar", bloco: b.id }))).estado), /<paragraph>/);

  const id = await novo("Documento 4");
  await usar("escrever_documento", { quadro: id, texto: "# Frete\n\n- [ ] Testar" });
  const lido = await usar("ler_documento", { quadro: id });
  assert.deepEqual(lido.blocos.map((b) => b.tipo), ["heading", "checkListItem"]);
  const depois = await usar("mudar_documento", { quadro: id, mudancas: [{ acao: "trocar", bloco: lido.blocos[0].id, texto: "# O frete é da loja" }] });
  assert.equal(depois.blocos[0].texto, "O frete é da loja");
  assert.equal(depois.blocos[0].id, lido.blocos[0].id);
});

test("kanban: pessoa pelo nome, cor, quadro e coluna com outro nome", async () => {
  const id = await novo("Tarefas 4");
  await db.exec("reset role");
  await db.query("update public.perfis set nome_exibicao='Bia' where id=$1", [bia]);
  await db.query("update public.quadros set colaborativo=true where id=$1", [id]);
  await db.query("insert into public.participantes_quadro(quadro_id,perfil_id,permissao) values($1,$2,'editor')", [id, bia]);
  await como(ana);
  const { id: kanban } = await usar("criar_kanban", { titulo: "Semana", quadro: id, colunas: [{ nome: "A fazer", cartoes: [{ titulo: "Ligar", pessoa: "bia", cor: "azul", quadro: id }] }] });
  const lido = await usar("ler_kanban", { kanban });
  assert.deepEqual([lido.colunas[0].cartoes[0].pessoa, lido.colunas[0].cartoes[0].cor], ["Bia", "azul"]);
  assert.ok(lido.pessoas.includes("Bia"));
  await usar("mudar_kanban", { kanban, mudancas: [{ acao: "renomear_coluna", coluna: "A fazer", nome: "Hoje" }, { acao: "criar", coluna: "A fazer", titulo: "Pagar" }] });
  const final = await usar("ler_kanban", { kanban });
  assert.deepEqual(final.colunas.map((c) => [c.nome, c.cartoes.length]), [["Hoje", 2]]);
  await assert.rejects(usar("mudar_kanban", { kanban, mudancas: [{ acao: "criar", coluna: "Hoje", titulo: "X", pessoa: "Zé" }] }), /Não sei quem é/);
});

test("desfazer volta mais de um desenho, na ordem", async () => {
  const id = await novo("Desfazer 4");
  for (const x of [0, 300, 600]) await usar("desenhar", { quadro: id, adicionar: [{ tipo: "retangulo", x, y: 0, largura: 200, altura: 90, texto: String(x) }] });
  const quantos = async () => vivos(await cena(id)).filter((e) => e.type === "rectangle").length;
  assert.equal((await usar("desfazer", { quadro: id })).da_para_voltar_mais, true);
  assert.equal(await quantos(), 2);
  await usar("desfazer", { quadro: id });
  assert.equal((await usar("desfazer", { quadro: id })).da_para_voltar_mais, false);
  assert.equal(await quantos(), 0);
  await assert.rejects(usar("desfazer", { quadro: id }), /Não há alteração/);
});
