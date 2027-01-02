// Tabela, esquema elétrico e desenho técnico: casos que uma pessoa pediria de verdade.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cena, guardar, usar, vivos } from "./teste-base.mjs";

const novo = async () => (await usar("criar_quadro", { titulo: "Desenhos" })).id;
const limpo = (r) => { assert.deepEqual(r.problemas ?? [], []); assert.deepEqual(r.avisos ?? [], []); };

const CIRCUITOS = {
  "pisca-555": {
    titulo: "Pisca-pisca com 555", subtitulo: "acende e apaga uma vez por segundo",
    pecas: [
      { id: "VCC", tipo: "alimentacao", coluna: 0, linha: 0, nome: "9 V" }, { id: "VC2", tipo: "alimentacao", coluna: 1.5, linha: 0, nome: "9 V" },
      { id: "R1", tipo: "resistor", coluna: 0, linha: 0.5, giro: 90, valor: "10 kΩ" }, { id: "R2", tipo: "resistor", coluna: 0, linha: 1.5, giro: 90, valor: "68 kΩ" },
      { id: "C1", tipo: "capacitor_polarizado", coluna: 0, linha: 2.6, giro: 90, valor: "10 µF" }, { id: "G1", tipo: "terra", coluna: 0, linha: 3.3 },
      { id: "U1", tipo: "ci", coluna: 1.5, linha: 1.5, valor: "NE555", pinos: { esquerda: ["DIS", "THR", "TRG"], direita: ["OUT"], cima: ["VCC", "RST"], baixo: ["GND"] }, destaque: true },
      { id: "G2", tipo: "terra", coluna: 1.5, linha: 2.6 }, { id: "R3", tipo: "resistor", coluna: 2.7, linha: 1.5, valor: "470 Ω" }, { id: "D1", tipo: "led", coluna: 3.4, linha: 2.1, giro: 90 }, { id: "G3", tipo: "terra", coluna: 3.4, linha: 2.8 },
    ],
    fios: [["VCC.a", "R1.a"], ["R1.b", "R2.a"], ["R1.b", "U1.DIS"], ["R2.b", "C1.a"], ["R2.b", "U1.THR"], ["U1.THR", "U1.TRG"], ["C1.b", "G1"], ["VC2.a", "U1.VCC"], ["U1.VCC", "U1.RST"], ["U1.GND", "G2"], ["U1.OUT", "R3.a"], ["R3.b", "D1.a"], ["D1.b", "G3"]],
  },
  "partida-direta": {
    titulo: "Partida direta do motor", subtitulo: "um toque liga, outro desliga",
    pecas: [
      { id: "L", tipo: "terminal", coluna: 0, linha: 0, nome: "Fase" }, { id: "F1", tipo: "fusivel", coluna: 0, linha: 0.6, giro: 90, valor: "2 A" }, { id: "S0", tipo: "contato_nf", coluna: 0, linha: 1.6, giro: 90, nome: "Desliga" },
      { id: "S1", tipo: "botao", coluna: 0, linha: 2.7, giro: 90, nome: "Liga" }, { id: "K1a", tipo: "contato_na", coluna: 1, linha: 2.7, giro: 90, nome: "K1", valor: "selo" }, { id: "K1", tipo: "bobina_rele", coluna: 0, linha: 3.8, giro: 90, valor: "contator", destaque: true }, { id: "N", tipo: "terminal", coluna: 0, linha: 4.6, nome: "Neutro" },
      { id: "H1", tipo: "lampada", coluna: 1, linha: 3.8, giro: 90, valor: "ligado" },
    ],
    fios: [["L", "F1.a"], ["F1.b", "S0.a"], ["S0.b", "S1.a"], ["S0.b", "K1a.a"], ["S1.b", "K1.a"], ["K1a.b", "S1.b"], ["K1.b", "N"], ["K1.a", "H1.a"], ["H1.b", "N"]],
  },
  "arduino": {
    titulo: "Termômetro com Arduino", subtitulo: "lê a temperatura e liga o ventilador",
    pecas: [
      { id: "U1", tipo: "ci", coluna: 1.5, linha: 1, nome: "Arduino Uno", pinos: { esquerda: ["5V", "A0", "GND"], direita: ["D9", "D13"] }, destaque: true }, { id: "U2", tipo: "ci", coluna: 0, linha: 1, nome: "LM35", pinos: { direita: ["VS", "OUT", "GND"] } },
      { id: "R1", tipo: "resistor", coluna: 3, linha: 0.9, valor: "1 kΩ" }, { id: "Q1", tipo: "transistor_npn", coluna: 4, linha: 0.9, valor: "TIP120" }, { id: "M1", tipo: "motor", coluna: 4.11, linha: -0.3, giro: 90, valor: "ventilador" }, { id: "D1", tipo: "diodo", coluna: 5.1, linha: -0.3, giro: 270, valor: "1N4007" }, { id: "V", tipo: "alimentacao", coluna: 4.11, linha: -1.1, nome: "12 V" }, { id: "G1", tipo: "terra", coluna: 4.11, linha: 1.7 },
    ],
    fios: [["U2.VS", "U1.5V"], ["U2.OUT", "U1.A0"], ["U2.GND", "U1.GND"], ["U1.D9", "R1.a"], ["R1.b", "Q1.b"], ["Q1.c", "M1.b"], ["M1.a", "V"], ["D1.b", "M1.a"], ["D1.a", "M1.b"], ["Q1.e", "G1"]],
  },
  "meio-somador": {
    titulo: "Somador completo", pecas: [
      { id: "A", tipo: "terminal", coluna: 0, linha: 0 , nome: "A"}, { id: "B", tipo: "terminal", coluna: 0, linha: 0.6, nome: "B" }, { id: "Ci", tipo: "terminal", coluna: 0, linha: 1.4, nome: "Vem 1" },
      { id: "X1", tipo: "porta_ou_exclusivo", coluna: 1.2, linha: 0.3 }, { id: "X2", tipo: "porta_ou_exclusivo", coluna: 2.8, linha: 0.5 }, { id: "E1", tipo: "porta_e", coluna: 2.8, linha: 1.5 }, { id: "E2", tipo: "porta_e", coluna: 2.8, linha: 2.5 }, { id: "O1", tipo: "porta_ou", coluna: 4.2, linha: 2 }, { id: "S", tipo: "terminal", coluna: 5.2, linha: 0.5, nome: "Soma" }, { id: "Co", tipo: "terminal", coluna: 5.2, linha: 2, nome: "Vai 1" },
    ],
    fios: [["A", "X1.a"], ["B", "X1.b"], ["X1.s", "X2.a"], ["Ci", "X2.b"], ["X1.s", "E1.a"], ["Ci", "E1.b"], ["A", "E2.a"], ["B", "E2.b"], ["X2.s", "S"], ["E1.s", "O1.a"], ["E2.s", "O1.b"], ["O1.s", "Co"]],
  },
  "ampop": {
    titulo: "Amplificador de 11 vezes", pecas: [
      { id: "Vi", tipo: "terminal", coluna: 0, linha: 1.2, nome: "Entrada" }, { id: "U1", tipo: "ampop", coluna: 2, linha: 1.06, valor: "LM358", destaque: true }, { id: "R2", tipo: "resistor", coluna: 2, linha: 0, valor: "10 kΩ" }, { id: "R1", tipo: "resistor", coluna: 0.9, linha: 0, valor: "1 kΩ" }, { id: "G", tipo: "terra", coluna: 0.3, linha: 0.5 }, { id: "Vo", tipo: "terminal", coluna: 3.4, linha: 0.7, nome: "Saída" },
    ],
    fios: [["Vi", "U1.+"], ["U1.-", "R1.b"], ["R1.a", "G"], ["R1.b", "R2.a"], ["R2.b", "U1.s"], ["U1.s", "Vo"]],
  },
};
const fios = (c) => ({ ...c, fios: c.fios.map(([de, para]) => ({ de, para })) });

for (const [nome, circuito] of Object.entries(CIRCUITOS))
  test(`circuito: ${nome}`, async () => {
    const quadro = await novo();
    const r = await usar("circuito", { quadro, ...fios(circuito), simular: true });
    guardar(`circuito-${nome}`, r.imagem);
    limpo(nome === "arduino" ? { ...r, avisos: r.avisos?.filter((a) => !a.startsWith("U1.D13")) } : r);
  });

test("circuito: peça, pino e lugar errados são explicados", async () => {
  const quadro = await novo();
  const R = { id: "R1", tipo: "resistor", coluna: 0, linha: 0 };
  await assert.rejects(usar("circuito", { quadro, pecas: [R], fios: [{ de: "R1.a", para: "R9.a" }] }), /R9\.a, mas essa peça não existe/);
  await assert.rejects(usar("circuito", { quadro, pecas: [R], fios: [{ de: "R1.a", para: "R1.z" }] }), /Os pinos são: a, b/);
  assert.match((await usar("circuito", { quadro, pecas: [R, { ...R, id: "R2" }], fios: [], simular: true })).problemas[0], /no mesmo lugar/);
});

test("circuito: todos os símbolos", async () => {
  const { TIPOS_DE_PECA } = await import("./circuito.mjs");
  const quadro = await novo();
  const pecas = TIPOS_DE_PECA.map((tipo, i) => ({ id: `P${i}`, nome: tipo, tipo, coluna: (i % 7) * 1.1, linha: Math.floor(i / 7) * 1.1, ...(tipo === "ci" && { pinos: { esquerda: ["A", "B"], direita: ["S"] } }) }));
  const r = await usar("circuito", { quadro, titulo: "Símbolos", pecas, fios: [], simular: true });
  guardar("circuito-simbolos", r.imagem);
  assert.deepEqual(r.problemas ?? [], []);
});

test("tabela: grava, alinha e recusa linha torta", async () => {
  const quadro = await novo();
  const r = await usar("tabela", {
    quadro, titulo: "Plano da turma", subtitulo: "o Pro compensa a partir de três pessoas",
    colunas: ["", "Grátis", "Pro", "Equipe"],
    linhas: [["Quadros", "5", "ilimitados", "ilimitados"], ["Otto", "não", "sim", "sim"], ["Histórico de versões", "7 dias", "90 dias", "1 ano"], ["Entrar com a conta da empresa", "não", "não", "sim"], ["Preço por pessoa", "R$ 0", "R$ 29", "R$ 59"]],
    destaque: "Pro", nota: "preços fictícios",
  });
  guardar("tabela-planos", r.imagem);
  limpo(r);
  assert.ok(vivos(await cena(quadro)).some((e) => e.type === "text" && e.text === "R$ 29"));
  await assert.rejects(usar("tabela", { quadro, colunas: ["a", "b"], linhas: [["1"]] }), /linha 1 tem 1 células/);
});

test("desenho técnico: peça em três vistas e detalhe de obra", async () => {
  const quadro = await novo();
  const r = await usar("desenho_tecnico", {
    quadro, titulo: "Mancal do eixo", subtitulo: "furo de 30 com folga para o rolamento", unidade: "mm",
    vistas: [
      { nome: "Frontal", coluna: 0, linha: 0, formas: [{ tipo: "poligono", pontos: [[0, 90], [0, 75], [30, 75], [30, 40], [90, 40], [90, 75], [120, 75], [120, 90]] , traco: "fina" }, { tipo: "retangulo", x: 0, y: 75, largura: 120, altura: 15 }, { tipo: "arco", x: 60, y: 40, raio: 30, inicio: 180, fim: 360 }, { tipo: "linha", pontos: [[30, 40], [30, 75]] }, { tipo: "linha", pontos: [[90, 40], [90, 75]] }, { tipo: "circulo", x: 60, y: 40, raio: 15, destaque: true }, { tipo: "linha", pontos: [[10, 75], [10, 90]], traco: "oculta" }, { tipo: "linha", pontos: [[20, 75], [20, 90]], traco: "oculta" }, { tipo: "linha", pontos: [[100, 75], [100, 90]], traco: "oculta" }, { tipo: "linha", pontos: [[110, 75], [110, 90]], traco: "oculta" }], cotas: [{ de: [0, 90], para: [120, 90] }, { de: [15, 90], para: [105, 90], lado: "baixo" }, { de: [120, 75], para: [120, 90] }, { de: [0, 40], para: [0, 90], lado: "esquerda" }, { em: [60, 40], raio: 15 }, { em: [60, 40], raio: 30, diametro: false }] },
      { nome: "Corte A-A", coluna: 1, linha: 0, formas: [{ tipo: "retangulo", x: 0, y: 10, largura: 40, altura: 80, hachura: true }, { tipo: "retangulo", x: 0, y: 25, largura: 40, altura: 30, vazio: true }, { tipo: "linha", pontos: [[-8, 40], [48, 40]], traco: "eixo" }], cotas: [{ de: [0, 90], para: [40, 90] }], chamadas: [{ texto: "ferro fundido", em: [34, 18] }, { texto: "fora da peça", em: [60, 70] }] },
      { nome: "Superior", coluna: 0, linha: 1, formas: [{ tipo: "retangulo", x: 0, y: 0, largura: 120, altura: 40 }, { tipo: "retangulo", x: 30, y: 0, largura: 60, altura: 40 }, { tipo: "circulo", x: 15, y: 20, raio: 5 }, { tipo: "circulo", x: 105, y: 20, raio: 5 }, { tipo: "linha", pontos: [[60, -6], [60, 46]], traco: "corte" }], cotas: [{ em: [105, 20], raio: 5, texto: "2x Ø 10" }] },
    ],
    notas: ["tolerância geral ± 0,1"],
  });
  guardar("tecnico-mancal", r.imagem);
  limpo(r);
  const obra = await usar("desenho_tecnico", {
    quadro, titulo: "Sapata e pilar", unidade: "cm", simular: true,
    vistas: [{ nome: "Corte", formas: [{ tipo: "poligono", pontos: [[0, 90], [120, 90], [120, 70], [80, 50], [40, 50], [0, 70]], hachura: true }, { tipo: "retangulo", x: 50, y: 0, largura: 20, altura: 50, hachura: true }, { tipo: "retangulo", x: -5, y: 90, largura: 130, altura: 5 }, { tipo: "linha", pontos: [[-30, 10], [50, 10]] }, { tipo: "linha", pontos: [[70, 10], [150, 10]] }], cotas: [{ de: [0, 90], para: [120, 90], lado: "baixo" }, { de: [50, 0], para: [70, 0], lado: "cima" }, { de: [120, 70], para: [120, 90], lado: "direita" }, { de: [120, 10], para: [120, 90], lado: "direita" }], chamadas: [{ texto: "concreto 25 MPa", em: [30, 75] }, { texto: "lastro de concreto magro", em: [10, 92] }, { texto: "nível do terreno", em: [-20, 10] }] }],
  });
  guardar("tecnico-sapata", obra.imagem);
  limpo(obra);
});

test("design system: refaz o antigo no mesmo lugar, sem sobrepor nada e com letra que se lê", async () => {
  const quadro = await novo();
  await usar("desenhar", { quadro, adicionar: [{ tipo: "texto", x: 40, y: 60, texto: "Cores antigas" }, { tipo: "retangulo", x: 40, y: 100, largura: 90, altura: 60, texto: "Azul" }] });
  const pedido = {
    quadro, titulo: "Design system da Loja", subtitulo: "uma cor manda, o resto apoia", apagar: ["tudo"],
    cores: [{ nome: "Primária", hex: "#1971c2", principal: true }, { nome: "Erro", hex: "#e03131" }, { nome: "Sucesso", hex: "#2f9e44" }, { nome: "Aviso", hex: "#f08c00" }, { nome: "Fundo", hex: "#f5f5f7" }, { nome: "Cinza", hex: "#868e96" }],
    tipografia: [{ nome: "Título", tamanho: 40, negrito: true }, { nome: "Subtítulo", tamanho: 24 }, { nome: "Texto corrido", tamanho: 16 }, { nome: "Legenda", tamanho: 12 }],
    botoes: [{ texto: "Comprar", tipo: "primario", nome: "Primário" }, { texto: "Cancelar", tipo: "secundario", nome: "Secundário" }, { texto: "Excluir", tipo: "perigo", nome: "Perigo" }, { texto: "Ver mais", tipo: "texto", nome: "Texto" }, { texto: "Comprar", tipo: "desativado", nome: "Desativado" }],
    campos: [{ texto: "Seu e-mail" }, { texto: "ana@loja.com", estado: "foco" }, { texto: "ana@loja", estado: "erro", ajuda: "Falta o final, como .com" }],
    espacos: [4, 8, 16, 24, 32, 64], cantos: [0, 8, 12, 24], cartoes: [{ titulo: "Camiseta gato", texto: "R$ 79", botao: "Comprar" }, { titulo: "Camiseta do gato astronauta", texto: "R$ 89", botao: "Comprar" }],
    regras: ["Um botão primário por tela", "Erro sempre em vermelho, com a frase que diz como corrigir"],
  };
  const r = await usar("design_system", pedido);
  guardar("design-system", r.imagem);
  limpo(r);
  assert.equal(r.apagadas, 3);
  const pecas = vivos(await cena(quadro));
  assert.ok(!pecas.some((e) => e.text === "Cores antigas"));
  const textos = pecas.filter((e) => e.type === "text");
  for (const a of textos) for (const b of textos) if (a.id < b.id) assert.ok(a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1 || a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1, `"${a.text}" em cima de "${b.text}"`);
  assert.equal(textos.find((e) => e.text === "Excluir").strokeColor, "#fffffffe");
  assert.equal(Math.min(...pecas.map((e) => e.x)), 40);
});
