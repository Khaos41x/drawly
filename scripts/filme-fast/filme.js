import { Lente } from "./lente.js";
import { compor } from "./trilha.js";
import { carregar, cursor, CORES, CURSOR, desenhar, escalar, longe, mancha, ondeEsta, suave } from "./mundo.js";

export const DURA = 33, BATIDA = 0.5;
const parametros = new URLSearchParams(location.search);
const [L, A] = [+(parametros.get("w") ?? 1280), +(parametros.get("h") ?? 720)];
const AMOSTRAS = +(parametros.get("n") ?? 24);
const grau = Math.PI / 180, mistura = (a, b, t) => a + (b - a) * t, entre = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
// Sai rápido e pousa devagar; e o contrário, para ir embora.
const pousa = (t) => 1 - (1 - t) ** 4, parte = (t) => t ** 3, calmo = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const mola = (t) => (t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(t * 11));

const fontes = ["a88b72a24fb54c9f94e3b5fdaa7481c9", "be310b9bcd4f1a43f571c46df7809174", "b9dcf9d2e50a1eaf42fc664b50a3fd0d", "41b173a47b57366892116a575a43e2b6", "3f2c5db56cc93c5a6873b1361d730c16", "349fac6ca4700ffec595a7150a0d1e1d", "623ccf21b21ef6b3a0d87738f77eb071"];
for (const [i, f] of fontes.entries()) document.fonts.add(await new FontFace(`E${i}`, `url(/public/excalidraw-assets/fonts/Excalifont/Excalifont-Regular-${f}.woff2)`).load());
await Promise.all([500, 600].map((p) => document.fonts.load(`${p} 20px Inter`, "Ottoção")));

const { tarefas, ui, marca, medidas } = await carregar();
const qual = (nome) => tarefas.findIndex((t) => t.nome.startsWith(nome));
const sozinho = escalar(tarefas, { maos: 1, dura: 3.7, quais: [qual("API do X")], inicio: () => [330, 330] });
const RITMO = 9.2;
const enxame = escalar(tarefas, { maos: 6, dura: RITMO, inicio: (i) => [650 + 120 * Math.cos(i * 1.047), 430 + 120 * Math.sin(i * 1.047)] });
window.planos = { sozinho, enxame, tarefas };

const tela = document.createElement("canvas");
[tela.width, tela.height] = [L, A];
document.body.append(tela);
const lente = new Lente(tela, AMOSTRAS);
const papel = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const escala = L / 3840;
const [largo, perto] = [papel(4096, 3328), papel(4096, 2560)].map((k) => ({ k, c: k.getContext("2d", { alpha: false }), t: lente.textura() }));
const cursores = CORES.map((_, i) => lente.textura(cursor(i)));
const luzinha = lente.textura(mancha());
const painel = papel(371 * 9, 88 * 9), cPainel = painel.getContext("2d"), tPainel = lente.textura();
const letreiro = papel(L, A), cl = letreiro.getContext("2d");
const nomeDaMarca = (() => {
  // O nome oficial é um PNG pequeno: aumentado e com a borda refeita.
  const k = papel(marca.nome.width * 6, marca.nome.height * 6), c = k.getContext("2d");
  c.imageSmoothingQuality = "high";
  c.drawImage(marca.nome, 0, 0, k.width, k.height);
  const d = c.getImageData(0, 0, k.width, k.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const tinta = (1 - d.data[i] / 255) * (d.data[i + 3] / 255), a = Math.min(1, Math.max(0, (tinta - 0.36) / 0.28));
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 245;
    d.data[i + 3] = 255 * a * a * (3 - 2 * a);
  }
  c.putImageData(d, 0, 0);
  return k;
})();

const TUDO = [-420, -300, 2100, 1706];
const PRETO = "#121212";
function fotoDoQuadro(alvo, [x, y, w, h], plano, t) {
  const { c, k } = alvo;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = PRETO;
  c.fillRect(0, 0, k.width, k.height);
  c.setTransform(k.width / w, 0, 0, k.height / h, (-x * k.width) / w, (-y * k.height) / h);
  desenhar(c, plano, t);
  lente.subir(alvo.t, k);
}
const chapa = ([x, y, w, h], z = 0) => ({ o: [x, -y, z], ex: [w, 0, 0], ey: [0, -h, 0] });
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** tomba = quanto a mesa deita; gira = de que lado se olha; abre = tamanho da lente. */
function camera({ x, y, z = 0, longe: d, tomba = 0, gira = 0, rola = 0, campo = 26, abre = 0, foco = 0, luz = 500, sombra = 0.25, lx = x, ly = y }) {
  const [tt, g] = [tomba * grau, gira * grau];
  const cima = [-Math.sin(g), Math.cos(g), 0], alvo = [x, -y, z];
  const olho = alvo.map((v, i) => v - cima[i] * Math.sin(tt) * d + (i === 2 ? Math.cos(tt) * d : 0));
  const frente = alvo.map((v, i) => (v - olho[i]) / d), lado = [Math.cos(g), Math.sin(g), 0];
  const topo = tomba < 0.01 ? cima : [lado[1] * frente[2] - lado[2] * frente[1], lado[2] * frente[0] - lado[0] * frente[2], lado[0] * frente[1] - lado[1] * frente[0]];
  const r = rola * grau;
  return { olho, alvo, cima: topo.map((v, i) => v * Math.cos(r) + lado[i] * Math.sin(r)), campo: campo * grau, abre, foco: d + foco, luz: [lx, -ly, luz, sombra] };
}
function pecasDoCursor(i, [x, y], { tam = 1, alto = 4, risca = 0, some = 1, brilho = 1, sombra = 0.45 }) {
  const s = tam * (1 - 0.12 * risca), pecas = [];
  const halo = 210 * tam * (0.8 + 0.2 * risca), cor = rgb(CORES[i]);
  const f = some * brilho * (0.05 + 0.1 * risca);
  pecas.push({ ...chapa([x - halo, y - halo, halo * 2, halo * 2], 0.1), t: luzinha, cor: [...cor.map((v) => v * f), 0], soma: true });
  // A sombra escapa para baixo quando a mão sobe.
  const c = [x - CURSOR.px * s, y - CURSOR.py * s, CURSOR.w * s, CURSOR.h * s];
  pecas.push({ ...chapa([c[0] + alto * 0.5, c[1] + alto * 0.9, c[2], c[3]], 0.2), t: cursores[i], cor: [0, 0, 0, sombra * some] });
  pecas.push({ ...chapa(c, alto), t: cursores[i], cor: [some, some, some, some] });
  return pecas;
}
const altura = (plano, i, t) => {
  let s = 0;
  for (let k = -4; k <= 4; k++) s += ondeEsta(plano, i, t + k * 0.03).risca > 0.5 ? 0 : 1;
  return 2 + (s / 9) * 15;
};
const segue = (plano, i, t, folga = 0.5) => {
  let [x, y, n] = [0, 0, 0];
  for (let k = -12; k <= 12; k++) {
    const q = Math.exp(-((k / 6) ** 2)), { p } = ondeEsta(plano, i, t + (k / 12) * folga);
    (x += p[0] * q), (y += p[1] * q), (n += q);
  }
  return [x / n, y / n];
};
/** Uma tomada sobre o quadro: o desenho no instante t, as mãos e a câmera. */
function noQuadro({ plano, tempo, cam, regiao, tam = 1, t0, maos }) {
  return {
    prepara: (t) => {
      fotoDoQuadro(largo, TUDO, plano, tempo(t));
      if (regiao) fotoDoQuadro(perto, typeof regiao === "function" ? regiao(t) : regiao, plano, tempo(t));
    },
    monta: (t) => {
      const q = tempo(t), pecas = [
        { ...chapa([-30000, -30000, 60000, 60000], -0.05), cor: [...rgb(PRETO), 1], luz: 1 },
        { ...chapa(TUDO), t: largo.t, luz: 1 },
      ];
      if (regiao) pecas.push({ ...chapa(typeof regiao === "function" ? regiao(t) : regiao, 0.02), t: perto.t, luz: 1 });
      for (const i of maos ?? plano.mao.keys()) {
        const { p: ponta, risca } = ondeEsta(plano, i, q), p = [...ponta];
        const extra = t0?.(i, t, p) ?? {};
        pecas.push(...pecasDoCursor(i, p, { tam: typeof tam === "function" ? tam(t) : tam, alto: altura(plano, i, q), risca, ...extra }));
      }
      return { camera: camera(cam(t, q)), pecas };
    },
  };
}
const caixa = ([x, y], w, h = w * 0.625) => [x - w / 2, y - h / 2, w, h];

// ---------------------------------------------------------------- o campo do Otto
const FAST = [79 + 22, 45 + 27], ENVIA = [345, 62];
const frase = "Desenha o X em alto tráfego";
function pintaPainel(t) {
  const c = cPainel, k = 9, digita = entre(t, 8.35, 9.45), letras = Math.round(digita * frase.length);
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, 371, 88);
  const ligado = entre(t, 10.0, 10.16);
  c.globalAlpha = 1;
  c.drawImage(letras ? ui.off : ui.vazio, 0, 0, 371, 88);
  if (ligado) {
    c.globalAlpha = ligado;
    c.drawImage(ui.on, 0, 0, 371, 88);
    c.globalAlpha = 1;
  }
  // A frase entra letra por letra.
  c.font = "400 15px Inter";
  const ate = 15 + c.measureText(frase.slice(0, letras)).width;
  if (letras < frase.length && letras) {
    c.fillStyle = "#1c1c1e";
    c.fillRect(ate + 0.3, 12, 352 - ate, 27);
  }
  if (t < 11.5 && ((t * 1.9) % 1 < 0.6 || (digita > 0 && digita < 1))) {
    c.fillStyle = "#5e96ff";
    c.fillRect(ate + 1.2, 16, 1.4, 18);
  }
  // A foto traz o fundo da página nos cantos; aqui só fica o campo.
  c.globalCompositeOperation = "destination-in";
  c.beginPath();
  c.roundRect(0.4, 0.4, 370.2, 87.2, 20);
  c.fill();
  c.globalCompositeOperation = "source-over";
  lente.subir(tPainel, painel);
}
const maoNoCampo = (t) => {
  const pontos = [[8, 250, 150], [9.3, 250, 150], [9.92, ...FAST], [10.75, ...FAST], [11.42, ...ENVIA], [13, ...ENVIA]];
  for (let i = 1; i < pontos.length; i++) {
    const [a, b] = [pontos[i - 1], pontos[i]];
    if (t <= b[0]) {
      const u = calmo(entre(t, a[0], b[0])), [dx, dy] = [b[1] - a[1], b[2] - a[2]], arco = Math.sin(u * Math.PI) * 0.13;
      return [a[1] + dx * u - dy * arco, a[2] + dy * u + dx * arco];
    }
  }
  return ENVIA;
};
const aperta = (t, em) => Math.max(0, 1 - Math.abs(t - em) / 0.09);
const campo = {
  prepara: pintaPainel,
  monta: (t) => {
    const u = calmo(entre(t, 8, 12)), chega = pousa(entre(t, 8, 9.1)), mao = maoNoCampo(t);
    const aceso = entre(t, 10, 10.1) * (0.35 + 0.65 * Math.exp(-Math.max(0, t - 10) * 2.6));
    const clique = Math.max(aperta(t, 10), aperta(t, 11.5)), azul = rgb("#2b6cff");
    const zoom = calmo(entre(t, 9.35, 10.3)) * (1 - calmo(entre(t, 10.55, 11.5)));
    const cam = camera({
      x: mistura(mistura(188, 190, u), 118, zoom * 0.95), y: mistura(46, 58, zoom), longe: mistura(mistura(700, 640, u), 300, zoom) + (1 - chega) * 200,
      tomba: mistura(50, 32, u), gira: mistura(-24, 13, u), abre: 11, luz: 420, sombra: 0.1, lx: 180, ly: 40, z: 14,
    });
    const s = 1 - clique * 0.006, pecas = [{ ...chapa([-30000, -30000, 60000, 60000], -0.05), cor: [0.05, 0.05, 0.055, 1], luz: 1 }];
    pecas.push({ ...chapa([-130, -90, 631, 290], 0.5), t: luzinha, cor: [0, 0, 0, 0.9 * chega] });
    pecas.push({ ...chapa([FAST[0] - 330, FAST[1] - 330, 660, 660], 0.6), t: luzinha, cor: [...azul.map((v) => v * 0.55 * aceso), 0], soma: true });
    pecas.push({ ...chapa([185.5 - 185.5 * s, 44 - 44 * s, 371 * s, 88 * s], 14), t: tPainel, cor: [chega, chega, chega, chega] });
    pecas.push({ ...chapa([FAST[0] - 90, FAST[1] - 90, 180, 180], 14.1), t: luzinha, cor: [...azul.map((v) => v * 0.5 * aceso), 0], soma: true });
    const q = { tam: 0.95, alto: 26 - clique * 9, risca: clique, some: entre(t, 9.1, 9.35), brilho: 0 };
    pecas.push(...pecasDoCursor(0, mao, q).slice(2));
    return { camera: cam, pecas };
  },
};

// ---------------------------------------------------------------- um vira seis
const seis = {
  monta: (t) => {
    const abre = t - 12, some = entre(t, 12, 12.02);
    const vai = parte(entre(t, 13.35, 14.02));
    const pecas = [{ ...chapa([-30000, -30000, 60000, 60000], -60), cor: [0.045, 0.045, 0.05, 1], luz: 1 }];
    const roda = -0.5 + calmo(entre(t, 12, 14)) * 1.15;
    const flash = Math.exp(-Math.max(0, abre - 0.02) * 4);
    pecas.push({ ...chapa([-700, -700, 1400, 1400], -59), t: luzinha, cor: [0.05 * flash, 0.12 * flash, 0.32 * flash, 0], soma: true });
    for (let i = 5; i >= 0; i--) {
      const m = mola(abre - i * 0.035), ang = roda + (i / 6) * Math.PI * 2 - Math.PI / 2;
      const r = 168 * m * (1 + vai * 3.4);
      pecas.push(...pecasDoCursor(i, [Math.cos(ang) * r * 1.35 - 22, Math.sin(ang) * r * 0.82 - 12], { tam: 1.9, alto: 30 + Math.sin(ang + 1) * 46 * m + vai * 420, some, brilho: 1.6, risca: 0.15, sombra: 0 }));
    }
    return { camera: camera({ x: 0, y: 0, longe: mistura(980, 860, calmo(entre(t, 12, 14))), tomba: 22, gira: mistura(-8, 8, entre(t, 12, 14)), abre: 15, foco: -46, luz: 480, sombra: 0.12 }), pecas };
  },
};

// ---------------------------------------------------------------- as tomadas
const T0 = 13.4; // as seis mãos começam aqui, em tempo real
const real = (t) => t - T0;
const tomadas = [
  [0, 2, null],
  [2, 6, noQuadro({
    plano: sozinho, tempo: (t) => t - 2.15, regiao: [330, 300, 480, 300], tam: 0.7,
    cam: (t, q) => {
      const [x, y] = segue(sozinho, 0, q, 1), u = calmo(entre(t, 1.6, 6.4));
      return { x: mistura(x, 573, 0.45), y: mistura(y, 449, 0.45) - 14, longe: mistura(300, 640, u), tomba: mistura(64, 42, u), gira: mistura(-38, -8, u), abre: mistura(13, 9, u), luz: mistura(200, 330, u), sombra: 0.1 };
    },
  })],
  [6, 8, null],
  [8, 12, campo],
  [12, 14, seis],
  // O título nasce rente à mesa; depois três mãos juntas; depois a fila; depois o banco.
  [14, 15.5, noQuadro({
    plano: enxame, tempo: real, regiao: [-60, -60, 860, 538], tam: 0.85,
    cam: (t, q) => { const [x] = segue(enxame, 0, q, 1), u = entre(t, 14, 15.5); return { x: mistura(x, 430, 0.3 + 0.5 * calmo(u)), y: 66, longe: mistura(350, 660, calmo(u)), tomba: mistura(66, 58, u), gira: mistura(30, 16, u), abre: 12, luz: 260, sombra: 0.12 }; },
  })],
  [15.5, 17, noQuadro({
    plano: enxame, tempo: real, regiao: [300, 250, 1100, 688], tam: 1,
    cam: (t) => { const u = entre(t, 15.5, 17); return { x: mistura(830, 800, u), y: mistura(545, 530, u), longe: mistura(820, 940, u), tomba: mistura(60, 54, u), gira: mistura(-32, -20, u), abre: 19, luz: 470, sombra: 0.14 }; },
  })],
  [17, 18.5, noQuadro({
    plano: enxame, tempo: real, regiao: [350, 430, 800, 500], tam: 0.85,
    cam: (t) => { const u = entre(t, 17, 18.5); return { x: mistura(620, 660, u), y: mistura(690, 715, u), longe: mistura(520, 640, u), tomba: mistura(63, 57, u), gira: mistura(36, 22, u), abre: 15, luz: 330, sombra: 0.12 }; },
  })],
  [18.5, 20, noQuadro({
    plano: enxame, tempo: real, regiao: [350, 60, 960, 600], tam: 0.95,
    cam: (t) => { const u = entre(t, 18.5, 20); return { x: mistura(820, 780, u), y: mistura(375, 365, u), longe: mistura(740, 860, u), tomba: mistura(61, 54, u), gira: mistura(-38, -26, u), abre: 16, luz: 430, sombra: 0.12 }; },
  })],
  [20, 26, noQuadro({
    plano: enxame, tempo: real, tam: (t) => mistura(1.3, 2.1, calmo(entre(t, 20, 23.4))),
    t0: (i, t, p) => {
      // No fim as outras voltam para dentro do Otto.
      const v = calmo(entre(t, 23.3 + i * 0.05, 24.05 + i * 0.05)), casa = ondeEsta(enxame, 0, real(t)).p;
      if (i) (p[0] = mistura(p[0], casa[0], v)), (p[1] = mistura(p[1], casa[1], v));
      return { some: 1 - (i ? entre(t, 23.95 + i * 0.05, 24.05 + i * 0.05) : entre(t, 24.5, 24.8)) };
    },
    cam: (t) => { const u = calmo(entre(t, 19.3, 23.6)), v = entre(t, 20, 26); return { x: mistura(700, 628, u), y: mistura(540, 452, u), longe: mistura(1000, 2340, u) - v * 50, tomba: mistura(56, 0, u), gira: mistura(-30, 0, u), abre: mistura(22, 0, u), luz: mistura(800, 2600, u), sombra: mistura(0.2, 0.9, u) }; },
  })],
  [26, 28, null],
  [28, 33, null],
];

// ---------------------------------------------------------------- letreiros
function palavras(texto, { x = 0.5, y = 0.5, tam = 0.068, entra, sai, lado = "center", passo = 0.07, peso = 500, cor = "#f5f5f7" }, t) {
  if (t < entra || t > sai) return;
  const corpo = tam * A, c = cl, linhas = texto.split("\n");
  c.font = `${peso} ${corpo}px Inter`;
  c.letterSpacing = `${-0.035 * corpo}px`;
  c.textBaseline = "middle";
  c.textAlign = "left";
  let n = 0;
  linhas.forEach((linha, l) => {
    const todas = linha.split(" "), vao = c.measureText(" ").width, larguras = todas.map((p) => c.measureText(p).width);
    const total = larguras.reduce((a, b) => a + b, 0) + vao * (todas.length - 1);
    let px = x * L - (lado === "center" ? total / 2 : 0);
    const py = y * A + (l - (linhas.length - 1) / 2) * corpo * 1.14;
    todas.forEach((p, i) => {
      const e = pousa(entre(t, entra + n * passo, entra + n * passo + 0.62)), s = parte(entre(t, sai - 0.34, sai));
      const borra = ((1 - e) * 0.2 + s * 0.16) * corpo;
      c.save();
      c.globalAlpha = e * (1 - s);
      if (borra > 0.2) c.filter = `blur(${borra}px)`;
      c.fillStyle = cor;
      c.fillText(p, px, py + (1 - e) * corpo * 0.34 - s * corpo * 0.2);
      c.restore();
      px += larguras[i] + vao;
      n++;
    });
  });
  c.letterSpacing = "0px";
}
const assina = tarefas[qual("line")]?.passos[0];
function fechamento(t) {
  if (t < 28) return;
  const c = cl, e = pousa(entre(t, 28, 28.9)), fim = 1 - suave(entre(t, 32.35, 32.95)), alto = 0.155 * A;
  const k = alto / 88, wn = nomeDaMarca.width / 6, icone = alto * 0.92, largura = icone + 0.1 * alto + 330 * k;
  const x = (L - largura) / 2, y = A * 0.452;
  c.save();
  c.globalAlpha = e * fim;
  if (e < 0.99) c.filter = `blur(${(1 - e) * alto * 0.2}px)`;
  const s = 1.06 - 0.06 * e;
  c.translate(L / 2, y);
  c.scale(s, s);
  c.translate(-L / 2, -y);
  c.drawImage(marca.icone, x, y - icone / 2, icone, icone);
  c.strokeStyle = "rgba(255,255,255,.16)";
  c.lineWidth = icone * 0.008;
  c.beginPath();
  c.roundRect(x, y - icone / 2, icone, icone, icone * 0.22);
  c.stroke();
  c.drawImage(nomeDaMarca, 50 * 6, 20 * 6, 332 * 6, 110 * 6, x + icone + 0.16 * alto, y - 47 * k * 0.86, 332 * k * 0.86, 110 * k * 0.86);
  c.restore();
  // O traço azul da marca, feito pela mão do Otto.
  const linha = assina.linhas[0], a = linha[0], z = linha.at(-1), q = suave(entre(t, 28.95, 29.95));
  const esc = (330 * k * 0.86) / (z[0] - a[0]), ox = x + icone + 0.16 * alto, oy = y + alto * 0.77;
  const onde = ([px, py]) => [ox + (px - a[0]) * esc, oy + (py - a[1]) * esc];
  if (q > 0) {
    c.save();
    c.globalAlpha = fim;
    c.strokeStyle = "#5e96ff";
    c.lineWidth = 6.4 * esc;
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    linha.slice(0, Math.max(2, Math.round(q * linha.length))).forEach((p, i) => c[i ? "lineTo" : "moveTo"](...onde(p)));
    c.stroke();
    c.restore();
  }
  const entra = calmo(entre(t, 28.35, 28.95)), vai = calmo(entre(t, 30, 30.7)), ponta = onde(linha[Math.round(q * (linha.length - 1))]);
  const p = [mistura(L * 0.86, ponta[0], entra) + vai * L * 0.05, mistura(A * 0.95, ponta[1], entra) + vai * A * 0.075];
  const g = (A / 720) * 2.1 * (1 - 0.1 * (q > 0 && q < 1 ? 1 : 0));
  c.save();
  c.globalAlpha = entre(t, 28.35, 28.6) * fim;
  c.drawImage(maoGrande, p[0] - CURSOR.px * g, p[1] - CURSOR.py * g, CURSOR.w * g, CURSOR.h * g);
  c.restore();
}
const maoGrande = cursor(0);

function escreve(t) {
  cl.clearRect(0, 0, L, A);
  palavras("Você tem uma ideia.", { entra: 0.3, sai: 2.0 }, t);
  palavras("O Otto\ndesenha.", { x: 0.07, y: 0.2, tam: 0.05, lado: "left", entra: 2.5, sai: 5.9 }, t);
  palavras("E se ele fosse seis?", { entra: 6.1, sai: 7.95 }, t);
  palavras("Seis mãos.", { entra: 26.0, sai: 27.0 }, t);
  palavras("Um só desenho.", { entra: 27.0, sai: 28.1 }, t);
  palavras("Modo Fast", { y: 0.715, tam: 0.042, entra: 29.95, sai: 32.95, cor: "#a1a1a6" }, t);
  fechamento(t);
}

const OBTURADOR = 0.5 / 60;
export async function quadro(t, folga = 0) {
  const [de, ate, tomada] = tomadas.find(([a, b]) => t >= a && t < b) ?? tomadas.at(-1);
  escreve(t);
  let claro = tomada ? 1 : 0;
  if (de === 2) claro = suave(entre(t, 2, 2.7)) * (1 - suave(entre(t, 5.6, 6)));
  if (de === 8) claro = suave(entre(t, 8, 8.5)) * (1 - suave(entre(t, 11.75, 12)) * 0.9);
  if (de === 20) claro = 1 - suave(entre(t, 25.55, 26));
  tomada?.prepara?.(t);
  await lente.fotografar((f) => tomada?.monta(Math.min(ate - 1e-4, t + f * OBTURADOR)), { claro, letra: letreiro, semente: Math.round(t * 60), folga });
}
/** Filma de um quadro até outro e manda os pedaços codificados para o gravador. */
async function filmar(de, ate, fps, saidas, folga = 0) {
  const prontos = [];
  for (const { w, h, qualidade, codec } of saidas) {
    const dados = [], partes = [];
    let descricao = null, tudo = 0;
    const cod = new VideoEncoder({
      output: (p, m) => {
        const b = new Uint8Array(p.byteLength);
        p.copyTo(b);
        dados.push(b);
        partes.push([p.byteLength, p.type === "key" ? 1 : 0, Math.round((p.timestamp * fps) / 1e6)]);
        tudo += b.length;
        if (m.decoderConfig?.description) descricao = [...new Uint8Array(m.decoderConfig.description)];
      },
      error: (e) => console.error(e.message),
    });
    cod.configure({ codec, width: w, height: h, framerate: fps, bitrateMode: "quantizer", latencyMode: "quality", avc: { format: "avc" }, hardwareAcceleration: "prefer-hardware" });
    const menor = w === L ? null : papel(w, h);
    prontos.push({ cod, qualidade, dados, partes, menor, c: menor?.getContext("2d"), fecha: () => ({ partes, descricao, tudo }) });
  }
  for (let f = de; f < ate; f++) {
    await quadro(f / fps, folga);
    for (const s of prontos) {
      if (s.menor) (s.c.imageSmoothingQuality = "high"), s.c.drawImage(tela, 0, 0, s.menor.width, s.menor.height);
      const v = new VideoFrame(s.menor ?? tela, { timestamp: Math.round((f * 1e6) / fps), duration: Math.round(1e6 / fps) });
      s.cod.encode(v, { keyFrame: f === de || f % (fps * 2) === 0, avc: { quantizer: s.qualidade } });
      v.close();
      while (s.cod.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 2));
    }
  }
  const volta = [];
  for (const [i, s] of prontos.entries()) {
    await s.cod.flush();
    await fetch(`/pedaco/${de}/${i}`, { method: "POST", body: new Blob(s.dados) });
    volta.push(s.fecha());
  }
  return volta;
}
async function sonorizar() {
  const som = await compor({ sozinho, enxame }, DURA), dados = [], tamanhos = [];
  let descricao;
  const cod = new AudioEncoder({
    output: (p, m) => {
      const b = new Uint8Array(p.byteLength);
      p.copyTo(b);
      dados.push(b);
      tamanhos.push(b.length);
      if (m.decoderConfig?.description) descricao = [...new Uint8Array(m.decoderConfig.description)];
    },
    error: (e) => console.error(e.message),
  });
  cod.configure({ codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
  for (let i = 0; i < som.length; i += 1024) {
    const n = Math.min(1024, som.length - i), d = new Float32Array(n * 2);
    for (const c of [0, 1]) d.set(som.getChannelData(c).subarray(i, i + n), c * n);
    const a = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i * 1e6) / 48000), data: d });
    cod.encode(a);
    a.close();
  }
  await cod.flush();
  await fetch("/pedaco/som/0", { method: "POST", body: new Blob(dados) });
  // Volume a cada meio segundo, para conferir a mixagem sem ouvido.
  const nivel = [], [e, d] = [som.getChannelData(0), som.getChannelData(1)];
  for (let i = 0; i < som.length; i += 24000) {
    let s = 0, p = 0;
    for (let k = i; k < Math.min(som.length, i + 24000); k++) (s += e[k] ** 2 + d[k] ** 2), (p = Math.max(p, Math.abs(e[k]), Math.abs(d[k])));
    nivel.push([Math.round(10 * Math.log10(s / 48000 + 1e-9)), Math.round(20 * Math.log10(p + 1e-9))]);
  }
  return { tamanhos, descricao, nivel };
}
window.filme = { quadro, tela, DURA, planos: window.planos, filmar, sonorizar };
window.pronto = true;
