import assert from "node:assert/strict";
import test from "node:test";
import { acrescentar, mudarBlocos, textoDe } from "./documento.mjs";
import { blocosDe } from "./markdown.mjs";
import { parcial } from "./parcial.mjs";
import { comRascunho, temProposta } from "./proposta.mjs";

test("parcial: qualquer corte do JSON dá um começo do que virá", () => {
  const inteiro = { quadro: "q", texto: 'Olá "você" \\ barra\n\u2063 fim ção', adicionar: [{ tipo: "retangulo", x: -12.5, y: 3, ok: true, n: null }, { tipo: "seta", pontos: [[1, 2], [3, 4]] }] };
  for (const json of [JSON.stringify(inteiro), JSON.stringify(inteiro).replace("ç", "\\u00e7").replace("ã", "\\u00e3"), JSON.stringify(inteiro, null, 2)]) {
    for (let i = 0; i <= json.length; i++) {
      const lido = parcial(json.slice(0, i));
      if (lido.texto) assert.ok(inteiro.texto.startsWith(lido.texto), `${i}: ${lido.texto}`);
      assert.ok((lido.adicionar?.length ?? 0) <= 2);
    }
    assert.deepEqual(parcial(json), inteiro);
  }
  assert.equal(parcial('{"texto":"# Título\\n\\nUma fra').texto, "# Título\n\nUma fra");
});

test("markdown: o mesmo começo dá os mesmos ids", () => {
  const texto = "# Um\n\n- a\n  - b\n\nfim\n\n#### Fundo";
  const tudo = blocosDe(texto, "p");
  assert.deepEqual(blocosDe(texto, "p"), tudo);
  assert.deepEqual(tudo.map((b) => b.id), ["p-0", "p-1", "p-3", "p-4"]);
  assert.deepEqual(blocosDe(texto.slice(0, 14), "p")[0], tudo[0]);
  assert.equal(tudo[3].props.level, 3);
  assert.notEqual(blocosDe("x")[0].id, blocosDe("x")[0].id);
});

test("mudarBlocos: usa o id da mudança nos blocos novos", () => {
  const blocos = blocosDe("um\n\ndois", "p");
  const { blocos: depois } = mudarBlocos(acrescentar("", blocos), blocos, [{ acao: "trocar", bloco: "p-0", texto: "UM\n\nmais", id: "m0" }]);
  assert.deepEqual(depois.map((b) => b.id), ["p-0", "m0-1", "p-1"]);
  assert.equal(textoDe(depois), "UM\nmais\ndois");
});

test("rascunho: o texto parcial some quando o gravado chega, sem repetir", () => {
  const chamada = (nome, dados, completa = false) => ({ nome, dados, completa });
  const base = { documento: "Um", blocos: [] };
  const meio = comRascunho("p", base, base, [chamada("escrever_documento", { texto: "Do" })]);
  assert.equal(meio.documento, "Um\n\nDo");
  const pronto = { documento: "Um\n\nDois", blocos: [] };
  assert.equal(comRascunho("p", pronto, base, [chamada("escrever_documento", { texto: "Dois" }, true)]).documento, "Um\n\nDois");
  assert.equal(comRascunho("p", null, null, []).documento, "");
  const mudar = chamada("mudar_documento", { mudancas: [{ acao: "apagar", bloco: "a" }, { acao: "trocar", bloco: "b", texto: "no" }] });
  assert.deepEqual(comRascunho("p", null, null, [mudar]).blocos.map((b) => b.id), ["p-m1"]);
  const gravado = { blocos: [{ id: "p-m0" }, { id: "p-m1" }] };
  assert.deepEqual(comRascunho("p", gravado, null, [mudar]).blocos, gravado.blocos);
});

test("rascunho: a mão mostra só as peças completas", () => {
  const dados = { adicionar: [{ tipo: "retangulo", x: 1, y: 2, largura: 3, altura: 4, cor: "#000" }, { tipo: "elipse", x: 1 }] };
  assert.deepEqual(comRascunho("p", null, null, [{ nome: "desenhar", dados, completa: false }]).mao.esboco, [{ tipo: "retangulo", x: 1, y: 2, largura: 3, altura: 4 }]);
  assert.equal(comRascunho("p", null, null, [{ nome: "desenhar", dados, completa: true }]).mao.esboco.length, 2);
  assert.deepEqual(comRascunho("p", null, null, [{ nome: "diagrama", dados: {}, completa: false }]).mao, { esboco: [] });
  assert.equal(temProposta(comRascunho("p", null, null, [])), false);
});
