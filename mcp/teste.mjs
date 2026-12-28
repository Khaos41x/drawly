import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ana, antesDoProximoSalvar, bia, cena, como, db, DUPLA, guardar, usar, vivos } from "./teste-base.mjs";
import { decompor } from "./editor.mjs";
import { rotaDaSeta } from "./geometria.mjs";
import { vetorizar } from "./pintura.mjs";

test("cria, lista e renomeia", async () => {
  const { id, link } = await usar("criar_quadro", { titulo: "Primeiro" });
  assert.match(link, new RegExp(id));
  await usar("organizar_quadro", { quadro: id, titulo: "Renomeado" });
  assert.equal((await usar("listar_quadros", { busca: "renom" })).quadros[0].id, id);
  assert.equal((await usar("ver_quadro", { quadro: id })).vazio, true);
});

test("simular não grava; desenhar grava com ligações e texto medido", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Dupla" });
  const ensaio = await usar("desenhar", { quadro: id, adicionar: DUPLA, simular: true });
  guardar("dupla", ensaio.imagem);
  assert.equal((await cena(id)).revisao, 0);

  const { refs } = await usar("desenhar", { quadro: id, adicionar: DUPLA });
  const elementos = vivos(await cena(id));
  const [a, b, s] = ["a", "b", "s"].map((r) => elementos.find((e) => e.id === refs[r]));
  assert.equal(s.startBinding.elementId, a.id);
  assert.equal(s.endBinding.elementId, b.id);
  assert.ok(a.boundElements.some((l) => l.id === s.id) && b.boundElements.some((l) => l.id === s.id));
  assert.equal(s.points.length, 3);
  const texto = elementos.find((e) => e.containerId === a.id);
  assert.ok(texto.width > 40 && texto.width < a.width, `largura medida: ${texto.width}`);
  assert.equal(new Set(elementos.map((e) => e.index)).size, elementos.length);
  assert.ok(elementos.every((e) => typeof e.index === "string"));
});

test("editar move texto e setas juntos; apagar limpa as ligações", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Edição" });
  const { refs } = await usar("desenhar", { quadro: id, adicionar: DUPLA });
  const antes = new Map(vivos(await cena(id)).map((e) => [e.id, e]));
  const { imagem } = await usar("desenhar", {
    quadro: id,
    editar: [{ id: refs.b, x: 700, y: 400, texto: "Um fim bem mais comprido que antes", fundo: "#ffec99" }],
  });
  guardar("edicao", imagem);
  const depois = new Map(vivos(await cena(id)).map((e) => [e.id, e]));
  const b = depois.get(refs.b);
  const rotulo = [...depois.values()].find((e) => e.containerId === b.id);
  assert.equal(rotulo.originalText, "Um fim bem mais comprido que antes");
  assert.ok(rotulo.x > b.x && rotulo.x + rotulo.width < b.x + b.width);
  assert.equal(depois.size, antes.size);
  const seta = depois.get(refs.s);
  const ponta = [seta.x + seta.points.at(-1)[0], seta.y + seta.points.at(-1)[1]];
  assert.ok(Math.hypot(ponta[0] - (b.x + b.width / 2), ponta[1] - (b.y + b.height / 2)) < b.width);
  assert.ok(seta.version > antes.get(refs.s).version);
  assert.deepEqual(depois.get(refs.a), antes.get(refs.a), "o que não mudou fica intacto");

  await usar("desenhar", { quadro: id, apagar: [refs.b] });
  const resto = vivos(await cena(id));
  assert.ok(!resto.some((e) => e.id === refs.b || e.containerId === refs.b));
  assert.equal(resto.find((e) => e.id === refs.s).endBinding, null);
});

test("desfazer volta a cena e recusa se o quadro mudou depois", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Desfazer" });
  const { refs } = await usar("desenhar", { quadro: id, adicionar: DUPLA });
  await usar("desenhar", { quadro: id, apagar: [refs.a] });
  await usar("desfazer", { quadro: id });
  assert.ok(vivos(await cena(id)).some((e) => e.id === refs.a));
  await usar("desfazer", { quadro: id });
  assert.equal(vivos(await cena(id)).length, 0);
  await assert.rejects(usar("desfazer", { quadro: id }), /Não há alteração/);
  await usar("desenhar", { quadro: id, adicionar: DUPLA });
  await usar("organizar_quadro", { quadro: id, titulo: "Mudou" });
  await assert.rejects(usar("desfazer", { quadro: id }), /mudou depois/);
});

test("conflito recompõe sobre a cena nova, sem perder o trabalho da outra aba", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Conflito" });
  const deOutraAba = { id: "outra", type: "rectangle", x: 0, y: 900, width: 50, height: 50, version: 1, versionNonce: 1, index: "a0" };
  antesDoProximoSalvar(async () => {
    const { conteudo } = await cena(id);
    await db.query("select public.salvar_quadro($1,0,$2,$3)", [
      id,
      crypto.randomUUID(),
      { ...conteudo, elements: [deOutraAba] },
    ]);
  });
  await usar("desenhar", { quadro: id, adicionar: [DUPLA[0]] });
  const ids = vivos(await cena(id)).map((e) => e.type);
  assert.deepEqual(ids, ["rectangle", "rectangle", "text"]);
});

test("quadro compartilhado: apagar deixa marca; quem não tem acesso não vê", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Junto" });
  const { refs } = await usar("desenhar", { quadro: id, adicionar: DUPLA });
  await db.query("select public.drawly_criar_convite($1,$2,'editor')", [id, "a".repeat(64)]);
  await como(bia);
  await assert.rejects(usar("ler_quadro", { quadro: id }), /não encontrado/);
  await db.query("select public.drawly_aceitar_convite($1)", ["a".repeat(64)]);
  assert.equal((await cena(id)).colaborativo, true);
  const { aparece } = await usar("desenhar", { quadro: id, apagar: [refs.a] });
  assert.match(aparece, /Ao vivo/);
  assert.equal((await cena(id)).conteudo.elements.find((e) => e.id === refs.a).isDeleted, true);
  await usar("desfazer", { quadro: id });
  assert.equal((await cena(id)).conteudo.elements.find((e) => e.id === refs.a).isDeleted, false);
  await como(ana);
});

test("o meio da curva fica fora de uma forma grande e próxima", () => {
  const bot = { type: "ellipse", x: 330, y: 215, width: 430, height: 250 };
  const [inicio, meio, fim] = rotaDaSeta({ para: bot, pontos: [[150, 335]], curva: -0.18 });
  assert.ok(meio[0] > inicio[0] + 40 && meio[0] < fim[0] - 40, `meio em ${meio}`);
});

test("erros claros para referência inexistente e entrada inválida", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Erros" });
  await assert.rejects(usar("desenhar", { quadro: id, apagar: ["nada"] }), /não existe elemento "nada"/);
  await assert.rejects(
    usar("desenhar", { quadro: id, adicionar: [{ tipo: "seta", de: "x", para: "y" }] }),
    /não existe elemento "x"/,
  );
  await assert.rejects(usar("desenhar", { quadro: id }), /Informe o que/);
  assert.equal((await cena(id)).revisao, 0);
});

test("a revisão reconhece a grade de caixas iguais e aceita uma composição solta", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Estilo" });
  const grade = [0, 1, 2].flatMap((c) =>
    [0, 1, 2, 3].map((l) => ({ tipo: "retangulo", x: c * 260, y: l * 110, largura: 210, altura: 60, texto: `Item ${c}${l}` })),
  );
  const mecanico = await usar("desenhar", { quadro: id, adicionar: grade, simular: true });
  assert.equal(mecanico.avisos.filter((a) => a.startsWith("Cara de IA")).length, 3);

  const onda = Array.from({ length: 40 }, (_, i) => [20 + i * 9, 92 + Math.sin(i / 3) * 4]);
  const solto = await usar("desenhar", {
    quadro: id,
    simular: true,
    adicionar: [
      { tipo: "texto", x: 0, y: 0, texto: "KXD 2.0", tamanho_fonte: 72 },
      { tipo: "traco", pontos: onda, cor: "#e8590c", espessura: 2 },
      { tipo: "texto", x: 400, y: 48, texto: "(o antigo Troduz)", tamanho_fonte: 20, cor: "#868e96" },
      { tipo: "elipse", ref: "bot", x: 330, y: 250, largura: 330, altura: 190, texto: "Bot do Discord\nresponde como gente", tamanho_fonte: 28, fundo: "#ffec99", preenchimento: "hachura" },
      { tipo: "nota", ref: "dm", x: 10, y: 190, largura: 170, altura: 150, texto: "cliente manda DM", tamanho_fonte: 22, angulo: -4, fundo: "#ffd8a8" },
      { tipo: "retangulo", ref: "dono", x: 830, y: 480, largura: 210, altura: 84, texto: "chama o dono", tamanho_fonte: 24, cor: "#e8590c", arredondado: true },
      { tipo: "seta", de: "dm", para: "bot", curva: -0.2 },
      { tipo: "seta", de: "bot", para: "dono", curva: 0.22, texto: "pagamento", tamanho_fonte: 18, cor: "#e8590c" },
      { tipo: "texto", x: 720, y: 210, texto: "nunca inventa preço\ne não trava se faltar detalhe", tamanho_fonte: 20 },
      { tipo: "texto", x: 60, y: 520, texto: "primeiro uso: xadrez\ndepois, outros negócios", tamanho_fonte: 24 },
      { tipo: "texto", x: 64, y: 596, texto: "custo zero", tamanho_fonte: 16, cor: "#868e96" },
    ],
  });
  guardar("solto", solto.imagem);
  guardar("solto-escuro", (await usar("desenhar", { quadro: id, simular: true, escuro: true, adicionar: DUPLA })).imagem);
  assert.deepEqual(solto.avisos, []);
});

test("cursiva vira traços agrupados, com acentos, e recusa o que não sabe escrever", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Cursiva" });
  const texto = "Coração, você é ótimo às três";
  const { imagem } = await usar("desenhar", { quadro: id, adicionar: [{ tipo: "cursiva", x: 0, y: 0, texto, tamanho_fonte: 90 }] });
  guardar("cursiva", imagem);
  const tracos = vivos(await cena(id));
  assert.ok(tracos.length > 20 && tracos.every((e) => e.type === "freedraw"));
  assert.equal(new Set(tracos.map((e) => e.groupIds[0])).size, 1);
  await assert.rejects(usar("desenhar", { quadro: id, adicionar: [{ tipo: "cursiva", x: 0, y: 0, texto: "漢" }] }), /não tem o caractere/);
});

// Alvo: disco amarelo dentro de um vermelho, sobre azul, com um fio branco de 2 px.
const ALVO = { azul: [20, 40, 120], vermelho: [200, 30, 30], amarelo: [250, 220, 40], branco: [255, 255, 255] };
function alvo(W = 120, H = 80) {
  const dados = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const [x, y] = [i % W, Math.floor(i / W)];
    const d = Math.hypot(x - 45, y - 40);
    const cor = x === 100 || x === 101 ? "branco" : d < 9 ? "amarelo" : d < 24 ? "vermelho" : "azul";
    dados.set([...ALVO[cor], 255], i * 4);
  }
  return { dados, largura: W, altura: H };
}
const perto = (a, b, folga = 12) => a.every((v, i) => Math.abs(v - b[i]) <= folga);

test("a pintura separa as regiões, preserva o fio e empilha da maior para a menor", () => {
  const pecas = vetorizar(alvo(), { pecas: 10 });
  for (const [nome, cor] of Object.entries(ALVO)) assert.ok(pecas.some((p) => perto(p.cor, cor)), `falta ${nome}`);
  const ordem = (cor) => pecas.findIndex((p) => perto(p.cor, cor));
  assert.ok(ordem(ALVO.azul) < ordem(ALVO.vermelho) && ordem(ALVO.vermelho) < ordem(ALVO.amarelo));
  const vermelho = pecas[ordem(ALVO.vermelho)];
  assert.ok(Math.abs(vermelho.area - Math.PI * 24 ** 2) < 60, `área ${vermelho.area}`);
  for (const { pontos } of pecas) assert.deepEqual(pontos[0], pontos.at(-1), "peça fechada");
  assert.ok(vetorizar(alvo(), { pecas: 2 }).length <= 3, "respeita o orçamento de peças");
});

test("pintar uma foto: cores certas nos dois temas, leitura resumida e apagar pelo grupo", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Pintura" });
  const fundo = { tipo: "retangulo", x: 0, y: 0, largura: 400, altura: 260, cor: "#1e5a8c", fundo: "#1e5a8c", preenchimento: "solido", rugosidade: 0 };
  const disco = { ...fundo, tipo: "elipse", x: 120, y: 60, largura: 160, altura: 140, cor: "#c86428", fundo: "#c86428" };
  const riscos = Array.from({ length: 60 }, (_, i) => ({ ...disco, tipo: "linha", x: undefined, pontos: [[10 + i * 6, 215], [10 + i * 6, 245]], espessura: 2 }));
  const modelo = await usar("desenhar", { quadro: id, adicionar: [fundo, disco, ...riscos], simular: true });
  const foto = path.join(process.env.DRAWLY_MCP_PASTA, "foto.png");
  writeFileSync(foto, Buffer.from(modelo.imagem, "base64"));

  for (const tema of ["claro", "escuro"]) {
    const { imagem, gravado } = await usar("pintar", { quadro: id, imagem: foto, tema, claridade: 1, pecas: 200, simular: true });
    assert.equal(gravado, false);
    guardar(`pintura-${tema}`, imagem);
    const { pecas } = await decompor({ base64: imagem, pecas: 40, claridade: 1 });
    for (const cor of [[30, 90, 140], [200, 100, 40]])
      assert.ok(pecas.some((p) => p.area > 2000 && perto(p.cor, cor, 25)), `${tema}: falta ${cor}`);
  }
  assert.equal((await cena(id)).revisao, 0);

  const { pecas, area } = await usar("pintar", { quadro: id, imagem: foto, tema: "claro", x: 50, y: 70, largura: 600 });
  assert.ok(pecas > 40, `${pecas} peças`);
  const { elementos } = await usar("ler_quadro", { quadro: id });
  assert.equal(elementos.length, 1);
  assert.equal(elementos[0].pecas, pecas);
  assert.ok(Math.abs(elementos[0].x - 50) < 3 && Math.abs(elementos[0].largura - 600) < 6);
  assert.ok(Math.abs(elementos[0].altura - area.altura) < 6);
  await usar("desenhar", { quadro: id, apagar: [elementos[0].id] });
  assert.equal(vivos(await cena(id)).length, 0);
});

test("recorte limita a pintura; imagem inválida dá erro claro", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Recorte" });
  const foto = path.join(process.env.DRAWLY_MCP_PASTA, "foto.png");
  const recorte = [[0.3, 0.2], [0.7, 0.2], [0.7, 0.8], [0.3, 0.8]];
  await usar("pintar", { quadro: id, imagem: foto, tema: "claro", largura: 1000, recorte, nome: "Vaso" });
  const linhas = vivos(await cena(id));
  assert.ok(linhas.every((e) => e.customData?.camada === "Vaso" && e.customData.foto === "foto.png"));
  assert.ok(Math.min(...linhas.map((e) => e.x + Math.min(...e.points.map((p) => p[0])))) > 295);
  assert.ok(Math.max(...linhas.map((e) => e.x + Math.max(...e.points.map((p) => p[0])))) < 705);

  const falsa = path.join(process.env.DRAWLY_MCP_PASTA, "falsa.png");
  writeFileSync(falsa, "isto não é imagem");
  await assert.rejects(usar("pintar", { quadro: id, imagem: falsa, tema: "claro" }), /Não consegui abrir a imagem/);
  await assert.rejects(usar("pintar", { quadro: id, imagem: "foto.png", tema: "claro" }), /caminho completo/);
  await assert.rejects(usar("pintar", { quadro: id, imagem: `${falsa}.nada`, tema: "claro" }), /Não encontrei/);
});

test("luz vira halo agrupado e a cor pedida para o tema escuro aparece nele", async () => {
  const { id } = await usar("criar_quadro", { titulo: "Luz" });
  const { imagem } = await usar("desenhar", {
    quadro: id,
    tema: "escuro",
    adicionar: [
      { tipo: "retangulo", x: 0, y: 0, largura: 500, altura: 300, cor: "#3c5a78", fundo: "#3c5a78", preenchimento: "solido", rugosidade: 0 },
      { tipo: "luz", pontos: [[120, 150]], raio: 70 },
      { tipo: "luz", pontos: [[250, 60], [440, 60], [440, 240]], raio: 40 },
    ],
  });
  guardar("luz", imagem);
  assert.equal(new Set(vivos(await cena(id)).flatMap((e) => e.groupIds)).size, 2);
  const { pecas } = await decompor({ base64: imagem, pecas: 60, claridade: 1 });
  assert.ok(pecas.some((p) => p.area > 5000 && perto(p.cor, [60, 90, 120])));
  assert.ok(pecas.some((p) => p.cor[0] > 200), "o núcleo da luz é claro");
});
