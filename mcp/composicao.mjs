import { corta } from "./distribuir.mjs";
import { rotaDaSeta } from "./geometria.mjs";

/** Quebra o texto por largura estimada, sem cortar palavras. */
export function quebrar(texto, largura, tamanho) {
  const cabem = Math.max(4, Math.floor(largura / (tamanho * 0.56)));
  return texto
    .split("\n")
    .map((linha) => {
      const linhas = [""];
      for (const palavra of linha.split(/\s+/)) {
        const junto = linhas.at(-1) ? `${linhas.at(-1)} ${palavra}` : palavra;
        if (junto.length <= cabem || !linhas.at(-1)) linhas[linhas.length - 1] = junto;
        else linhas.push(palavra);
      }
      return linhas.join("\n");
    })
    .join("\n");
}

/** Quebra em linhas parecidas, sem deixar uma palavra sozinha no fim. */
export function equilibrar(texto, largura, tamanho) {
  const linhas = (limite) => quebrar(texto, limite, tamanho).split("\n").length;
  const total = linhas(largura);
  let limite = largura;
  while (limite > tamanho * 4 && linhas(limite - tamanho / 2) === total) limite -= tamanho / 2;
  return quebrar(texto, limite, tamanho);
}

export function caixaDe(e) {
  const xs = (e.points ?? [[0, 0]]).map((p) => p[0]);
  const ys = (e.points ?? [[0, 0]]).map((p) => p[1]);
  return { x: e.x + Math.min(0, ...xs), y: e.y + Math.min(0, ...ys), largura: Math.abs(e.width), altura: Math.abs(e.height) };
}
export function envolver(caixas) {
  const x = Math.min(...caixas.map((c) => c.x));
  const y = Math.min(...caixas.map((c) => c.y));
  return {
    x,
    y,
    largura: Math.max(...caixas.map((c) => c.x + c.largura)) - x,
    altura: Math.max(...caixas.map((c) => c.y + c.altura)) - y,
  };
}
export const cruzam = (a, b, folga = 0) =>
  a.x < b.x + b.largura + folga &&
  b.x < a.x + a.largura + folga &&
  a.y < b.y + b.altura + folga &&
  b.y < a.y + a.altura + folga;
const vivos = (elementos) => elementos.filter((e) => !e.isDeleted);

/** À direita do que já existe, para nunca desenhar por cima. */
export function lugarLivre(elementos, folga = 160) {
  const atuais = vivos(elementos);
  if (!atuais.length) return { x: 0, y: 0 };
  const total = envolver(atuais.map(caixaDe));
  return { x: Math.round(total.x + total.largura + folga), y: Math.round(total.y) };
}

/** Posiciona blocos à direita e abaixo do primeiro, sem sobrepor, buscando um conjunto compacto e mais largo que alto. */
export function empacotar(blocos, folga) {
  const postos = [];
  for (const { largura, altura } of blocos) {
    if (!postos.length) {
      postos.push({ x: 0, y: 0, largura, altura });
      continue;
    }
    let melhor;
    for (const p of postos) {
      const [direita, baixo] = [p.x + p.largura + folga, p.y + p.altura + folga];
      const opcoes = [
        [direita, p.y], [direita, p.y + p.altura - altura], [direita, p.y + p.altura * 0.3],
        [p.x, baixo], [p.x + p.largura - largura, baixo], [p.x + p.largura * 0.25, baixo],
      ];
      for (const [x, y] of opcoes) {
        const novo = { x, y, largura, altura };
        if (postos.some((q) => cruzam(novo, q, folga * 0.8))) continue;
        const total = envolver([...postos, novo]);
        const lado = Math.max(total.largura, total.altura * 1.6);
        const nota = lado + Math.hypot(x - postos[0].x, y - postos[0].y) * 0.15;
        if (!melhor || nota < melhor.nota) melhor = { nota, novo };
      }
    }
    postos.push(melhor.novo);
  }
  const { x, y } = envolver(postos);
  return postos.map((p) => ({ ...p, x: p.x - x, y: p.y - y }));
}

/** Empurra caixas sobrepostas pelo caminho mais curto, mantendo a disposição original. */
export function afastar(caixas, folga) {
  const saida = caixas.map((c) => ({ ...c }));
  for (let volta = 0; volta < 400; volta++) {
    let mexeu = false;
    for (let i = 0; i < saida.length; i++)
      for (let j = i + 1; j < saida.length; j++) {
        const [a, b] = [saida[i], saida[j]];
        const dx = a.x + a.largura / 2 - b.x - b.largura / 2;
        const dy = a.y + a.altura / 2 - b.y - b.altura / 2;
        const faltaX = (a.largura + b.largura) / 2 + folga - Math.abs(dx);
        const faltaY = (a.altura + b.altura) / 2 + folga - Math.abs(dy);
        if (faltaX <= 0.5 || faltaY <= 0.5) continue;
        mexeu = true;
        const eixo = faltaX < faltaY ? "x" : "y";
        const passo = ((eixo === "x" ? faltaX : faltaY) / 2 + 0.3) * ((eixo === "x" ? dx : dy) < 0 ? -1 : 1);
        a[eixo] += passo;
        b[eixo] -= passo;
      }
    if (!mexeu) break;
  }
  return saida;
}

const comoForma = (c) => ({ x: c.x, y: c.y, width: c.largura, height: c.altura, type: c.forma ?? "rectangle" });
const dentro = ([x, y], c, folga) =>
  x > c.x - folga && x < c.x + c.largura + folga && y > c.y - folga && y < c.y + c.altura + folga;
function amostrar([a, m, b]) {
  const controle = [2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2];
  return Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    return [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * controle[k] + t * t * b[k]);
  });
}
const CURVAS = [0.07, -0.07, 0.16, -0.16, 0.28, -0.28, 0.42, -0.42, 0.6, -0.6];

/**
 * Escolhe a curva de cada ligação para não atravessar blocos, rótulos nem outras setas.
 * `solta` deixa toda seta um pouco mais curva. `ligacoes`: { de, para, rotulo?: {largura, altura} } com índices em `caixas`.
 */
export function rotear(caixas, ligacoes, solta = 0) {
  const feitas = Array(ligacoes.length);
  const escolher = ({ de, para, rotulo }, vez) => {
    const [a, b] = [caixas[de], caixas[para]];
    const outras = feitas.filter((f, i) => f && i !== vez);
    // Ida e volta: cada uma abre para o seu lado, e sobra lugar para os dois nomes.
    const vaiEVolta = solta && ligacoes.some((l) => l.de === para && l.para === de);
    let melhor;
    for (const [ordem, base] of CURVAS.entries()) {
      const curva = base + Math.sign(base) * (vaiEVolta ? 0.14 : solta);
      const pontos = rotaDaSeta({ de: comoForma(a), para: comoForma(b), pontos: [], curva });
      const caminho = amostrar(pontos);
      const [mx, my] = pontos[1];
      const etiqueta = rotulo && {
        x: mx - rotulo.largura / 2,
        y: my - rotulo.altura / 2,
        largura: rotulo.largura,
        altura: rotulo.altura,
      };
      let nota = ordem * 3 + (vaiEVolta && base < 0 ? 40 : 0);
      caixas.forEach((c, i) => {
        if (i !== de && i !== para && caminho.some((p, k) => k && corta(caminho[k - 1], p, c, 6))) nota += 1000;
        if (etiqueta && cruzam(etiqueta, c, 4)) nota += i === de || i === para ? 60 : 400;
      });
      for (const outra of outras) {
        if (etiqueta && outra.etiqueta && cruzam(etiqueta, outra.etiqueta, 6)) nota += 300;
        if (outra.etiqueta) nota += caminho.some((p) => dentro(p, outra.etiqueta, 2)) ? 120 : 0;
        if (solta && etiqueta && outra.caminho.some((p, k) => k && corta(outra.caminho[k - 1], p, etiqueta, 4))) nota += 120;
        const encostam = caminho.slice(3, -3).filter((p) => outra.caminho.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 12));
        nota += encostam.length * 8;
      }
      if (!melhor || nota < melhor.nota) melhor = { nota, curva, caminho, etiqueta };
    }
    feitas[vez] = melhor;
  };
  // Com poucas peças vale olhar de novo: a primeira seta não sabia das outras.
  for (let volta = 0; volta < (solta ? 3 : 1); volta++) ligacoes.forEach(escolher);
  return feitas.map(({ curva, caminho, nota }) => ({ curva, caminho, atravessa: nota >= 1000 }));
}

/** Ponto livre mais próximo de `alvo` para uma caixa deste tamanho. */
export function encaixarPerto(alvo, { largura, altura }, ocupados, caminhos = [], folga = 18) {
  const [cx, cy] = [alvo.x + alvo.largura / 2, alvo.y + alvo.altura / 2];
  for (let raio = 0; raio < 40; raio++)
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const c = {
        x: cx - largura / 2 + dx * ((alvo.largura + largura) / 2 + folga + raio * 24),
        y: cy - altura / 2 + dy * ((alvo.altura + altura) / 2 + folga + raio * 24),
        largura,
        altura,
      };
      if (ocupados.some((o) => cruzam(c, o, folga * 0.7))) continue;
      if (caminhos.some((k) => k.some((p) => dentro(p, c, 6)))) continue;
      return c;
    }
  return { x: alvo.x, y: Math.max(...ocupados.map((o) => o.y + o.altura)) + folga, largura, altura };
}
