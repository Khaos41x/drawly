import { cruzam } from "./composicao.mjs";
import { AZUL, arredondar, cabecalho, CINZA, TINTA } from "./folha.mjs";

/** Distância entre fios vizinhos. Todo pino cai nessa malha. */
const U = 20;
export const PASSO = { coluna: 180, linha: 140 };
const volta = (cx, cy, r, de = 0, ate = 360, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = ((de + ((ate - de) * i) / n) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const ret = (x, y, l, a) => [[x, y], [x + l, y], [x + l, y + a], [x, y + a], [x, y]];
const pontaDe = ([x, y], [dx, dy], t = 9) => { const m = Math.hypot(dx, dy); const [a, b] = [dx / m, dy / m]; return [[x - a * t - b * t * 0.55, y - b * t + a * t * 0.55], [x, y], [x - a * t + b * t * 0.55, y - b * t - a * t * 0.55]]; };
const fios = (dentro) => [[[-60, 0], [-dentro, 0]], [[dentro, 0], [60, 0]]];
const dois = (dentro, tracos, extra = {}) => ({ pinos: { a: [-60, 0], b: [60, 0] }, tracos: [...fios(dentro), ...tracos], caixa: [-40, -24, 80, 48], ...extra });
const redondo = (letra, extra = []) => dois(26, [volta(0, 0, 26), ...extra], { letra, caixa: [-28, -28, 56, 56] });
const raios = [[[4, -22], [16, -36]], pontaDe([16, -36], [12, -14], 7), [[16, -18], [28, -32]], pontaDe([28, -32], [12, -14], 7)];
const triangulo = { pontos: [[-16, -16], [14, 0], [-16, 16], [-16, -16]], cheio: true };
const porta = (corpo, negada, pinos = { a: [-60, -20], b: [-60, 20], s: [80, 0] }, entra = -30) => ({
  pinos,
  tracos: [...Object.entries(pinos).filter(([p]) => p !== "s").map(([, [x, y]]) => [[x, y], [entra, y]]), ...corpo, ...(negada ? [volta(38, 0, 6)] : []), [[negada ? 44 : 32, 0], pinos.s]],
  caixa: [-34, -32, 78, 64],
});
const E_ = [[[-30, -30], [0, -30], ...volta(0, 0, 30, -90, 90, 14), [-30, 30], [-30, -30]]];
const curva = (p, q, r, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [0, 1].map((k) => (1 - t) ** 2 * p[k] + 2 * t * (1 - t) * q[k] + t * t * r[k]); });
const OU = [[...curva([-34, -30], [14, -30], [32, 0]), ...curva([32, 0], [14, 30], [-34, 30]), ...curva([-34, 30], [-18, 0], [-34, -30])]];
const transistor = (npn) => ({
  pinos: { b: [-60, 0], c: [20, -60], e: [20, 60] },
  tracos: [volta(4, 0, 32), [[-60, 0], [-12, 0]], { pontos: [[-12, -18], [-12, 18]], grosso: true }, [[-12, -8], [20, -28], [20, -60]], [[-12, 8], [20, 28], [20, 60]], npn ? pontaDe([14, 24.2], [32, 20], 10) : pontaDe([-4, 13], [-32, -20], 10)],
  caixa: [-30, -34, 70, 68],
});
const mosfet = (n) => ({
  pinos: { g: [-60, 0], d: [20, -60], s: [20, 60] },
  tracos: [volta(4, 0, 34), [[-60, 0], [-18, 0]], [[-18, -18], [-18, 18]], ...[[-24, -12], [-6, 6], [12, 24]].map(([a, b]) => ({ pontos: [[-10, a], [-10, b]], grosso: true })), [[-10, -18], [20, -18], [20, -60]], [[-10, 18], [20, 18], [20, 60]], [[-10, 0], [20, 0], [20, 18]], n ? pontaDe([-8, 0], [-1, 0], 9) : pontaDe([12, 0], [1, 0], 9)],
  caixa: [-32, -36, 74, 72],
});
const bobina = (x, de, ate, n) => Array.from({ length: n }, (_, i) => volta(x, de + ((ate - de) * (i + 0.5)) / n, (ate - de) / n / 2, -90, 90, 10));

const PECAS = {
  resistor: dois(36, [[[-36, 0], [-30, -12], [-18, 12], [-6, -12], [6, 12], [18, -12], [30, 12], [36, 0]]], { caixa: [-40, -16, 80, 32] }),
  potenciometro: { pinos: { a: [-60, 0], b: [60, 0], c: [0, -60] }, tracos: [...fios(36), [[-36, 0], [-30, -12], [-18, 12], [-6, -12], [6, 12], [18, -12], [30, 12], [36, 0]], [[0, -60], [0, -14]], pontaDe([0, -12], [0, 1], 10)], caixa: [-40, -30, 80, 46] },
  capacitor: dois(6, [{ pontos: [[-6, -22], [-6, 22]], grosso: true }, { pontos: [[6, -22], [6, 22]], grosso: true }], { caixa: [-20, -24, 40, 48] }),
  capacitor_polarizado: dois(6, [{ pontos: [[-6, -22], [-6, 22]], grosso: true }, { pontos: volta(48, 0, 42, 149, 211, 10), grosso: true }, [[-26, -18], [-14, -18]], [[-20, -24], [-20, -12]]], { caixa: [-28, -26, 48, 50] }),
  indutor: dois(36, [[...volta(-27, 0, 9, 180, 360, 8), ...volta(-9, 0, 9, 180, 360, 8), ...volta(9, 0, 9, 180, 360, 8), ...volta(27, 0, 9, 180, 360, 8)]], { caixa: [-40, -14, 80, 24] }),
  diodo: dois(15, [triangulo, { pontos: [[15, -16], [15, 16]], grosso: true }], { caixa: [-24, -20, 48, 40] }),
  zener: dois(15, [triangulo, { pontos: [[8, -20], [15, -16], [15, 16], [22, 20]], grosso: true }], { caixa: [-24, -22, 50, 44] }),
  led: dois(15, [triangulo, { pontos: [[15, -16], [15, 16]], grosso: true }, ...raios], { caixa: [-24, -38, 56, 58] }),
  fotodiodo: dois(15, [triangulo, { pontos: [[15, -16], [15, 16]], grosso: true }, [[16, -36], [4, -22]], pontaDe([4, -22], [-12, 14], 7), [[28, -32], [16, -18]], pontaDe([16, -18], [-12, 14], 7)], { caixa: [-24, -38, 56, 58] }),
  bateria: dois(18, [[[-18, -24], [-18, 24]], { pontos: [[-6, -12], [-6, 12]], grosso: true }, [[6, -24], [6, 24]], { pontos: [[18, -12], [18, 12]], grosso: true }, [[-38, -18], [-28, -18]], [[-33, -23], [-33, -13]], [[28, -18], [38, -18]]], { caixa: [-40, -26, 80, 52] }),
  fonte_cc: redondo(null, [[[-18, 0], [-8, 0]], [[-13, -5], [-13, 5]], [[8, 0], [18, 0]]]),
  fonte_ca: redondo(null, [curva([-14, 0], [-7, -18], [0, 0], 8), curva([0, 0], [7, 18], [14, 0], 8)]),
  fonte_corrente: redondo(null, [[[-15, 0], [15, 0]], pontaDe([16, 0], [1, 0], 10)]),
  lampada: redondo(null, [[[-18.4, -18.4], [18.4, 18.4]], [[-18.4, 18.4], [18.4, -18.4]]]),
  motor: redondo("M"),
  gerador: redondo("G"),
  voltimetro: redondo("V"),
  amperimetro: redondo("A"),
  fusivel: dois(60, [ret(-26, -10, 52, 20), [[-60, 0], [60, 0]]], { caixa: [-30, -14, 60, 28] }),
  interruptor: dois(28, [volta(-24, 0, 4, 0, 360, 10), volta(24, 0, 4, 0, 360, 10), [[-21, -3], [22, -24]]], { caixa: [-32, -28, 64, 36] }),
  botao: dois(28, [volta(-24, 0, 4, 0, 360, 10), volta(24, 0, 4, 0, 360, 10), [[-28, -14], [28, -14]], [[0, -14], [0, -28]], [[-10, -28], [10, -28]]], { caixa: [-32, -32, 64, 40] }),
  contato_na: dois(10, [{ pontos: [[-10, -18], [-10, 18]], grosso: true }, { pontos: [[10, -18], [10, 18]], grosso: true }], { caixa: [-20, -22, 40, 44] }),
  contato_nf: dois(10, [{ pontos: [[-10, -18], [-10, 18]], grosso: true }, { pontos: [[10, -18], [10, 18]], grosso: true }, [[-20, 18], [20, -18]]], { caixa: [-22, -22, 44, 44] }),
  bobina_rele: dois(22, [ret(-22, -16, 44, 32), [[-22, 16], [22, -16]]], { caixa: [-26, -20, 52, 40] }),
  disjuntor: dois(28, [[[-28, 0], [20, -22]], [[20, -6], [32, 6]], [[20, 6], [32, -6]]], { caixa: [-32, -28, 66, 38] }),
  cristal: dois(18, [{ pontos: [[-18, -18], [-18, 18]], grosso: true }, { pontos: [[18, -18], [18, 18]], grosso: true }, ret(-10, -22, 20, 44)], { caixa: [-24, -26, 48, 52] }),
  alto_falante: { pinos: { a: [-40, -20], b: [-40, 20] }, tracos: [[[-40, -20], [-14, -20]], [[-40, 20], [-14, 20]], ret(-14, -28, 16, 56), [[2, -28], [24, -46], [24, 46], [2, 28]]], caixa: [-20, -48, 48, 96] },
  terra: { pinos: { a: [0, 0] }, tracos: [[[0, 0], [0, 16]], { pontos: [[-20, 16], [20, 16]], grosso: true }, { pontos: [[-12, 24], [12, 24]], grosso: true }, { pontos: [[-5, 32], [5, 32]], grosso: true }], caixa: [-22, 8, 44, 28], sai: { a: [0, -1] }, fixa: true },
  alimentacao: { pinos: { a: [0, 0] }, tracos: [[[0, 0], [0, -16]], { pontos: [[-18, -16], [18, -16]], grosso: true }], caixa: [-20, -20, 40, 14], sai: { a: [0, 1] }, fixa: true, nomeEmCima: true },
  terminal: { pinos: { a: [0, 0] }, tracos: [{ pontos: volta(0, 0, 6, 0, 360, 12), vazio: true }], caixa: [-7, -7, 14, 14] },
  transistor_npn: transistor(true),
  transistor_pnp: transistor(false),
  mosfet_n: mosfet(true),
  mosfet_p: mosfet(false),
  ampop: { pinos: { "-": [-60, -20], "+": [-60, 20], s: [80, 0] }, tracos: [[[-36, -44], [48, 0], [-36, 44], [-36, -44]], [[-60, -20], [-36, -20]], [[-60, 20], [-36, 20]], [[48, 0], [80, 0]], [[-28, -20], [-16, -20]], [[-28, 20], [-16, 20]], [[-22, 14], [-22, 26]]], caixa: [-38, -46, 90, 92] },
  porta_e: porta(E_),
  porta_nao_e: porta(E_, true),
  porta_ou: porta(OU, false, undefined, -27),
  porta_nao_ou: porta(OU, true, undefined, -27),
  porta_ou_exclusivo: porta([...OU, curva([-42, -30], [-26, 0], [-42, 30])], false, undefined, -34),
  porta_nao: porta([[[-28, -26], [32, 0], [-28, 26], [-28, -26]]], true, { a: [-60, 0], s: [60, 0] }, -28),
  transformador: { pinos: { p1: [-60, -40], p2: [-60, 40], s1: [60, -40], s2: [60, 40] }, tracos: [[[-60, -40], [-18, -40]], [[-60, 40], [-18, 40]], [[60, -40], [18, -40]], [[60, 40], [18, 40]], ...bobina(-18, -40, 40, 4), ...bobina(-18, -40, 40, 4).map((b) => b.map(([x, y]) => [-x, y])), [[-4, -42], [-4, 42]], [[4, -42], [4, 42]]], caixa: [-30, -46, 60, 92] },
};
export const TIPOS_DE_PECA = [...Object.keys(PECAS), "ci"];
export const PINOS = Object.entries(PECAS).map(([tipo, { pinos }]) => `${tipo}: ${Object.keys(pinos).join(", ")}`).join("; ");

/** Caixa com os pinos que a pessoa disser: microcontrolador, 555, regulador, módulo, CLP. */
function integrado({ id, nome = id, valor = "", pinos = {} }) {
  const { esquerda = [], direita = [], cima = [], baixo = [] } = pinos;
  if (!esquerda.length && !direita.length && !cima.length && !baixo.length) throw new Error(`${id} é um ci: diga os pinos em esquerda, direita, cima e baixo.`);
  const letras = (l) => Math.max(0, ...l.map((p) => p.length)) * 9;
  const meiaMalha = (v) => Math.ceil(v / (U * 2)) * U * 2;
  const l = meiaMalha(Math.max(120, letras(esquerda) + letras(direita) + Math.max(nome.length * 12, valor.length * 11) + 50, Math.max(cima.length, baixo.length) * 60 + 40));
  const a = meiaMalha(Math.max(80, Math.max(esquerda.length, direita.length) * 40 + 40));
  const espalhar = (lista, passo) => lista.map((_, i) => Math.round(((i - (lista.length - 1) / 2) * passo) / U) * U);
  const saida = { pinos: {}, sai: {}, tracos: [{ pontos: ret(-l / 2, -a / 2, l, a), grosso: true }], caixa: [-l / 2, -a / 2, l, a], nomes: [], dentro: true };
  const por = (lista, desvios, ponto, raiz, sai, nome) =>
    lista.forEach((p, i) => {
      if (saida.pinos[p]) throw new Error(`${id} tem dois pinos chamados ${p}.`);
      saida.pinos[p] = ponto(desvios[i]);
      saida.sai[p] = sai;
      saida.tracos.push([saida.pinos[p], raiz(desvios[i])]);
      saida.nomes.push({ texto: p, ...nome(desvios[i]) });
    });
  por(esquerda, espalhar(esquerda, 40), (d) => [-l / 2 - U, d], (d) => [-l / 2, d], [-1, 0], (d) => ({ x: -l / 2 + 8, y: d, lado: "esquerda" }));
  por(direita, espalhar(direita, 40), (d) => [l / 2 + U, d], (d) => [l / 2, d], [1, 0], (d) => ({ x: l / 2 - 8, y: d, lado: "direita" }));
  por(cima, espalhar(cima, 60), (d) => [d, -a / 2 - U], (d) => [d, -a / 2], [0, -1], (d) => ({ x: d, y: -a / 2 + 16, lado: "centro" }));
  por(baixo, espalhar(baixo, 60), (d) => [d, a / 2 + U], (d) => [d, a / 2], [0, 1], (d) => ({ x: d, y: a / 2 - 16, lado: "centro" }));
  return saida;
}

const girado = ([x, y], giro) => [[x, y], [-y, x], [-x, -y], [y, -x]][giro / 90];
const naMalha = (v) => Math.round(v / U) * U;
const chave = (x, y) => `${x},${y}`;
const RUMOS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

function situar(c) {
  const modelo = c.tipo === "ci" ? integrado(c) : PECAS[c.tipo];
  const giro = (((c.giro ?? 0) % 360) + 360) % 360;
  const [x, y] = [naMalha(c.coluna * PASSO.coluna), naMalha(c.linha * PASSO.linha)];
  const levar = (p) => { const [a, b] = girado(p, giro); return [x + a, y + b]; };
  const [bx, by, bl, ba] = modelo.caixa;
  const cantos = [[bx, by], [bx + bl, by + ba]].map(levar);
  const caixa = { x: Math.min(cantos[0][0], cantos[1][0]), y: Math.min(cantos[0][1], cantos[1][1]), largura: Math.abs(cantos[0][0] - cantos[1][0]), altura: Math.abs(cantos[0][1] - cantos[1][1]) };
  const pinos = Object.fromEntries(
    Object.entries(modelo.pinos).map(([nome, p]) => {
      const ponto = levar(p);
      const centro = levar([bx + bl / 2, by + ba / 2]);
      const [dx, dy] = [ponto[0] - centro[0], ponto[1] - centro[1]];
      const fora = modelo.sai?.[nome] ? girado(modelo.sai[nome], giro) : c.tipo === "terminal" ? undefined : Math.abs(dx) / caixa.largura >= Math.abs(dy) / caixa.altura ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
      return [nome, { ponto, fora }];
    }),
  );
  return { ...c, modelo, giro, x, y, levar, caixa, pinos };
}

/** Caminho mais curto e com menos curvas, sem passar por cima de peça nem correr por cima de outro fio. */
function tracar(de, para, rede, bloqueado, uso, area) {
  const fila = [];
  const por = (item) => { let i = fila.push(item) - 1; for (let p; i && fila[(p = (i - 1) >> 1)].f > item.f; i = p) fila[i] = fila[p]; fila[i] = item; };
  const tirar = () => { const topo = fila[0]; const u = fila.pop(); if (fila.length) { let i = 0; for (let k; (k = 2 * i + 1) < fila.length; i = k) { if (k + 1 < fila.length && fila[k + 1].f < fila[k].f) k++; if (fila[k].f >= u.f) break; fila[i] = fila[k]; } fila[i] = u; } return topo; };
  const falta = (x, y) => (Math.abs(x - para.ponto[0]) + Math.abs(y - para.ponto[1])) / U;
  const melhor = new Map();
  const [sx, sy] = de.ponto;
  por({ f: falta(sx, sy), g: 0, x: sx, y: sy, r: -1, antes: null });
  while (fila.length) {
    const no = tirar();
    const k = `${no.x},${no.y},${no.r}`;
    if (melhor.get(k) < no.g) continue;
    if (no.x === para.ponto[0] && no.y === para.ponto[1]) {
      const pontos = [];
      for (let p = no; p; p = p.antes) pontos.push([p.x, p.y]);
      return pontos.reverse();
    }
    for (let r = 0; r < 4; r++) {
      if (no.r >= 0 && (r + 2) % 4 === no.r) continue;
      const [dx, dy] = RUMOS[r];
      // Do pino o fio pode sair de lado, nunca para dentro da peça.
      if (no.r < 0 && de.fora && de.fora[0] === -dx && de.fora[1] === -dy) continue;
      const [x, y] = [no.x + dx * U, no.y + dy * U];
      if (x < area.x1 || x > area.x2 || y < area.y1 || y > area.y2) continue;
      const chegou = x === para.ponto[0] && y === para.ponto[1];
      if (chegou && para.fora && para.fora[0] === dx && para.fora[1] === dy) continue;
      const torto = (no.r < 0 && de.fora && !(de.fora[0] === dx && de.fora[1] === dy) ? 2 : 0) + (chegou && para.fora && !(para.fora[0] === -dx && para.fora[1] === -dy) ? 2 : 0);
      const dono = bloqueado.get(chave(x, y));
      if (!chegou && dono !== undefined && dono !== rede) continue;
      const trecho = uso.trechos.get(dx ? `h${Math.min(x, no.x)},${y}` : `v${x},${Math.min(y, no.y)}`);
      if (trecho !== undefined && trecho !== rede) continue;
      const no_ = uso.nos.get(chave(x, y));
      const vira = no.r >= 0 && r !== no.r;
      // Cruzar é permitido só reto e no meio do outro fio, nunca numa curva ou emenda dele.
      const estranho = no_ && [...no_].some((n) => n !== rede);
      if (estranho && uso.cantos.has(chave(x, y))) continue;
      if (vira && uso.nos.has(chave(no.x, no.y)) && [...uso.nos.get(chave(no.x, no.y))].some((n) => n !== rede)) continue;
      if (chegou && estranho) continue;
      const g = no.g + (trecho === rede ? 0.3 : 1) + (vira ? 3 : 0) + (estranho ? 4 : 0) + torto;
      const kk = `${x},${y},${r}`;
      if (!(melhor.get(kk) <= g)) { melhor.set(kk, g); por({ f: g + falta(x, y) * 0.3, g, x, y, r, antes: no }); }
    }
  }
  return null;
}

/** Entrada, saída, terra e alimentação ficam na reta do pino que servem: o fio sai sem degrau. */
function alinhar(porId, ligacoes) {
  const donoDe = (onde) => porId.get(onde.split(".")[0]);
  for (const c of porId.values()) {
    if (!["terminal", "terra", "alimentacao"].includes(c.tipo)) continue;
    const meus = ligacoes.filter((l) => donoDe(l.de) === c || donoDe(l.para) === c);
    if (meus.length !== 1) continue;
    const outro = donoDe(meus[0].de) === c ? meus[0].para : meus[0].de;
    const alvo = donoDe(outro)?.pinos[outro.slice(outro.indexOf(".") + 1)];
    if (!alvo?.fora || donoDe(outro) === c) continue;
    const [dx, dy] = [alvo.ponto[0] - c.x, alvo.ponto[1] - c.y];
    const deitado = alvo.fora[0] && c.tipo === "terminal" && dy && Math.abs(dy) <= 3 * U && Math.abs(dx) > 2 * U;
    const emPe = alvo.fora[1] && dx && Math.abs(dx) <= 3 * U && Math.abs(dy) > 2 * U;
    if (!deitado && !emPe) continue;
    const novo = situar({ ...c, coluna: (c.x + (emPe ? dx : 0)) / PASSO.coluna, linha: (c.y + (deitado ? dy : 0)) / PASSO.linha });
    if ([...porId.values()].every((o) => o === c || !cruzam(novo.caixa, o.caixa, 16))) porId.set(c.id, novo);
  }
}

export async function desenharCircuito(elementos, { titulo, subtitulo, pecas: pedidas, fios: ligacoes, notas = [], x, y }, medir) {
  const porId = new Map();
  for (const c of pedidas) {
    if (porId.has(c.id)) throw new Error(`Há duas peças com o id ${c.id}.`);
    porId.set(c.id, situar(c));
  }
  alinhar(porId, ligacoes);
  const pecas = [...porId.values()];
  const problemas = [];
  const avisos = [];
  pecas.forEach((a, i) => pecas.slice(i + 1).forEach((b) => cruzam(a.caixa, b.caixa, 12) && problemas.push(`${a.id} e ${b.id} estão no mesmo lugar: mude coluna ou linha de uma delas.`)));
  const pino = (onde) => {
    const corte = onde.indexOf(".");
    const peca = porId.get(corte < 0 ? onde : onde.slice(0, corte));
    if (!peca) throw new Error(`O fio fala de ${onde}, mas essa peça não existe. Peças: ${[...porId.keys()].join(", ")}.`);
    const nomes = Object.keys(peca.pinos);
    const nome = corte < 0 && nomes.length === 1 ? nomes[0] : onde.slice(corte + 1);
    if (!peca.pinos[nome]) throw new Error(`${peca.id} (${peca.tipo}) não tem o pino "${nome}". Os pinos são: ${nomes.join(", ")}.`);
    return { ...peca.pinos[nome], id: `${peca.id}.${nome}` };
  };
  const pares = ligacoes.map(({ de, para, ...resto }) => ({ de: pino(de), para: pino(para), ...resto }));
  // Tudo que se toca por fio é uma rede só.
  const pai = new Map();
  const raiz = (i) => { while (pai.has(i) && pai.get(i) !== i) i = pai.get(i); return i; };
  for (const { de, para } of pares) pai.set(raiz(de.id), raiz(para.id));
  for (const c of pecas) for (const nome of Object.keys(c.pinos)) { const id = `${c.id}.${nome}`; if (!pares.some((p) => p.de.id === id || p.para.id === id)) avisos.push(`${id} está sem fio.`); }

  const bloqueado = new Map();
  for (const c of pecas) {
    const { x: bx, y: by, largura, altura } = c.caixa;
    for (let px = Math.ceil(bx / U) * U; px <= bx + largura; px += U) for (let py = Math.ceil(by / U) * U; py <= by + altura; py += U) bloqueado.set(chave(px, py), "peça");
  }
  for (const c of pecas)
    for (const [nome, { ponto, fora }] of Object.entries(c.pinos)) {
      // Da caixa até o pino também é desenho da peça.
      if (fora) for (let p = [ponto[0] - fora[0] * U, ponto[1] - fora[1] * U]; Math.abs(p[0] - c.x) + Math.abs(p[1] - c.y) > 0 && !bloqueado.has(chave(...p)) && Math.hypot(p[0] - ponto[0], p[1] - ponto[1]) < 60; p = [p[0] - fora[0] * U, p[1] - fora[1] * U]) bloqueado.set(chave(...p), "peça");
      bloqueado.set(chave(...ponto), raiz(`${c.id}.${nome}`));
    }
  const tudo = pecas.flatMap((c) => [[c.caixa.x, c.caixa.y], [c.caixa.x + c.caixa.largura, c.caixa.y + c.caixa.altura], ...Object.values(c.pinos).map((p) => p.ponto)]);
  const area = { x1: naMalha(Math.min(...tudo.map((p) => p[0]))) - 120, y1: naMalha(Math.min(...tudo.map((p) => p[1]))) - 120, x2: naMalha(Math.max(...tudo.map((p) => p[0]))) + 120, y2: naMalha(Math.max(...tudo.map((p) => p[1]))) + 120 };
  const uso = { trechos: new Map(), nos: new Map(), cantos: new Set() };
  const longe = ({ de, para }) => Math.abs(de.ponto[0] - para.ponto[0]) + Math.abs(de.ponto[1] - para.ponto[1]);
  const graus = new Map();
  for (const par of pares.toSorted((a, b) => longe(a) - longe(b))) {
    const rede = raiz(par.de.id);
    const caminho = tracar(par.de, par.para, rede, bloqueado, uso, area);
    if (!caminho) { problemas.push(`Não achei caminho para o fio de ${par.de.id} a ${par.para.id}. Afaste as peças em volta.`); continue; }
    caminho.forEach((p, i) => {
      const k = chave(...p);
      if (!uso.nos.has(k)) uso.nos.set(k, new Set());
      uso.nos.get(k).add(rede);
      if (!i) return uso.cantos.add(k);
      const [a, b] = [caminho[i - 1], p];
      const deitado = a[1] === b[1];
      const t = deitado ? `h${Math.min(a[0], b[0])},${a[1]}` : `v${a[0]},${Math.min(a[1], b[1])}`;
      if (!uso.trechos.has(t)) {
        uso.trechos.set(t, rede);
        for (const [q, o] of [[a, b], [b, a]]) { const n = `${rede}|${chave(...q)}`; if (!graus.has(n)) graus.set(n, []); graus.get(n).push(o); }
      }
      const d = caminho[i + 1];
      if (!d || (d[0] - b[0] !== b[0] - a[0] || d[1] - b[1] !== b[1] - a[1])) uso.cantos.add(k);
    });
  }
  // Fios inteiros, de emenda a emenda; bolinha só onde três ou mais se encontram.
  const pinosDaRede = new Set(pares.flatMap((p) => [p.de, p.para]).map((p) => `${raiz(p.id)}|${chave(...p.ponto)}`));
  const grau = (n) => graus.get(n).length + (pinosDaRede.has(n) ? 1 : 0);
  const vistos = new Set();
  const linhas = [];
  for (const [n, vizinhos] of graus) {
    if (graus.get(n).length === 2 && !pinosDaRede.has(n)) continue;
    const [rede, p0] = [n.slice(0, n.lastIndexOf("|")), n.slice(n.lastIndexOf("|") + 1).split(",").map(Number)];
    for (const q0 of vizinhos) {
      let [a, b] = [p0, q0];
      const pontos = [a];
      for (;;) {
        const t = [chave(...a), chave(...b)].sort().join("|");
        if (vistos.has(t)) break;
        vistos.add(t);
        pontos.push(b);
        const nb = `${rede}|${chave(...b)}`;
        if (graus.get(nb).length !== 2 || pinosDaRede.has(nb)) break;
        const segue = graus.get(nb).find((v) => v[0] !== a[0] || v[1] !== a[1]);
        [a, b] = [b, segue];
      }
      if (pontos.length > 1) linhas.push(pontos.filter((p, i) => !i || i === pontos.length - 1 || (p[0] - pontos[i - 1][0]) * (pontos[i + 1][1] - p[1]) !== (p[1] - pontos[i - 1][1]) * (pontos[i + 1][0] - p[0])));
    }
  }
  const terminais = new Set(pecas.filter((c) => c.tipo === "terminal").map((c) => chave(c.x, c.y)));
  const emendas = [...graus.keys()].filter((n) => grau(n) > 2 && !terminais.has(n.slice(n.lastIndexOf("|") + 1))).map((n) => n.slice(n.lastIndexOf("|") + 1).split(",").map(Number));

  const inicio = await cabecalho(elementos, { titulo, subtitulo, x, y }, medir);
  const rotulos = pecas.map((c) => ({ nome: c.nome ?? (["terra", "terminal"].includes(c.tipo) ? "" : c.id), valor: c.valor ?? "" }));
  const ins = pecas.flatMap((c) => c.modelo.nomes ?? []);
  const medidas = await medir([...rotulos.flatMap((r) => [{ texto: r.nome || " ", tamanho_fonte: 20 }, { texto: r.valor || " ", tamanho_fonte: 18 }]), ...ins.map((n) => ({ texto: n.texto, tamanho_fonte: 16 })), { texto: "M", tamanho_fonte: 26 }]);
  // O nome procura o lado da peça em que não encosta em fio nenhum.
  const riscos = linhas.flatMap((l) => l.slice(1).map((p, i) => ({ x: Math.min(p[0], l[i][0]) - 1, y: Math.min(p[1], l[i][1]) - 1, largura: Math.abs(p[0] - l[i][0]) + 2, altura: Math.abs(p[1] - l[i][1]) + 2 })));
  const pernas = pecas.flatMap((c) => Object.values(c.pinos).map(({ ponto }) => ({ x: Math.min(ponto[0], c.x) - 1, y: Math.min(ponto[1], c.y) - 1, largura: Math.abs(ponto[0] - c.x) + 2, altura: Math.abs(ponto[1] - c.y) + 2 })));
  const ocupado = [...riscos, ...pernas, ...pecas.map((c) => c.caixa)];
  const desenho = [];
  const grosso = 2.25;
  const linha = (pontos, extra = {}) => ({ tipo: "linha", rugosidade: 0, cor: TINTA, espessura: grosso, ...extra, pontos });
  for (const l of linhas) desenho.push(linha(l, { espessura: 2 }));
  for (const [ex, ey] of emendas) desenho.push({ tipo: "elipse", x: ex - 5, y: ey - 5, largura: 10, altura: 10, cor: TINTA, fundo: TINTA, preenchimento: "solido", rugosidade: 0, espessura: 1 });
  pecas.forEach((c, i) => {
    const grupo = `peca-${c.id}`;
    const cor = c.destaque ? AZUL : TINTA;
    for (const t of c.modelo.tracos) {
      const { pontos, cheio, vazio, grosso: forte } = Array.isArray(t) ? { pontos: t } : t;
      // A perna é fio: o azul fica só no corpo da peça.
      const perna = pontos.length === 2 && Object.values(c.modelo.pinos).some((p) => pontos.some((q) => q[0] === p[0] && q[1] === p[1]));
      desenho.push(linha(pontos.map(c.levar), { grupo, cor: perna ? TINTA : cor, ...(perna && { espessura: 2 }), ...(vazio && { fundo: "#ffffff", preenchimento: "solido" }), ...(forte && { espessura: 3.5 }), ...(cheio && { fundo: cor, preenchimento: "solido" }) }));
    }
    if (c.modelo.letra) { const m = medidas.at(-1); desenho.push({ tipo: "texto", grupo, x: c.x - m.largura / 2, y: c.y - m.altura / 2, texto: c.modelo.letra, tamanho_fonte: 26, cor }); }
    for (const n of c.modelo.nomes ?? []) {
      const m = medidas[rotulos.length * 2 + ins.indexOf(n)];
      const [px, py] = [c.x + n.x, c.y + n.y];
      desenho.push({ tipo: "texto", grupo, x: n.lado === "esquerda" ? px : n.lado === "direita" ? px - m.largura : px - m.largura / 2, y: py - m.altura / 2, texto: n.texto, tamanho_fonte: 16, cor: CINZA });
    }
    const [mn, mv] = [medidas[i * 2], medidas[i * 2 + 1]];
    const { nome, valor } = rotulos[i];
    if (!nome && !valor) return;
    const bloco = { largura: Math.max(nome ? mn.largura : 0, valor ? mv.largura : 0), altura: (nome ? mn.altura : 0) + (valor ? mv.altura : 0) };
    const b = c.caixa;
    const [cx, cy] = [b.x + b.largura / 2, b.y + b.altura / 2];
    const lados = {
      dentro: [cx - bloco.largura / 2, cy - bloco.altura / 2, "centro"],
      cima: [cx - bloco.largura / 2, b.y - bloco.altura - 6, "centro"],
      baixo: [cx - bloco.largura / 2, b.y + b.altura + 6, "centro"],
      direita: [b.x + b.largura + 10, cy - bloco.altura / 2, "esquerda"],
      esquerda: [b.x - bloco.largura - 10, cy - bloco.altura / 2, "direita"],
      cimaDireita: [b.x + b.largura + 8, b.y - bloco.altura + 8, "esquerda"],
      baixoDireita: [b.x + b.largura + 8, b.y + b.altura - 8, "esquerda"],
      cimaEsquerda: [b.x - bloco.largura - 8, b.y - bloco.altura + 8, "direita"],
      baixoEsquerda: [b.x - bloco.largura - 8, b.y + b.altura - 8, "direita"],
    };
    const emPe = c.giro % 180 === 90 && Object.keys(c.pinos).length === 2;
    const ordem = c.modelo.dentro ? ["dentro"] : c.modelo.nomeEmCima ? ["cima", "direita", "esquerda"] : emPe || c.tipo.startsWith("transistor") || c.tipo.startsWith("mosfet") ? ["direita", "esquerda", "cima", "baixo"] : ["cima", "baixo", "direita", "esquerda"];
    const nota = (l, k) => { const caixa = { x: lados[l][0], y: lados[l][1], ...bloco }; return { l, caixa, peso: (l === "dentro" ? 0 : ocupado.filter((o) => o !== b && cruzam(caixa, o, 3)).length * 10) + k }; };
    const melhor = [...ordem, ...(c.modelo.dentro ? [] : ["cimaDireita", "baixoDireita", "cimaEsquerda", "baixoEsquerda"])].map(nota).sort((p, q) => p.peso - q.peso)[0];
    ocupado.push(melhor.caixa);
    const alinha = lados[melhor.l][2];
    const por = (texto, m, py, tamanho_fonte, corDoTexto) => desenho.push({ tipo: "texto", grupo, x: alinha === "centro" ? melhor.caixa.x + (bloco.largura - m.largura) / 2 : alinha === "direita" ? melhor.caixa.x + bloco.largura - m.largura : melhor.caixa.x, y: py, texto, tamanho_fonte, cor: corDoTexto });
    if (nome) por(nome, mn, melhor.caixa.y, 20, cor);
    if (valor) por(valor, mv, melhor.caixa.y + (nome ? mn.altura : 0), 18, CINZA);
  });
  // O desenho todo desce para baixo do título.
  const topo = Math.min(...ocupado.map((o) => o.y));
  const canto = Math.min(...ocupado.map((o) => o.x));
  const base = Math.max(...ocupado.map((o) => o.y + o.altura));
  const mover = [inicio.x - canto, inicio.y - topo];
  const levado = desenho.map((d) => (d.pontos ? { ...d, pontos: d.pontos.map(([a, b]) => [arredondar(a + mover[0]), arredondar(b + mover[1])]) } : { ...d, x: arredondar(d.x + mover[0]), y: arredondar(d.y + mover[1]) }));
  notas.forEach((texto, i) => levado.push({ tipo: "texto", x: inicio.x, y: base + mover[1] + 50 + i * 34, texto, tamanho_fonte: 20, cor: CINZA }));
  return { adicionar: [...inicio.pecas, ...levado], problemas, relatorio: { pecas: pecas.length, emendas: emendas.length, avisos } };
}
