// Transforma pixels em peças de cor chapada. Une regiões vizinhas pela menor perda de cor por
// comprimento de fronteira (full lambda schedule) até sobrar o número de peças pedido.
const DEGRAU = 0.018;
const MENOR_PECA = 6;

function oklab(r, g, b) {
  const [R, G, B] = [r, g, b].map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Tira granulado e textura sem borrar contornos (filtro bilateral separável). */
function alisar(lab, W, H, raio = 5, tolerancia = 0.045) {
  const perto = Array.from({ length: raio + 1 }, (_, d) => Math.exp(-(d * d) / (raio * raio * 0.5)));
  const corte = 1 / (2 * tolerancia * tolerancia);
  let de = lab;
  for (const passo of [1, W, 1, W]) {
    const para = new Float32Array(de.length);
    for (let i = 0; i < W * H; i++) {
      const pos = passo === 1 ? i % W : Math.floor(i / W);
      const fim = passo === 1 ? W : H;
      const [l, a, b] = [de[i * 3], de[i * 3 + 1], de[i * 3 + 2]];
      let [sl, sa, sb, total] = [0, 0, 0, 0];
      for (let k = Math.max(-raio, -pos); k <= Math.min(raio, fim - 1 - pos); k++) {
        const j = (i + k * passo) * 3;
        const d = (de[j] - l) ** 2 + (de[j + 1] - a) ** 2 + (de[j + 2] - b) ** 2;
        const p = perto[Math.abs(k)] * Math.exp(-d * corte);
        sl += de[j] * p;
        sa += de[j + 1] * p;
        sb += de[j + 2] * p;
        total += p;
      }
      para[i * 3] = sl / total;
      para[i * 3 + 1] = sa / total;
      para[i * 3 + 2] = sb / total;
    }
    de = para;
  }
  return de;
}

class Fila {
  itens = [];
  por(item) {
    const v = this.itens;
    let i = v.push(item) - 1;
    for (let pai; i && v[(pai = (i - 1) >> 1)][0] > item[0]; i = pai) v[i] = v[pai];
    v[i] = item;
  }
  tirar() {
    const v = this.itens;
    const primeiro = v[0];
    const item = v.pop();
    if (!v.length) return primeiro;
    let i = 0;
    for (let f; (f = 2 * i + 1) < v.length; i = f) {
      if (f + 1 < v.length && v[f + 1][0] < v[f][0]) f++;
      if (v[f][0] >= item[0]) break;
      v[i] = v[f];
    }
    v[i] = item;
    return primeiro;
  }
}

/** Rótulo de região por pixel (-1 fora da máscara). `peso` maior preserva mais detalhe ali. */
export function segmentar({ dados, largura: W, altura: H, mascara, peso }, pecas) {
  const n = W * H;
  const bruto = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) bruto.set(oklab(dados[i * 4], dados[i * 4 + 1], dados[i * 4 + 2]), i * 3);
  const lab = alisar(bruto, W, H);
  const nivel = (v) => Math.round(v / DEGRAU) + 64;
  const chave = new Int32Array(n);
  for (let i = 0; i < n; i++)
    chave[i] = (nivel(lab[i * 3]) << 16) | (nivel(lab[i * 3 + 1]) << 8) | nivel(lab[i * 3 + 2]);
  const dentro = (i) => !mascara || mascara[i] > 0;
  const rotulo = new Int32Array(n).fill(-1);
  const area = [];
  const soma = [];
  const pixels = [];
  const pilha = [];
  for (let inicio = 0; inicio < n; inicio++) {
    if (rotulo[inicio] >= 0 || !dentro(inicio)) continue;
    const id = area.length;
    const s = [0, 0, 0];
    let total = 0;
    let quantos = 0;
    rotulo[inicio] = id;
    pilha.push(inicio);
    while (pilha.length) {
      const i = pilha.pop();
      const p = peso?.[i] ?? 1;
      total += p;
      quantos++;
      for (let k = 0; k < 3; k++) s[k] += lab[i * 3 + k] * p;
      const x = i % W;
      for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W])
        if (j >= 0 && j < n && rotulo[j] < 0 && chave[j] === chave[inicio] && dentro(j)) {
          rotulo[j] = id;
          pilha.push(j);
        }
    }
    area.push(total);
    soma.push(s);
    pixels.push(quantos);
  }

  const pai = area.map((_, i) => i);
  const raiz = (i) => {
    while (pai[i] !== i) i = pai[i] = pai[pai[i]];
    return i;
  };
  const vizinhos = area.map(() => new Map());
  const tocar = (a, b) => {
    if (a < 0 || b < 0 || a === b) return;
    vizinhos[a].set(b, (vizinhos[a].get(b) ?? 0) + 1);
    vizinhos[b].set(a, (vizinhos[b].get(a) ?? 0) + 1);
  };
  for (let i = 0; i < n; i++) {
    if (i % W < W - 1) tocar(rotulo[i], rotulo[i + 1]);
    if (i + W < n) tocar(rotulo[i], rotulo[i + W]);
  }
  const custo = (a, b) => {
    let d = 0;
    for (let k = 0; k < 3; k++) d += (soma[a][k] / area[a] - soma[b][k] / area[b]) ** 2;
    // Cisco menor que isso some no contorno: une primeiro, para não gastar peça com ele.
    const pressa = Math.min(pixels[a], pixels[b]) < MENOR_PECA ? 1e-3 : 1;
    return ((area[a] * area[b]) / (area[a] + area[b])) * (d / vizinhos[a].get(b)) * pressa;
  };
  const fila = new Fila();
  vizinhos.forEach((v, a) => v.forEach((_, b) => a < b && fila.por([custo(a, b), a, b])));
  for (let restantes = area.length; restantes > pecas && fila.itens.length; ) {
    const [antigo, i, j] = fila.tirar();
    let [a, b] = [raiz(i), raiz(j)];
    if (a === b) continue;
    const atual = custo(a, b);
    // As médias mudaram desde que o par entrou na fila: volta com o custo certo.
    if (atual > antigo * 1.001) {
      fila.por([atual, a, b]);
      continue;
    }
    if (vizinhos[a].size < vizinhos[b].size) [a, b] = [b, a];
    pai[b] = a;
    area[a] += area[b];
    pixels[a] += pixels[b];
    for (let k = 0; k < 3; k++) soma[a][k] += soma[b][k];
    for (const [c, fronteira] of vizinhos[b]) {
      vizinhos[c].delete(b);
      if (c === a) continue;
      const nova = fronteira + (vizinhos[a].get(c) ?? 0);
      vizinhos[a].set(c, nova);
      vizinhos[c].set(a, nova);
    }
    vizinhos[b] = undefined;
    restantes--;
  }
  return rotulo.map((r) => (r < 0 ? -1 : raiz(r)));
}

// Lados da célula: 0 cima, 1 direita, 2 baixo, 3 esquerda. O lado de dentro fica à esquerda do trajeto.
const PASSOS = [
  [], [[2, 3]], [[1, 2]], [[1, 3]], [[0, 1]], [[0, 1], [2, 3]], [[0, 2]], [[0, 3]],
  [[3, 0]], [[2, 0]], [[3, 0], [1, 2]], [[1, 0]], [[3, 1]], [[2, 1]], [[3, 2]], [],
];

/** Contornos fechados em campo = 0.5. */
function contornos(campo, W, H) {
  const lado = (x, y, l) => 2 * ((l === 2 ? y + 1 : y) * W + (l === 1 ? x + 1 : x)) + (l % 2);
  const seguinte = new Map();
  for (let y = 0; y < H - 1; y++)
    for (let x = 0; x < W - 1; x++) {
      const i = y * W + x;
      const caso =
        (campo[i] > 0.5) * 8 + (campo[i + 1] > 0.5) * 4 + (campo[i + W + 1] > 0.5) * 2 + (campo[i + W] > 0.5) * 1;
      for (const [de, para] of PASSOS[caso]) seguinte.set(lado(x, y, de), lado(x, y, para));
    }
  const ponto = (l) => {
    const i = l >> 1;
    const vertical = l & 1;
    const [a, b] = [campo[i], campo[i + (vertical ? W : 1)]];
    const t = (0.5 - a) / (b - a);
    return vertical ? [i % W, Math.floor(i / W) + t] : [(i % W) + t, Math.floor(i / W)];
  };
  const aneis = [];
  while (seguinte.size) {
    const [inicio] = seguinte.keys();
    const anel = [];
    for (let l = inicio; seguinte.has(l); ) {
      anel.push(ponto(l));
      const proximo = seguinte.get(l);
      seguinte.delete(l);
      l = proximo;
    }
    aneis.push(anel);
  }
  return aneis;
}

const areaCom = (anel) => anel.reduce((s, [x, y], i) => s + x * anel.at(i - 1)[1] - y * anel.at(i - 1)[0], 0) / 2;

function simplificar(pontos, tolerancia) {
  const fica = new Uint8Array(pontos.length);
  fica[0] = fica[pontos.length - 1] = 1;
  const trechos = [[0, pontos.length - 1]];
  while (trechos.length) {
    const [a, b] = trechos.pop();
    const [ax, ay] = pontos[a];
    const [dx, dy] = [pontos[b][0] - ax, pontos[b][1] - ay];
    const comprimento = Math.hypot(dx, dy);
    let maior = tolerancia;
    let onde = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = [pontos[i][0] - ax, pontos[i][1] - ay];
      const d = comprimento ? Math.abs(px * dy - py * dx) / comprimento : Math.hypot(px, py);
      if (d > maior) [maior, onde] = [d, i];
    }
    if (onde < 0) continue;
    fica[onde] = 1;
    trechos.push([a, onde], [onde, b]);
  }
  return pontos.filter((_, i) => fica[i]);
}

const SUAVE = [0.06, 0.24, 0.4, 0.24, 0.06];
const FINO = [0, 0.14, 0.72, 0.14, 0];
const prender = (v, limite) => Math.min(limite - 1, Math.max(0, v));

/**
 * Peças prontas para empilhar: só o contorno de fora, da maior para a menor, então o que está
 * dentro de um buraco é pintado por cima dele.
 */
export function vetorizar(imagem, { pecas, tolerancia = 0.45 }) {
  const { dados, largura: W, altura: H } = imagem;
  const rotulo = segmentar(imagem, pecas);
  const regioes = new Map();
  for (let i = 0; i < rotulo.length; i++) {
    if (rotulo[i] < 0) continue;
    const [x, y] = [i % W, Math.floor(i / W)];
    let r = regioes.get(rotulo[i]);
    if (!r) regioes.set(rotulo[i], (r = { n: 0, rgb: [0, 0, 0], x1: x, y1: y, x2: x, y2: y }));
    r.n++;
    for (let k = 0; k < 3; k++) r.rgb[k] += dados[i * 4 + k];
    r.x1 = Math.min(r.x1, x);
    r.x2 = Math.max(r.x2, x);
    r.y2 = y;
  }
  const saida = [];
  for (const [id, r] of regioes) {
    const [ox, oy] = [r.x1 - 3, r.y1 - 3];
    const [w, h] = [r.x2 - r.x1 + 7, r.y2 - r.y1 + 7];
    const bruto = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) bruto[y * w + x] = rotulo[prender(y + oy, H) * W + prender(x + ox, W)] === id;
    const tracar = (nucleo) => {
      const meio = new Float32Array(w * h);
      const campo = new Float32Array(w * h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          for (let k = -2; k <= 2; k++) meio[y * w + x] += nucleo[k + 2] * bruto[y * w + prender(x + k, w)];
      for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++) {
          // Fora da foto fica zero, para a peça terminar reta na borda.
          if (x + ox < 0 || y + oy < 0 || x + ox >= W || y + oy >= H) continue;
          for (let k = -2; k <= 2; k++) campo[y * w + x] += nucleo[k + 2] * meio[prender(y + k, h) * w + x];
        }
      return contornos(campo, w, h).map((anel) => ({ anel, area: areaCom(anel) }));
    };
    let aneis = tracar(SUAVE);
    // O contorno suave apaga fios e pontos; nesses casos vale a borda mais fiel.
    if (aneis.reduce((s, a) => s + a.area, 0) < r.n * 0.8) aneis = tracar(FINO);
    const cor = r.rgb.map((v) => v / r.n);
    for (const { anel, area } of aneis) {
      if (area < 1) continue;
      const pontos = simplificar([...anel, anel[0]], tolerancia).map(([x, y]) => [x + ox + 0.5, y + oy + 0.5]);
      if (pontos.length > 3) saida.push({ pontos, cor, area });
    }
  }
  return saida.sort((a, b) => b.area - a.area);
}

/** Abre a foto e devolve as peças de cor, em pixels da imagem reduzida. Recorte e foco vêm em frações de 0 a 1. */
export async function decompor({ base64, recorte, foco = [], pecas, claridade, piso = 0, lado = 1200 }) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const foto = await createImageBitmap(new Blob([bytes])).catch(() => {
    throw new Error("Não consegui abrir a imagem. Use PNG, JPEG ou WebP.");
  });
  const escala = Math.min(1, lado / Math.max(foto.width, foto.height));
  const largura = Math.max(1, Math.round(foto.width * escala));
  const altura = Math.max(1, Math.round(foto.height * escala));
  const quadro = new OffscreenCanvas(largura, altura).getContext("2d", { willReadFrequently: true });
  quadro.imageSmoothingQuality = "high";
  quadro.drawImage(foto, 0, 0, largura, altura);
  const { data: dados } = quadro.getImageData(0, 0, largura, altura);

  // Foto noturna perde tudo na penumbra: por padrão, abre as sombras até um meio-tom legível.
  if (!claridade) {
    const luzes = Float32Array.from({ length: largura * altura }, (_, i) =>
      (dados[i * 4] * 0.3 + dados[i * 4 + 1] * 0.59 + dados[i * 4 + 2] * 0.11) / 255,
    ).sort();
    const mediana = Math.min(0.99, Math.max(0.01, luzes[luzes.length >> 1]));
    claridade = Math.min(1.4, Math.max(1, Math.log(mediana) / Math.log(0.3)));
  }
  const tom = Uint8ClampedArray.from({ length: 256 }, (_, v) => 255 * (piso + (1 - piso) * (v / 255) ** (1 / claridade)));
  for (let i = 0; i < dados.length; i++) if (i % 4 < 3) dados[i] = tom[dados[i]];

  const mascara = new Uint8Array(largura * altura);
  quadro.clearRect(0, 0, largura, altura);
  quadro.beginPath();
  for (const [x, y] of recorte ?? [[0, 0], [1, 0], [1, 1], [0, 1]]) quadro.lineTo(x * largura, y * altura);
  quadro.fill();
  const { data: dentro } = quadro.getImageData(0, 0, largura, altura);
  for (let i = 0; i < mascara.length; i++) mascara[i] = dentro[i * 4 + 3] > 127 && dados[i * 4 + 3] > 127;

  const peso = new Float32Array(largura * altura).fill(1);
  for (const { x, y, largura: l, altura: a, peso: p = 6 } of foco)
    for (let py = Math.floor(y * altura); py < Math.min(altura, (y + a) * altura); py++)
      peso.fill(p, py * largura + Math.floor(x * largura), py * largura + Math.min(largura, Math.ceil((x + l) * largura)));
  return { largura, altura, claridade, pecas: vetorizar({ dados, largura, altura, mascara, peso }, { pecas }) };
}
