import { corta, cruza } from "./distribuir.mjs";

/** Espaço da área tracejada em volta das peças dela. */
export const AREA = { lado: 36, cima: 70, baixo: 36 };
const VOLTAS = 9000;
const centro = (c) => [c.x + c.largura / 2, c.y + c.altura / 2];

/** Sorteio que se repete: o mesmo pedido dá sempre o mesmo desenho. */
function sorteio(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Onde a reta que sai do centro deixa a caixa, de 0 a 1. */
const saida = (c, dx, dy) => Math.min(1, c.largura / 2 / Math.max(1e-6, Math.abs(dx)), c.altura / 2 / Math.max(1e-6, Math.abs(dy)));
const batem = (a, b, folga) => {
  const x = Math.min(a.x + a.largura, b.x + b.largura) - Math.max(a.x, b.x) + folga;
  const y = Math.min(a.y + a.altura, b.y + b.altura) - Math.max(a.y, b.y) + folga;
  return x > 0 && y > 0 ? Math.min(x, y) : 0;
};
/** Ligações que voltam para trás: um ciclo não pode ir sempre para a frente. */
function voltam(total, pares) {
  const [estado, volta] = [Array(total).fill(0), new Set()];
  const visitar = (n) => {
    estado[n] = 1;
    pares.forEach(([a, b], i) => {
      if (a !== n) return;
      if (estado[b] === 1) volta.add(i);
      else if (!estado[b]) visitar(b);
    });
    estado[n] = 2;
  };
  for (let n = 0; n < total; n++) if (!estado[n]) visitar(n);
  return volta;
}

/**
 * Arruma poucas peças como uma pessoa arrumaria: perto do que se relaciona, a história indo para a direita,
 * nada em fileira, nenhuma seta por cima de peça. Parte de um arranjo pronto e melhora aos poucos.
 * nos: { largura, altura, grupo?, nota? }; pares: índices; nomes: tamanho do nome de cada seta ou null.
 * Devolve null se não achar um arranjo limpo.
 */
export function arrumado(nos, pares, nomes, inicio, direcao) {
  const emPe = direcao === "baixo";
  const caixas = nos.map((n, i) => ({ ...inicio[i], largura: n.largura, altura: n.altura }));
  const grupos = [...Map.groupBy(nos.map((_, i) => i).filter((i) => nos[i].grupo), (i) => nos[i].grupo).values()];
  const volta = voltam(nos.length, pares);
  const ehNota = pares.map(([a]) => Boolean(nos[a].nota));
  const vaiEVolta = pares.map(([a, b]) => pares.some(([c, d]) => a === d && b === c));
  const azar = sorteio(nos.length * 7919 + pares.length * 104729 + Math.round(caixas.reduce((s, c) => s + c.largura, 0)));

  const areaDe = (membros) => {
    let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const i of membros) {
      const c = caixas[i];
      x1 = Math.min(x1, c.x); y1 = Math.min(y1, c.y);
      x2 = Math.max(x2, c.x + c.largura); y2 = Math.max(y2, c.y + c.altura);
    }
    return { x: x1 - AREA.lado, y: y1 - AREA.cima, largura: x2 - x1 + AREA.lado * 2, altura: y2 - y1 + AREA.cima + AREA.baixo };
  };
  let limpo = true;
  function custo() {
    limpo = true;
    let soma = 0;
    const erro = (peso) => { soma += peso; limpo = false; };
    const meios = caixas.map(centro);
    for (let i = 0; i < caixas.length; i++)
      for (let j = i + 1; j < caixas.length; j++) {
        const perto = batem(caixas[i], caixas[j], 54);
        if (perto > 30) erro(6 + perto / 20);
        else if (perto) soma += perto / 12;
        if (nos[i].nota || nos[j].nota) continue;
        // Quase na mesma linha parece fileira; um degrau de verdade parece mão.
        for (const e of [0, 1]) soma += 0.35 * Math.max(0, 1 - Math.abs(meios[i][e] - meios[j][e]) / 34);
      }
    const retas = pares.map(([a, b], i) => {
      const [p, q] = [meios[a], meios[b]];
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      const comprido = Math.hypot(dx, dy) || 1;
      const [s, t] = [saida(caixas[a], dx, dy), saida(caixas[b], dx, dy)];
      const livre = (1 - s - t) * comprido;
      const abre = vaiEVolta[i] ? 0.21 * livre : 0;
      const nome = nomes[i];
      const quer = ehNota[i] ? 62 : (nome ? 112 : 96) + (vaiEVolta[i] ? 50 : 0) + (nome ? (Math.abs(dx) / comprido) * nome.largura + (Math.abs(dy) / comprido) * nome.altura : 0);
      if (livre < quer) soma += 5 * ((quer - livre) / quer) ** 2 + (livre < quer * 0.55 ? 3 : 0);
      else soma += (livre - quer) / 170 + ((livre - quer) / 330) ** 2;
      if (!ehNota[i] && !volta.has(i) && direcao !== "volta") {
        const anda = emPe ? dy + dx * 0.45 : dx + dy * 0.45;
        soma += 1.8 * Math.max(0, (90 - anda) / 180);
      }
      const de = [p[0] + dx * s, p[1] + dy * s];
      const ate = [q[0] - dx * t, q[1] - dy * t];
      const m = [(de[0] + ate[0]) / 2 - (dy / comprido) * abre, (de[1] + ate[1]) / 2 + (dx / comprido) * abre];
      return { de, ate, angulo: Math.atan2(dy, dx), etiqueta: nome && { x: m[0] - nome.largura / 2, y: m[1] - nome.altura / 2, ...nome } };
    });
    retas.forEach((r, i) => {
      const [a, b] = pares[i];
      caixas.forEach((c, k) => {
        if (k !== a && k !== b && corta(r.de, r.ate, c, 20)) erro(8);
        if (r.etiqueta && batem(r.etiqueta, c, 8)) soma += 4;
      });
      for (let j = i + 1; j < retas.length; j++) {
        const o = retas[j];
        if (cruza(r.de, r.ate, o.de, o.ate)) soma += 6;
        if (r.etiqueta && o.etiqueta && batem(r.etiqueta, o.etiqueta, 12)) soma += 5;
        if (r.etiqueta && corta(o.de, o.ate, r.etiqueta, 6)) soma += 3;
        if (o.etiqueta && corta(r.de, r.ate, o.etiqueta, 6)) soma += 3;
        // Duas setas que saem quase juntas viram uma mancha.
        const [c, d] = pares[j];
        const comum = a === c || b === d ? 0 : a === d || b === c ? Math.PI : null;
        if (comum === null) continue;
        let abre = Math.abs(r.angulo - o.angulo - comum) % (Math.PI * 2);
        if (abre > Math.PI) abre = Math.PI * 2 - abre;
        soma += 2 * Math.max(0, 1 - abre / 0.5);
      }
    });
    const areas = grupos.map(areaDe);
    areas.forEach((area, g) => {
      soma += (area.largura + area.altura) / 2600;
      caixas.forEach((c, i) => {
        if (grupos[g].includes(i)) return;
        const fundo = batem(area, c, 26);
        if (fundo) erro(7 + fundo / 30);
      });
      for (let o = g + 1; o < areas.length; o++) if (batem(area, areas[o], 26)) erro(9);
      retas.forEach((r, i) => {
        // Nome de seta em cima do tracejado não se lê.
        if (r.etiqueta && batem(r.etiqueta, area, 6) && batem(r.etiqueta, area, 6) < Math.min(r.etiqueta.altura, r.etiqueta.largura) + 6) soma += 5;
        if (pares[i].some((k) => grupos[g].includes(k))) {
          if (corta(r.de, r.ate, { x: area.x, y: area.y, largura: 150, altura: 42 })) soma += 2;
        } else if (corta(r.de, r.ate, area)) soma += 2.5;
      });
    });
    let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const c of caixas) {
      x1 = Math.min(x1, c.x); y1 = Math.min(y1, c.y);
      x2 = Math.max(x2, c.x + c.largura); y2 = Math.max(y2, c.y + c.altura);
    }
    const [largura, altura] = [x2 - x1, y2 - y1];
    return soma + (largura / 1.6 + altura) / 420 + Math.abs(Math.log(largura / altura / (emPe ? 0.9 : 1.6))) * 1.6;
  }

  const copiar = () => caixas.map(({ x, y }) => [x, y]);
  const repor = (lugares) => lugares.forEach(([x, y], i) => Object.assign(caixas[i], { x, y }));
  let atual = custo();
  let melhor = { valor: limpo ? atual : Infinity, lugares: copiar() };
  for (let volta = 0; volta < VOLTAS; volta++) {
    const calor = (1 - volta / VOLTAS) ** 2;
    const antes = copiar();
    const sorte = azar();
    const i = Math.floor(azar() * caixas.length);
    const passo = 12 + 240 * calor;
    const [dx, dy] = [(azar() - 0.5) * 2 * passo, (azar() - 0.5) * 2 * passo];
    if (sorte < 0.1 && calor > 0.05) {
      const j = Math.floor(azar() * caixas.length);
      const [a, b] = [centro(caixas[i]), centro(caixas[j])];
      for (const [c, p] of [[caixas[i], b], [caixas[j], a]]) Object.assign(c, { x: p[0] - c.largura / 2, y: p[1] - c.altura / 2 });
    } else {
      // Às vezes a peça leva junto a área inteira, ou as notas dela.
      const juntos =
        sorte < 0.25 && nos[i].grupo ? grupos.find((g) => g.includes(i)) : sorte < 0.6 ? [i, ...pares.flatMap(([a, b], k) => (ehNota[k] && b === i ? [a] : []))] : [i];
      for (const k of juntos) { caixas[k].x += dx; caixas[k].y += dy; }
    }
    const novo = custo();
    if (novo <= atual || azar() < Math.exp((atual - novo) / (0.02 + 2.2 * calor))) {
      atual = novo;
      if (limpo && novo < melhor.valor) melhor = { valor: novo, lugares: copiar() };
    } else repor(antes);
  }
  return melhor.valor === Infinity ? null : { valor: melhor.valor, lugares: melhor.lugares.map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) })) };
}
