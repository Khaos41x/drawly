import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { cena, db, guardar, usar, vivos } from "./teste-base.mjs";
import { caixaDe, cruzam } from "./composicao.mjs";

const PASTA = process.env.DRAWLY_MCP_PASTA;
const novo = async (titulo) => (await usar("criar_quadro", { titulo })).id;
const elementosDe = async (id) => vivos(await cena(id));
const textoDe = (e, todos) => e.text ?? todos.find((t) => t.containerId === e.id)?.originalText?.replace(/\n/g, " ");
/** Blocos com texto que ficaram um por cima do outro. */
function sobrepostos(todos, tolerancia = -2) {
  const blocos = todos.filter((e) => !e.customData?.drawly?.area && !["arrow", "line", "freedraw", "frame"].includes(e.type) && !e.containerId);
  const pares = [];
  blocos.forEach((a, i) => blocos.slice(i + 1).forEach((b) => !a.groupIds.some((g) => b.groupIds.includes(g)) && cruzam(caixaDe(a), caixaDe(b), tolerancia) && pares.push([textoDe(a, todos), textoDe(b, todos)])));
  return pares;
}

test("arrumar: 40 notas espalhadas viram grupos sem sobrepor, sem perder texto, e dá para desfazer", async () => {
  const id = await novo("Bagunça");
  const temas = ["preço", "suporte", "produto", "venda"];
  const notas = Array.from({ length: 40 }, (_, i) => ({
    tipo: i % 3 ? "nota" : "texto", ref: `n${i}`, x: (i * 137) % 900, y: (i * 89) % 600,
    ...(i % 3 && { largura: 130 + (i % 4) * 30, altura: 90 + (i % 5) * 20 }),
    texto: `${temas[i % 4]} ${i}${i % 7 ? "" : " com uma frase bem mais comprida"}`, tamanho_fonte: 18,
  }));
  const risco = { tipo: "traco", ref: "risco", pontos: [[notas[1].x + 10, notas[1].y + 60], [notas[1].x + 90, notas[1].y + 64]] };
  const { refs } = await usar("desenhar", { quadro: id, adicionar: [...notas, risco, { tipo: "seta", de: "n1", para: "n2" }] });
  const antes = await elementosDe(id);
  const nomes = Array.from({ length: 38 }, (_, i) => `n${i}`);
  const grupos = temas.map((t, k) => ({ titulo: t, importancia: k ? 2 : 3, ids: nomes.filter((_, i) => i % 4 === k).map((n) => refs[n]) }));
  const { imagem, ficaram_sem_grupo } = await usar("arrumar", { quadro: id, titulo: "Ideias da Rally", grupos });
  guardar("arrumar", imagem);
  const depois = await elementosDe(id);
  assert.deepEqual(ficaram_sem_grupo.sort(), [refs.n38, refs.n39].sort());
  assert.deepEqual(sobrepostos(depois), []);
  for (const e of antes) assert.equal(depois.find((d) => d.id === e.id)?.originalText, e.originalText);
  const de = (lista, ref) => lista.find((e) => e.id === refs[ref]);
  const distancia = (lista) => [de(lista, "risco").x - de(lista, "n1").x, de(lista, "risco").y - de(lista, "n1").y].map(Math.round);
  assert.deepEqual(distancia(depois), distancia(antes), "o risco acompanha a nota");
  await assert.rejects(usar("arrumar", { quadro: id, grupos: [{ titulo: "x", ids: ["nada"] }] }), /não existe/);
  await assert.rejects(usar("arrumar", { quadro: id, grupos: [{ titulo: "x", ids: [refs.n1] }, { titulo: "y", ids: [refs.n1] }] }), /mais de um grupo/);
  await usar("desfazer", { quadro: id });
  assert.equal(Math.round(de(await elementosDe(id), "n5").x), Math.round(de(antes, "n5").x));
});

const SISTEMA = {
  nome: "arquitetura", titulo: "Como a Rally funciona",
  nos: [
    { id: "cliente", texto: "Cliente no Discord", tipo: "pessoa" },
    { id: "bot", texto: "Bot de vendas", destaque: true, grupo: "Servidor" },
    { id: "fila", texto: "Fila de mensagens", tipo: "fila", grupo: "Servidor" },
    { id: "api", texto: "API", grupo: "Servidor" },
    { id: "banco", texto: "PostgreSQL", tipo: "banco" },
    { id: "pagou", texto: "Pagou?", tipo: "decisao" },
    { id: "dono", texto: "Dono da loja", tipo: "pessoa" },
    { id: "gateway", texto: "Gateway de pagamento", tipo: "externo" },
  ],
  ligacoes: [
    { de: "cliente", para: "bot", texto: "pergunta" }, { de: "bot", para: "cliente", texto: "responde" },
    { de: "bot", para: "fila" }, { de: "fila", para: "api" }, { de: "api", para: "banco", texto: "lê e grava" },
    { de: "api", para: "gateway", texto: "cobra" }, { de: "gateway", para: "pagou" }, { de: "pagou", para: "dono", texto: "sim" },
    { de: "pagou", para: "bot", texto: "não", tracejada: true },
  ],
  notas: [{ texto: "nunca inventa preço", perto_de: "bot" }],
};
function conferirAreas(todos, nos) {
  for (const area of todos.filter((e) => e.customData?.drawly?.area))
    for (const e of todos.filter((n) => n.customData?.drawly?.no)) {
      const { grupo } = nos.find((n) => n.id === e.customData.drawly.no);
      assert.equal(cruzam(caixaDe(area), caixaDe(e)), grupo === area.customData.drawly.area, `área e ${e.customData.drawly.no}`);
    }
}
test("diagrama: posiciona sem sobrepor e, ao atualizar, respeita o que a pessoa moveu", async () => {
  const id = await novo("Diagrama");
  const feito = await usar("diagrama", { quadro: id, ...SISTEMA });
  guardar("diagrama", feito.imagem);
  assert.deepEqual(feito.setas_que_atravessam, []);
  let todos = await elementosDe(id);
  assert.deepEqual(sobrepostos(todos), []);
  assert.equal(todos.filter((e) => e.type === "arrow" && e.startBinding && e.endBinding).length, SISTEMA.ligacoes.length + SISTEMA.notas.length);
  conferirAreas(todos, SISTEMA.nos);

  const no = (nome) => todos.find((e) => e.customData?.drawly?.no === nome);
  await usar("desenhar", { quadro: id, editar: [{ id: no("banco").id, x: no("banco").x + 300, y: no("banco").y + 200 }] });
  const antes = no("banco");
  const mudado = {
    ...SISTEMA,
    nos: [...SISTEMA.nos.filter((n) => n.id !== "dono"), { id: "cache", texto: "Cache Redis", tipo: "banco" }],
    ligacoes: [...SISTEMA.ligacoes.filter((l) => l.para !== "dono"), { de: "api", para: "cache" }],
  };
  const { novos, removidos, imagem } = await usar("diagrama", { quadro: id, ...mudado });
  guardar("diagrama-atualizado", imagem);
  todos = await elementosDe(id);
  assert.deepEqual([novos, removidos], [["cache"], ["dono"]]);
  assert.ok(Math.abs(no("banco").x - antes.x - 300) < 2 && Math.abs(no("banco").y - antes.y - 200) < 2);
  assert.equal(no("dono"), undefined);
  assert.deepEqual(sobrepostos(todos), []);
  conferirAreas(todos, mudado.nos);
  assert.equal(todos.filter((e) => e.type === "arrow").length, mudado.ligacoes.length + mudado.notas.length);
  await assert.rejects(usar("diagrama", { quadro: id, nome: "x", nos: [{ id: "a", texto: "A" }], ligacoes: [{ de: "a", para: "b" }] }), /Os ids são: a/);
});

test("diagrama sem título não mostra o nome interno", async () => {
  const id = await novo("Nome interno");
  await usar("diagrama", { quadro: id, nome: "system-design-x", nos: [{ id: "a", texto: "API" }] });
  const textos = (await elementosDe(id)).map((e) => e.text);
  assert.ok(textos.includes("System design x") && !textos.includes("system-design-x"));
});

test("diagrama: ícone dentro da caixa, pessoa com rosto, e tudo anda junto", async () => {
  const id = await novo("Ícones");
  const pedido = {
    quadro: id, nome: "x", titulo: "X em alto tráfego",
    nos: [
      { id: "u", texto: "Usuários", tipo: "pessoa" }, { id: "api", texto: "API", destaque: true }, { id: "r", texto: "Timelines", tipo: "banco", icone: "Redis" },
      { id: "k", texto: "Fila", tipo: "fila", icone: "kafka" }, { id: "z", texto: "Outra coisa", icone: "marca que não existe" },
    ],
    ligacoes: [{ de: "u", para: "api" }, { de: "api", para: "r", texto: "lê" }, { de: "api", para: "k", texto: "publica" }, { de: "k", para: "z" }],
  };
  const { avisos, imagem } = await usar("diagrama", pedido);
  guardar("diagrama-icones", imagem);
  assert.match(avisos.join(), /marca que não existe/);
  const conferir = (todos) => {
    for (const [no, arquivo] of [["r", "icone-redis"]]) {
      const caixa = todos.find((e) => e.customData?.drawly?.no === no), icone = todos.find((e) => e.fileId === arquivo), nome = todos.find((e) => e.containerId === caixa.id);
      assert.ok(icone.x > caixa.x && icone.x + icone.width <= nome.x && icone.y > caixa.y && icone.y + icone.height < caixa.y + caixa.height, `${arquivo} dentro da caixa, antes do nome`);
      assert.ok(todos.indexOf(icone) > todos.indexOf(caixa), "o fundo não cobre o ícone");
      assert.equal(todos.filter((e) => e.type === "ellipse" && e.groupIds.some((g) => caixa.groupIds.includes(g))).length, 1, "o banco é um cilindro");
      assert.deepEqual([icone.groupIds, nome.groupIds], [caixa.groupIds, caixa.groupIds]); assert.equal(caixa.groupIds.length, 1);
    }
    const fila = todos.find((e) => e.customData?.drawly?.no === "k"), kafka = todos.find((e) => e.fileId === "icone-apachekafka");
    assert.ok(kafka.y >= fila.y + fila.height && kafka.groupIds[0] === fila.groupIds[0], "o nome da fila fica embaixo das casas");
    assert.ok(!todos.some((e) => e.fileId === "icone-l-shield"), "ícone genérico não entra");
    const [principal, comum] = ["api", "z"].map((no) => todos.find((e) => e.containerId === todos.find((n) => n.customData?.drawly?.no === no).id));
    assert.ok(principal.fontSize > comum.fontSize * 1.5, "uma peça manda");
    const rosto = todos.find((e) => e.customData?.drawly?.no === "u"), nome = todos.find((e) => e.text === "Usuários");
    assert.match(rosto.fileId, /^rosto-/); assert.ok(Math.abs(rosto.x + rosto.width / 2 - nome.x - nome.width / 2) < 2 && nome.y > rosto.y + rosto.height, "o nome fica embaixo do rosto");
    assert.equal(todos.filter((e) => e.text === "X em alto tráfego").length, 1);
  };
  const antes = await elementosDe(id);
  conferir(antes);
  await usar("diagrama", { ...pedido, nos: [...pedido.nos, { id: "m", texto: "Métricas", icone: "grafana" }] });
  const depois = await elementosDe(id);
  conferir(depois);
  assert.equal(depois.find((e) => e.customData?.drawly?.no === "u").fileId, antes.find((e) => e.customData?.drawly?.no === "u").fileId, "a pessoa continua a mesma");
});

test("diagrama de ideias: a principal no meio, frases soltas sem caixa e fios sem ponta", async () => {
  const id = await novo("Ideias");
  const pedido = {
    quadro: id, nome: "ideias", titulo: "Vender sem anúncio", subtitulo: "quem veste vende", direcao: "volta",
    nos: [
      { id: "m", texto: "Cliente vestindo", destaque: true }, { id: "a", texto: "Foto vira cupom" }, { id: "b", texto: "Estampa da cidade" }, { id: "c", texto: "Camiseta do time" }, { id: "d", texto: "Edição de 50" },
      { id: "a1", texto: "10% na próxima para quem postar", tipo: "texto" }, { id: "b1", texto: "a padaria da esquina, o ônibus 302", tipo: "texto" }, { id: "d1", texto: "numerada à mão", tipo: "texto" },
    ],
    ligacoes: [["m", "a"], ["m", "b"], ["m", "c"], ["m", "d"], ["a", "a1"], ["b", "b1"], ["d", "d1"]].map(([de, para]) => ({ de, para })),
  };
  const { imagem, setas_que_atravessam } = await usar("diagrama", pedido);
  guardar("diagrama-ideias", imagem);
  assert.deepEqual(setas_que_atravessam, []);
  const todos = await elementosDe(id);
  assert.deepEqual(sobrepostos(todos), []);
  const no = (nome) => todos.find((e) => e.customData?.drawly?.no === nome);
  assert.equal(no("a1").type, "text");
  assert.ok(todos.filter((e) => e.type === "arrow").every((e) => !e.endArrowhead));
  const meio = (e) => e.x + e.width / 2, xs = ["a", "b", "c", "d"].map((n) => meio(no(n)));
  assert.ok(Math.min(...xs) < meio(no("m")) && Math.max(...xs) > meio(no("m")), "há ideias dos dois lados");
  await usar("diagrama", { ...pedido, nos: pedido.nos.map((n) => (n.id === "a1" ? { ...n, texto: "15% agora" } : n)) });
  assert.ok((await elementosDe(id)).some((e) => e.text === "15% agora"));
});

test("diagrama grande: 45 nós sem sobreposição", async () => {
  const id = await novo("Grande");
  const nos = Array.from({ length: 45 }, (_, i) => ({ id: `s${i}`, texto: `Serviço ${i}${i % 5 ? "" : " com nome comprido"}`, tipo: ["sistema", "banco", "fila"][i % 3] }));
  const ligacoes = nos.slice(1).map((n, i) => ({ de: `s${Math.floor(i / 3)}`, para: n.id, ...(i % 4 === 0 && { texto: "usa" }) }));
  const { imagem } = await usar("diagrama", { quadro: id, nome: "g", nos, ligacoes });
  guardar("diagrama-grande", imagem);
  assert.deepEqual(sobrepostos(await elementosDe(id)), []);
});

test("transcrever: mantém a disposição da foto e desfaz sobreposição", async () => {
  const id = await novo("Caderno");
  const bloco = (nome, tipo, texto, x, y, largura, altura, extra) => ({ id: nome, tipo, texto, x, y, largura, altura, ...extra });
  const { imagem } = await usar("transcrever", {
    quadro: id, proporcao: 1.33,
    blocos: [
      bloco("t", "texto", "Plano de lançamento", 0.05, 0.04, 0.5, 0.08, { tamanho: "titulo" }),
      bloco("a", "retangulo", "Landing page pronta até sexta", 0.06, 0.25, 0.1, 0.05),
      bloco("b", "retangulo", "Gravar vídeo", 0.12, 0.27, 0.1, 0.05),
      bloco("c", "elipse", "Primeiros 10 clientes", 0.65, 0.5, 0.2, 0.15),
      bloco("d", "texto", "ligar para o João", 0.1, 0.8, 0.2, 0.05),
    ],
    ligacoes: [{ de: "a", para: "c", texto: "depois" }],
  });
  guardar("transcrever", imagem);
  const todos = await elementosDe(id);
  assert.deepEqual(sobrepostos(todos), []);
  const x = (t) => todos.find((e) => textoDe(e, todos)?.startsWith(t)).x;
  assert.ok(x("Landing") < x("Primeiros"));
});

const SALA = {
  titulo: "Escritório", comodos: [{ nome: "Escritório", largura: 4.2, profundidade: 3.4 }],
  portas: [{ parede: "baixo", posicao: 0.2 }], janelas: [{ parede: "cima", posicao: 1.4, largura: 1.4 }],
  moveis: [
    { tipo: "mesa", nome: "Execution Center", encostado: "cima", largura: 2.2, profundidade: 0.8, destaque: true },
    { tipo: "monitor", encostado: "cima", afastado: 0.1 },
    { tipo: "cadeira", x: 1.8, y: 1, angulo: 180 },
    { tipo: "estante", nome: "Livros", encostado: "direita", posicao: 2 },
    { tipo: "tapete", x: 1.2, y: 1.2 },
    { tipo: "vaso_planta", x: 3.6, y: 0.1 },
  ],
};
test("planta: grava a correta e recusa a que não cabe", async () => {
  const id = await novo("Planta");
  const boa = await usar("planta", { quadro: id, ...SALA });
  guardar("planta", boa.imagem);
  assert.equal(boa.gravado, true, JSON.stringify(boa.problemas));
  assert.equal(boa.area_total_m2, 14.28);
  const revisao = (await cena(id)).revisao;
  const tentar = async (moveis, extra = {}) => {
    const r = await usar("planta", { quadro: id, ...SALA, moveis, ...extra });
    assert.equal(r.gravado, false);
    return r.problemas.join("\n");
  };
  assert.match(await tentar([{ tipo: "sofa", nome: "Sofá", encostado: "cima", largura: 5 }]), /Sofá passa 0,40 m da parede/);
  assert.match(await tentar([{ tipo: "mesa", nome: "A", x: 1, y: 1 }, { tipo: "mesa", nome: "B", x: 1.5, y: 1.2 }]), /A e B se batem/);
  assert.match(await tentar([{ tipo: "armario", nome: "Armário", x: 0.1, y: 2.6 }]), /porta 1 .* bate em Armário/);
  const muro = [{ tipo: "bancada", nome: "Balcão", x: 0, y: 1.5, largura: 4.2 }, { tipo: "mesa", nome: "Isolada", encostado: "cima" }];
  assert.match(await tentar(muro), /Não dá para chegar em Isolada/);
  assert.match(await tentar([], { portas: [{ parede: "cima", posicao: 4 }] }), /não cabe na parede/);
  assert.equal((await cena(id)).revisao, revisao, "nada foi gravado");
  const { avisos } = await usar("planta", { quadro: id, ...SALA, simular: true, moveis: [{ tipo: "cama_casal", nome: "Cama", encostado: "cima", altura: 1.2 }] });
  assert.ok(avisos.some((a) => /Cama não passa montado/.test(a)));
});

test("planta com vários cômodos: porta comum serve aos dois", async () => {
  const id = await novo("Casa");
  const r = await usar("planta", {
    quadro: id,
    comodos: [
      { nome: "Sala", largura: 4, profundidade: 4 }, { nome: "Quarto", largura: 3, profundidade: 4, x: 4 },
      { nome: "Banheiro", largura: 2.4, profundidade: 2, x: 7 }, { nome: "Cozinha", largura: 2.4, profundidade: 2, x: 7, y: 2 },
    ],
    portas: [
      { comodo: "Sala", parede: "esquerda", posicao: 0.3 }, { comodo: "Quarto", parede: "esquerda", posicao: 3, largura: 0.8 },
      { comodo: "Banheiro", parede: "esquerda", posicao: 0.2, largura: 0.7 }, { comodo: "Cozinha", parede: "esquerda", posicao: 1.1, largura: 0.7 },
    ],
    moveis: [
      { comodo: "Sala", tipo: "sofa", nome: "Sofá", encostado: "baixo", posicao: 0.8 }, { comodo: "Sala", tipo: "tv", encostado: "cima" },
      { comodo: "Quarto", tipo: "cama_casal", nome: "Cama", encostado: "cima", posicao: 0.3 },
      { comodo: "Banheiro", tipo: "vaso_sanitario", encostado: "direita", posicao: 0.2 }, { comodo: "Banheiro", tipo: "pia", encostado: "baixo", posicao: 1.2 },
      { comodo: "Cozinha", tipo: "fogao", encostado: "baixo", posicao: 1.7 }, { comodo: "Cozinha", tipo: "geladeira", encostado: "direita", posicao: 0 },
    ],
  });
  guardar("casa", r.imagem);
  assert.equal(r.gravado, true, JSON.stringify(r.problemas));
  assert.ok(!r.avisos.some((a) => /sem porta/.test(a)));
});

test("wireframe: telas com fluxo preso ao botão certo", async () => {
  const id = await novo("Telas");
  const { imagem, setas_que_atravessam } = await usar("wireframe", {
    quadro: id, titulo: "App da Rally",
    telas: [
      { nome: "Entrar", blocos: [{ tipo: "espaco", altura: 80 }, { tipo: "titulo", texto: "Bem-vindo de volta" }, { tipo: "campo", texto: "E-mail", exemplo: "voce@empresa.com" }, { tipo: "campo", texto: "Senha" }, { tipo: "botao", texto: "Entrar" }, { tipo: "botao", texto: "Criar conta", secundario: true }] },
      { nome: "Início", menu: ["Início", "Vendas", "Perfil"], blocos: [{ tipo: "barra", texto: "Vendas" }, { tipo: "numeros", itens: ["R$ 0\nHoje", "0\nPedidos"] }, { tipo: "grafico", texto: "Semana" }, { tipo: "lista", com_imagem: true, itens: ["Pedido de exemplo\naguardando", "Outro pedido\npago"] }] },
      { nome: "Painel", aparelho: "computador", blocos: [{ tipo: "barra", texto: "Rally", itens: ["Vendas", "Clientes", "Ajustes"] }, { tipo: "colunas", colunas: [[{ tipo: "titulo", texto: "Conversas que viram venda" }, { tipo: "texto", texto: "O bot responde o cliente no Discord e chama o dono quando ele quer pagar." }, { tipo: "botao", texto: "Conectar servidor" }], [{ tipo: "imagem" }]] }, { tipo: "tabela", colunas: ["Cliente", "Pedido", "Situação"], linhas: [["Exemplo", "Camiseta", "pago"]] }] },
    ],
    fluxo: [{ de: "Entrar", para: "Início", botao: "Entrar" }, { de: "Início", para: "Painel", texto: "no computador" }],
  });
  guardar("wireframe", imagem);
  assert.deepEqual(setas_que_atravessam, []);
  const todos = await elementosDe(id);
  const seta = todos.find((e) => e.type === "arrow");
  const botao = todos.find((e) => e.id === seta.startBinding.elementId);
  assert.equal(Math.round(botao.height), 46);
  await assert.rejects(
    usar("wireframe", { quadro: id, telas: [{ nome: "A", blocos: [{ tipo: "texto", texto: "x" }] }], fluxo: [{ de: "A", para: "B" }] }),
    /As telas são: A/,
  );
});

test("ler como texto: junta por proximidade, acha títulos e ligações", async () => {
  const id = await novo("Brainstorm");
  await usar("desenhar", {
    quadro: id,
    adicionar: [
      { tipo: "texto", x: 0, y: 0, texto: "Vendas", tamanho_fonte: 36 }, { tipo: "texto", x: 0, y: 60, texto: "ligar para clientes" },
      { tipo: "texto", x: 900, y: 0, texto: "Produto", tamanho_fonte: 36 }, { tipo: "retangulo", ref: "a", x: 900, y: 70, largura: 160, altura: 60, texto: "tela nova" },
      { tipo: "retangulo", ref: "b", x: 900, y: 600, largura: 160, altura: 60, texto: "publicar" }, { tipo: "seta", de: "a", para: "b", texto: "depois" },
    ],
  });
  const { texto } = await usar("ler_como_texto", { quadro: id });
  assert.equal(texto, "## Vendas\n- ligar para clientes\n\n## Produto\n- tela nova\n\n- publicar\n\n## Ligações\n- tela nova → publicar (depois)");
});

test("estilo: aprende, aplica no que não foi informado e esquece", async () => {
  const modelo = await novo("Meu jeito");
  const formas = Array.from({ length: 6 }, (_, i) => ({ tipo: "retangulo", x: i * 300, y: 0, largura: 200, altura: 80, texto: `t${i}`, cor: "#1971c2", fonte: "codigo", rugosidade: 2, espessura: 4 }));
  await usar("desenhar", { quadro: modelo, adicionar: formas });
  const { aplicar } = await usar("estudar_estilo", { quadros: [modelo] });
  assert.deepEqual([aplicar.cor, aplicar.fonte, aplicar.rugosidade, aplicar.espessura], ["#1971c2", "codigo", 2, 4]);
  const id = await novo("Aplicado");
  await usar("desenhar", { quadro: id, adicionar: [{ tipo: "elipse", x: 0, y: 0, largura: 100, altura: 80 }, { tipo: "elipse", x: 200, y: 0, largura: 100, altura: 80, cor: "#e03131" }] });
  assert.deepEqual((await elementosDe(id)).map((e) => [e.strokeColor, e.roughness]), [["#1971c2", 2], ["#e03131", 2]]);
  await usar("estudar_estilo", { esquecer: true });
  await usar("desenhar", { quadro: id, adicionar: [{ tipo: "elipse", x: 400, y: 0, largura: 100, altura: 80 }] });
  assert.notEqual((await elementosDe(id)).at(-1).strokeColor, "#1971c2");
  await assert.rejects(usar("estudar_estilo", { quadros: [await novo("Vazio")] }), /poucos elementos/);
});

test("apresentar: molduras em ordem, trocadas ao repetir, e PDF com uma página por quadro", async () => {
  const id = await novo("Pitch");
  const { refs } = await usar("desenhar", {
    quadro: id,
    adicionar: [{ tipo: "texto", ref: "a", x: 0, y: 0, texto: "Problema", tamanho_fonte: 60 }, { tipo: "retangulo", ref: "b", x: 2000, y: 0, largura: 300, altura: 200, texto: "Solução" }],
  });
  const chaves = [{ titulo: "Problema", ids: [refs.a] }, { titulo: "Solução", ids: [refs.b] }];
  const pdf = path.join(PASTA, "pitch.pdf");
  const { paginas, imagem } = await usar("apresentar", { quadro: id, quadros_chave: chaves, pdf });
  guardar("apresentar", imagem);
  assert.equal(paginas, 2);
  const conteudo = readFileSync(pdf);
  assert.equal(conteudo.subarray(0, 5).toString(), "%PDF-");
  assert.equal(conteudo.toString("latin1").match(/\/Type\s*\/Page\b/g).length, 2);
  let todos = await elementosDe(id);
  const molduras = todos.filter((e) => e.type === "frame");
  assert.deepEqual(molduras.map((m) => m.name), ["1. Problema", "2. Solução"]);
  assert.equal(todos.find((e) => e.id === refs.b).frameId, molduras[1].id);
  assert.ok(Math.abs(molduras[0].width / molduras[0].height - 16 / 9) < 0.01);
  await usar("apresentar", { quadro: id, quadros_chave: chaves.slice(1) });
  todos = await elementosDe(id);
  assert.deepEqual(todos.filter((e) => e.type === "frame").map((m) => m.name), ["1. Solução"]);
  assert.equal(todos.find((e) => e.id === refs.a).frameId, null);
  await assert.rejects(usar("apresentar", { quadro: id, quadros_chave: chaves, pdf }), /Já existe/);
});

test("imagens: do computador e do acervo, com crédito, registradas antes da cena", async () => {
  const id = await novo("Mural");
  const modelo = await usar("desenhar", { quadro: id, simular: true, adicionar: [{ tipo: "elipse", x: 0, y: 0, largura: 300, altura: 200, fundo: "#ffd43b", preenchimento: "solido" }] });
  const arquivo = path.join(PASTA, "local.png");
  const bytes = Buffer.from(modelo.imagem, "base64");
  writeFileSync(arquivo, bytes);
  const foto = "11111111-1111-4111-8111-111111111111";
  const registro = { id: foto, title: "Mesa", creator: "Autora Exemplo", license: "by", license_version: "4.0", foreign_landing_url: "https://example.com/mesa" };
  const original = globalThis.fetch;
  const pedidos = [];
  globalThis.fetch = async (url) => {
    pedidos.push(String(url));
    if (String(url).endsWith("/thumb/")) return new Response(bytes);
    return Response.json(String(url).includes("?") ? { results: [registro] } : registro);
  };
  try {
    const { resultados, extras } = await usar("buscar_imagens", { termo: "desk" });
    assert.equal(resultados[0].licenca, "CC BY 4.0");
    assert.equal(extras.length, 1);
    const pedido = { quadro: id, imagens: [{ arquivo, legenda: "minha foto" }, { acervo: foto }] };
    await usar("colocar_imagens", { ...pedido, simular: true });
    assert.equal((await db.query("select 1 from public.arquivos_quadro where quadro_id=$1", [id])).rows.length, 0);
    guardar("mural", (await usar("colocar_imagens", pedido)).imagem);
  } finally {
    globalThis.fetch = original;
  }
  assert.ok(pedidos.every((u) => u.startsWith("https://api.openverse.org/")));
  const todos = await elementosDe(id);
  const fotos = todos.filter((e) => e.type === "image");
  assert.equal(fotos.length, 2);
  const registradas = (await db.query("select file_id from public.arquivos_quadro where quadro_id=$1", [id])).rows.map((r) => r.file_id);
  assert.deepEqual(fotos.map((f) => f.fileId).sort(), registradas.sort());
  assert.equal(todos.find((e) => /Autora Exemplo/.test(e.text)).link, "https://example.com/mesa");
  assert.deepEqual(sobrepostos(todos), []);
  await assert.rejects(usar("colocar_imagens", { quadro: id, imagens: [{}] }), /só um dos dois/);
  assert.ok(existsSync(arquivo));
});
