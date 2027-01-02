import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import * as Y from "yjs";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { cenaCurta, montarPedido, passoDe, sistema } from "./conectar.mjs";
import { criarServidor } from "./servidor.mjs";
import { acrescentar, blocosDe, textoDe } from "./documento.mjs";
import { diferenca } from "./proposta.mjs";
import { cena, guardar, instrucoes, usar, vivos } from "./teste-base.mjs";

test("kanban: cria no quadro, muda por nome e recusa coluna que não existe", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Loja" });
  const criado = await usar("criar_kanban", { titulo: "Lançamento", quadro: id, colunas: [{ nome: "A fazer", cartoes: [{ titulo: "Fotos" }] }, { nome: "Pronto" }] });
  const { kanbans } = await usar("listar_kanbans");
  assert.equal(kanbans.length, 1);
  const kanban = kanbans[0].id;
  assert.ok(vivos(await cena(id)).some((e) => e.customData?.kanban === kanban), JSON.stringify(criado));
  const lido = await usar("ler_quadro", { quadro: id });
  assert.ok(lido.elementos.some((e) => e.tipo === "kanban" && e.kanban === kanban));
  await usar("mudar_kanban", { kanban, mudancas: [{ acao: "criar", coluna: "a fazer", titulo: "Frete" }] });
  let { colunas } = await usar("ler_kanban", { kanban });
  const frete = colunas[0].cartoes.find((c) => c.titulo === "Frete");
  await usar("mudar_kanban", { kanban, mudancas: [{ acao: "mover", cartao: frete.id, coluna: "Pronto" }, { acao: "editar", cartao: frete.id, prazo: "2027-01-10" }] });
  ({ colunas } = await usar("ler_kanban", { kanban }));
  assert.deepEqual(colunas.map((c) => c.cartoes.map((k) => k.titulo)), [["Fotos"], ["Frete"]]);
  assert.equal(colunas[1].cartoes[0].prazo, "2027-01-10");
  await assert.rejects(usar("mudar_kanban", { kanban, mudancas: [{ acao: "criar", coluna: "Nenhuma", titulo: "x" }] }));
});

test("documento: acrescenta sem perder o que havia; busca e comentário acham", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Textos" });
  await usar("escrever_documento", { quadro: id, texto: "# Entrega\n\nSai toda sexta." });
  await usar("escrever_documento", { quadro: id, texto: "- Embalar\n- Postar" });
  const { texto } = await usar("ler_documento", { quadro: id });
  assert.match(texto, /Entrega[\s\S]*sexta[\s\S]*Embalar[\s\S]*Postar/);
  assert.ok(JSON.stringify(await usar("buscar", { termo: "embalar" })).includes(id));
  const { refs } = await usar("desenhar", { quadro: id, adicionar: [{ tipo: "retangulo", ref: "c", x: 0, y: 0, largura: 200, altura: 80, texto: "Correio" }] });
  await usar("comentar", { quadro: id, elemento: refs.c, texto: "E no feriado?" });
  assert.ok(JSON.stringify(await usar("ler_comentarios", { quadro: id })).includes("E no feriado?"));
});

test("documento: o estado do Yjs só cresce", () => {
  const um = acrescentar("", blocosDe("Um **forte**"));
  const dois = acrescentar(um, blocosDe("Dois"));
  const doc = new Y.Doc();
  Y.applyUpdate(doc, Buffer.from(dois, "base64"));
  assert.match(doc.getXmlFragment("documento").toString(), /Um[\s\S]*forte[\s\S]*Dois/);
  assert.equal(textoDe(blocosDe("- [ ] Comprar")), "Comprar");
});

test("ícone vira imagem com o mesmo id do site", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Ícones" });
  const { icones } = await usar("buscar_icones", { termo: "redis" });
  assert.equal(icones[0].id, "redis");
  assert.equal((await usar("buscar_icones", { termo: "uber eats" })).icones[0].id, "ubereats");
  await usar("desenhar", { quadro: id, adicionar: [{ tipo: "icone", icone: "redis", x: 0, y: 0 }] });
  assert.equal(vivos(await cena(id))[0].fileId, "icone-redis");
  await assert.rejects(usar("desenhar", { quadro: id, adicionar: [{ tipo: "icone", icone: "nao-existe", x: 0, y: 0 }] }));
});

test("proposta: separa o que entra, muda e sai", () => {
  const p = (id, version, isDeleted = false) => ({ id, version, isDeleted });
  const { adicionar, mudar, apagar } = diferenca([p("a", 1), p("b", 1), p("c", 1)], [p("a", 1), p("b", 2), p("c", 2, true), p("d", 1)]);
  assert.deepEqual([adicionar.map((e) => e.id), mudar.map((m) => [m.antes.version, m.elemento.id]), apagar], [["d"], [[1, "b"]], ["c"]]);
});

test("pedido e passos em português simples", () => {
  const pedido = montarPedido({ quadro_id: "q", texto: "oi", contexto: { selecionados: ["a"], conversa: [{ pedido: "p", resposta: "r" }] } });
  assert.match(pedido, /Peças selecionadas: a[\s\S]*Pessoa: p\nVocê: r[\s\S]*Pedido: oi$/);
  assert.equal(passoDe("mcp__drawly__ler_quadro"), "Leu o quadro");
  assert.equal(passoDe("desenhar", { adicionar: [1, 2] }), "Mexeu em 2 peças");
  assert.equal(passoDe("desconhecida"), undefined);
});

test("guia: todo exemplo é uma chamada que funciona, e o essencial cabe no começo", async () => {
  const { GUIAS } = await import("./guia.mjs");
  const { id } = await usar("criar_quadro", { titulo: "Guia" });
  const imagem = path.join(process.env.DRAWLY_MCP_PASTA, "guia.png");
  const { imagem: modelo } = await usar("desenhar", { quadro: id, adicionar: [{ tipo: "retangulo", x: 0, y: 0, largura: 400, altura: 300, fundo: "#c86428", preenchimento: "solido" }], simular: true });
  writeFileSync(imagem, Buffer.from(modelo, "base64"));
  for (const assunto of Object.keys(GUIAS)) {
    const { como_fazer, exemplo } = await usar("guia", { assunto });
    assert.ok(como_fazer.length > 200, assunto);
    if (!exemplo) continue;
    const { quadro: _, ...pedido } = exemplo.argumentos;
    if (pedido.imagem) pedido.imagem = imagem;
    const sem = ["criar_kanban", "escrever_documento"].includes(exemplo.ferramenta);
    const resposta = await usar(exemplo.ferramenta, { quadro: id, ...pedido, ...(sem ? {} : { simular: true }) });
    assert.deepEqual(resposta.problemas ?? [], [], assunto);
    assert.deepEqual(resposta.avisos ?? [], [], assunto);
    if (resposta.imagem) guardar(`guia-${assunto}`, resposta.imagem);
  }
  assert.ok(instrucoes().length < 2000, `${instrucoes().length} letras`);
});

test("Fast: o quadro vai junto com o pedido e as ferramentas de olhar somem", async () => {
  const ferramentas = async (rapido) => {
    const [aqui, la] = InMemoryTransport.createLinkedPair();
    const cliente = new Client({ name: "teste", version: "1" });
    await Promise.all([criarServidor({ nuvem: {}, entrar: async () => {}, proposta: true, rapido }).connect(la), cliente.connect(aqui)]);
    const { tools } = await cliente.listTools();
    await cliente.close();
    return tools;
  };
  const [normal, rapido] = await Promise.all([ferramentas(false), ferramentas(true)]);
  const nomes = rapido.map((f) => f.name);
  for (const fora of ["guia", "ver_quadro", "buscar_icones"]) {
    assert.ok(normal.some((f) => f.name === fora));
    assert.ok(!nomes.includes(fora), fora);
  }
  assert.ok(nomes.includes("design_system"));
  assert.ok(!rapido.some((f) => f.inputSchema.properties?.simular));
  assert.ok(normal.some((f) => f.inputSchema.properties?.simular));
  assert.match(sistema({ rapido: true }), /Modo Fast/);
  assert.doesNotMatch(sistema({}), /Modo Fast/);
  const cena = cenaCurta({ titulo: "Loja", conteudo: { elements: [{ id: "a", type: "text", x: 0, y: 0, width: 50, height: 20, text: "Cores", originalText: "Cores", groupIds: [] }] } });
  const pedido = montarPedido({ quadro_id: "q", texto: "Refaça", contexto: {} }, cena);
  assert.match(pedido, /"Cores"/);
  assert.match(pedido, /Pedido: Refaça$/);
});
