// O quadro de verdade: as peças que o motor do Otto desenhou, riscadas na mesma ordem e com as
// mesmas regras de src/lib/stage.ts e src/lib/swarm.ts, só que em função do tempo.
export const CORES = ["#2b6cff", "#7048e8", "#0b7a6b", "#c2410c", "#c2255c", "#8a5a00"];
export const LETRA = "E0,E1,E2,E3,E4,E5,E6";
const TAU = Math.PI * 2;
export const suave = (t) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2;
const longe = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export async function carregar() {
  const cena = await (await fetch("material/cena.json")).json();
  const imagem = async (url) => {
    const i = new Image();
    i.src = url;
    await i.decode();
    return i;
  };
  const arquivos = { "rosto-caio": await imagem("/public/identidade/rostos/grandes/caio.webp") };
  const claro = { apachekafka: "#e8e8e8", postgresql: "#7f9dff" };
  for (const [id, [d, cor]] of Object.entries(cena.logos))
    arquivos[`icone-${id}`] = await imagem(
      `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 24 24" fill="${claro[id] ?? cor}"><path d="${d}"/></svg>`)}`,
    );
  const ui = {};
  for (const nome of ["vazio", "off", "on"]) ui[nome] = await imagem(`material/ui-${nome}.png`);
  const marca = { icone: await imagem("/public/brand/drawly-icon.svg"), nome: await imagem("/public/brand/drawly-wordmark.png") };

  // O nome de dentro volta para a caixa dele: é uma tarefa só.
  const grupos = new Map(cena.svg.map((g) => [g.k, { ...g, partes: [g] }]));
  const dono = new Map(cena.svg.flatMap((g) => g.tipos.map((t) => [t[1], g.k])));
  for (const g of cena.svg) {
    const casa = dono.get(g.k);
    if (casa && casa !== g.k) {
      grupos.get(casa).partes.push(g);
      grupos.get(casa).tipos = [...grupos.get(casa).tipos, ...g.tipos];
      grupos.delete(g.k);
      dono.set(g.tipos[0][1], casa);
    }
  }
  const palco = document.createElement("div");
  palco.style.cssText = "position:absolute;left:0;top:0;visibility:hidden";
  document.body.append(palco);
  const regua = document.createElement("canvas").getContext("2d");
  const tarefas = [...grupos.values()].map((g) => tarefaDe(g, arquivos, palco, regua));
  palco.remove();
  const ordem = tarefas.map((t) => t.k);
  for (const t of tarefas) t.depois = t.tipos.flatMap((x) => [x[9], x[10]]).filter(Boolean).map((id) => ordem.indexOf(dono.get(id))).filter((i) => i >= 0);
  return { tarefas, ui, marca, medidas: cena };
}

function tarefaDe(g, arquivos, palco, regua) {
  const passos = [];
  for (const parte of g.partes) {
    palco.innerHTML = parte.svg;
    const svg = palco.firstElementChild;
    const volta = svg.getScreenCTM().inverse();
    const lugar = (no) => {
      const m = volta.multiply(no.getScreenCTM());
      return (x, y) => [m.a * x + m.c * y + m.e + parte.x, m.b * x + m.d * y + m.f + parte.y];
    };
    const fura = [...svg.querySelectorAll("mask rect")].filter((r) => r.getAttribute("fill") === "#000").map((r) => ["x", "y", "width", "height"].map((n) => +r.getAttribute(n))).map(([x, y, w, h]) => [x + parte.x, y + parte.y, w, h]);
    const pais = [...svg.querySelectorAll("path, text")].filter((n) => !n.closest("defs, mask"));
    const porPai = new Map();
    for (const n of pais) porPai.set(n.parentNode, [...(porPai.get(n.parentNode) ?? []), n]);
    for (const no of [...porPai.values()].flatMap((l) => l.toReversed())) {
      const aqui = lugar(no);
      if (no.tagName === "text") {
        const tam = parseFloat(no.getAttribute("font-size"));
        regua.font = `${tam}px ${LETRA}`;
        const letras = no.textContent, largo = regua.measureText(letras).width;
        let [x, y] = aqui(+no.getAttribute("x"), +no.getAttribute("y"));
        if (no.getAttribute("text-anchor") === "middle") x -= largo / 2;
        const ate = [...letras].map((_, i) => regua.measureText(letras.slice(0, i + 1)).width);
        passos.push({ tipo: "letra", peso: letras.length * 16, letras, tam, x, y, cor: no.getAttribute("fill"), de: [x, y], ate: [x + largo, y], larguras: [0, ...ate] });
        continue;
      }
      const [risco, fundo] = [no.getAttribute("stroke"), no.getAttribute("fill")];
      if (risco === "none") {
        passos.push({ tipo: "fundo", peso: 90, cor: fundo, pontos: amostra(no, no.getAttribute("d"), aqui, 4) });
        continue;
      }
      if (risco.length === 9 || risco === "transparent") continue;
      const traco = (no.getAttribute("stroke-dasharray") ?? "").split(/[ ,]+/).map(Number).filter((n) => n > 0);
      let ultimo;
      for (const d of no.getAttribute("d").match(/M[^M]*/g) ?? []) {
        const pontos = amostra(no, d, aqui, 1.6);
        if (pontos.length < 2) continue;
        if (ultimo && longe(ultimo.linhas[0][0], pontos[0]) < 9 && longe(ultimo.linhas[0].at(-1), pontos.at(-1)) < 9) {
          ultimo.linhas.push(pontos);
          continue;
        }
        ultimo = { tipo: "risco", peso: Math.max(12, pontos.length * 1.6), cor: risco, grosso: +no.getAttribute("stroke-width"), traco, fura, linhas: [pontos], de: pontos[0], ate: pontos.at(-1) };
        passos.push(ultimo);
      }
    }
  }
  for (const [tipo, , , , arquivo, x, y, w, h] of g.tipos)
    if (tipo === "image") {
      const passo = { tipo: "imagem", peso: 170, img: arquivos[arquivo], x, y, w, h, de: [x + w * 0.8, y + h * 0.8], ate: [x + w * 0.8, y + h * 0.8] };
      const antes = passos.findIndex((p) => p.tipo === "letra");
      passos.splice(antes < 0 ? passos.length : antes, 0, passo);
    }
  // Entre dois riscos a caneta vai pelo ar.
  let total = 0, caneta = null;
  for (const p of passos) {
    p.ar = p.de && caneta ? longe(p.de, caneta) * 0.9 : 0;
    p.comeca = total + p.ar;
    p.sai = caneta ?? p.de;
    total = p.comeca + p.peso;
    caneta = p.ate ?? caneta;
  }
  const inicio = passos.find((p) => p.de).de;
  return { k: g.k, tipos: g.tipos, nome: g.tipos.map((t) => t[2]).filter(Boolean).join(" ") || g.tipos[0][0], passos, total, inicio, fim: caneta, tempo: Math.min(1500, passos.reduce((s, p) => s + (p.tipo === "letra" ? Math.min(900, 120 + p.letras.length * 24) : Math.min(620, 110 + p.peso * 0.7)), 0)) };
}

function amostra(no, d, aqui, passo) {
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", d);
  const n = Math.max(1, Math.ceil(p.getTotalLength() / passo)), pontos = [];
  for (let i = 0; i <= n; i++) {
    const q = p.getPointAtLength((p.getTotalLength() * i) / n);
    pontos.push(aqui(q.x, q.y));
  }
  return pontos;
}

/** Quem faz o quê e quando. Cada mão livre pega a peça pronta mais perto, como no produto. */
export function escalar(tarefas, { maos, dura, inicio, quais }) {
  const lista = quais ?? tarefas.map((_, i) => i);
  const fazer = (pressa) => {
    const falta = new Set(lista), fim = new Map();
    const mao = Array.from({ length: maos }, (_, i) => ({ em: 0, p: inicio(i), trechos: [], primeira: true }));
    const quando = [];
    while (falta.size) {
      const m = mao.reduce((a, b) => (b.em < a.em - 1e-6 ? b : a));
      const prontas = [...falta].filter((i) => tarefas[i].depois.every((d) => !lista.includes(d) || fim.get(d) <= m.em));
      if (!prontas.length) {
        m.em = Math.min(...[...fim.values()].filter((t) => t > m.em));
        continue;
      }
      const i = maos === 1 ? prontas[0] : m.primeira ? prontas[Math.floor((mao.indexOf(m) * prontas.length) / maos)] : prontas.reduce((a, b) => (longe(tarefas[b].inicio, m.p) < longe(tarefas[a].inicio, m.p) ? b : a));
      m.primeira = false;
      const t = tarefas[i];
      const anda = Math.min(0.62, 0.13 + longe(m.p, t.inicio) * 0.00045) * Math.sqrt(pressa), trabalha = (t.tempo / 1000) * pressa;
      m.trechos.push({ t0: m.em, t1: m.em + anda, de: m.p, ate: t.inicio }, { t0: m.em + anda, t1: m.em + anda + trabalha, tarefa: t });
      quando[i] = [m.em + anda, m.em + anda + trabalha];
      m.em += anda + trabalha;
      m.p = t.fim;
      fim.set(i, m.em);
      falta.delete(i);
    }
    return { mao, quando, total: Math.max(...fim.values()) };
  };
  let plano;
  let [a, b] = [0.2, 12];
  for (let k = 0; k < 30; k++) {
    const meio = (a + b) / 2;
    plano = fazer(meio);
    if (plano.total < dura) a = meio;
    else b = meio;
  }
  return { ...plano, tarefas };
}

/** Onde está a mão, e se ela está riscando. */
export function ondeEsta(plano, i, t) {
  const { trechos } = plano.mao[i];
  let ultimo = trechos[0].de;
  for (const s of trechos) {
    if (t < s.t0) break;
    const parte = (t - s.t0) / (s.t1 - s.t0);
    if (s.tarefa) {
      if (parte >= 1) ultimo = s.tarefa.fim;
      else return canetaEm(s.tarefa, parte);
    } else {
      const u = suave(parte), [dx, dy] = [s.ate[0] - s.de[0], s.ate[1] - s.de[1]];
      const arco = Math.sin(u * Math.PI) * (dx > 0 ? -1 : 1) * 0.1;
      ultimo = [s.de[0] + dx * u - dy * arco, s.de[1] + dy * u + dx * arco];
      if (parte < 1) return { p: ultimo, risca: 0, parado: false };
    }
  }
  return { p: ultimo, risca: 0, parado: true };
}
function canetaEm(tarefa, parte) {
  const r = suave(parte) * tarefa.total;
  let p = tarefa.inicio;
  for (const passo of tarefa.passos) {
    if (!passo.de) continue;
    if (r < passo.comeca) {
      const u = suave(1 - (passo.comeca - r) / (passo.ar || 1));
      return { p: [passo.sai[0] + (passo.de[0] - passo.sai[0]) * u, passo.sai[1] + (passo.de[1] - passo.sai[1]) * u], risca: 0.25 };
    }
    const q = Math.min(1, (r - passo.comeca) / passo.peso);
    if (q < 1) {
      if (passo.tipo === "risco") return { p: passo.linhas[0][Math.round(q * (passo.linhas[0].length - 1))], risca: 1 };
      if (passo.tipo === "letra") return { p: [passo.x + passo.larguras[Math.ceil(q * passo.letras.length)], passo.y - passo.tam * 0.1], risca: 1 };
      return { p: passo.de, risca: 1 };
    }
    p = passo.ate;
  }
  return { p, risca: 0.25 };
}

const pinta = {
  fundo(c, p, q) {
    c.globalAlpha = q;
    c.fillStyle = p.cor;
    c.beginPath();
    p.pontos.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.fill();
    c.globalAlpha = 1;
  },
  risco(c, p, q) {
    c.strokeStyle = p.cor;
    c.lineWidth = p.grosso;
    c.setLineDash(p.traco);
    for (const linha of p.linhas) {
      const ate = Math.max(1, Math.round(q * (linha.length - 1)));
      let solto = true;
      c.beginPath();
      for (let i = 0; i <= ate; i++) {
        const [x, y] = linha[i];
        if (p.fura.some(([a, b, w, h]) => x > a && x < a + w && y > b && y < b + h)) solto = true;
        else if (solto) c.moveTo(x, y), (solto = false);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.setLineDash([]);
  },
  letra(c, p, q) {
    c.fillStyle = p.cor;
    c.font = `${p.tam}px ${LETRA}`;
    c.fillText(p.letras.slice(0, Math.ceil(p.letras.length * q)), p.x, p.y);
  },
  imagem(c, p, q) {
    const s = q < 1 ? 0.6 + 0.4 * q + Math.sin(q * Math.PI) * 0.14 : 1;
    c.globalAlpha = Math.min(1, q * 2);
    c.drawImage(p.img, p.x + (p.w * (1 - s)) / 2, p.y + (p.h * (1 - s)) / 2, p.w * s, p.h * s);
    c.globalAlpha = 1;
  },
};
export function desenhar(c, plano, t) {
  c.lineCap = c.lineJoin = "round";
  c.textAlign = "left";
  plano.quando.forEach(([t0, t1], i) => {
    if (t <= t0) return;
    const tarefa = plano.tarefas[i], r = t >= t1 ? Infinity : suave((t - t0) / (t1 - t0)) * tarefa.total;
    const visiveis = tarefa.passos.filter((p) => r > p.comeca);
    // O fundo é pintado depois, mas fica por baixo do risco.
    for (const p of [...visiveis.filter((p) => p.tipo === "fundo"), ...visiveis.filter((p) => p.tipo !== "fundo")]) pinta[p.tipo](c, p, Math.min(1, (r - p.comeca) / p.peso));
  });
}

/** O mesmo cursor do produto: 20 por 20, borda branca e o nome embaixo. Medidas em 1 unidade = 1 px. */
export const CURSOR = { w: 96, h: 48, px: 4, py: 4 };
export function cursor(indice, escala = 20) {
  const k = document.createElement("canvas");
  k.width = CURSOR.w * escala;
  k.height = CURSOR.h * escala;
  const c = k.getContext("2d");
  c.scale(escala, escala);
  c.translate(CURSOR.px, CURSOR.py);
  const nome = indice ? `Otto ${indice + 1}` : "Otto";
  c.font = "600 12px Inter";
  const w = c.measureText(nome).width + 18;
  c.fillStyle = CORES[indice];
  c.beginPath();
  c.roundRect(11, 14, w, 23, [3, 9, 9, 9]);
  c.fill();
  c.fillStyle = "#fff";
  c.textBaseline = "middle";
  c.fillText(nome, 20, 26);
  c.scale(20 / 24, 20 / 24);
  c.translate(-3.6, -3.6);
  const seta = new Path2D("M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z");
  c.fillStyle = CORES[indice];
  c.fill(seta);
  c.strokeStyle = "#fff";
  c.lineWidth = 1.6;
  c.lineJoin = "round";
  c.stroke(seta);
  return k;
}
export const mancha = () => {
  const k = document.createElement("canvas");
  k.width = k.height = 256;
  const c = k.getContext("2d"), g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let i = 0; i <= 16; i++) g.addColorStop(i / 16, `rgba(255,255,255,${Math.exp(-((i / 16) ** 2) * 5) * (1 - i / 16)})`);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  return k;
};
export { TAU, longe };
