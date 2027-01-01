import { Graph, layout } from "@dagrejs/dagre";
import { arrumado } from "./arrumado.mjs";

const TELA = [1100, 720];
const lado = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export const cruza = (a, b, c, d) => lado(a, b, c) * lado(a, b, d) < 0 && lado(c, d, a) * lado(c, d, b) < 0;
/** O retângulo guarda um pedaço do segmento? */
export function corta([x1, y1], [x2, y2], { x, y, largura, altura }, folga = 0) {
  let [t0, t1] = [0, 1];
  for (const [p, d, min, max] of [[x1, x2 - x1, x - folga, x + largura + folga], [y1, y2 - y1, y - folga, y + altura + folga]]) {
    if (!d) {
      if (p <= min || p >= max) return false;
      continue;
    }
    const [a, b] = [(min - p) / d, (max - p) / d];
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  return t0 < t1;
}

function arranjo(nos, ligacoes, { rankdir, ranker, temGrupo }) {
  const grafo = new Graph({ compound: true, multigraph: true });
  grafo.setGraph({ rankdir, ranker, nodesep: temGrupo ? 44 : 48, edgesep: 24, ranksep: temGrupo ? 52 : 72 });
  grafo.setDefaultEdgeLabel(() => ({}));
  for (const n of nos) {
    grafo.setNode(n.id, { width: n.largura, height: n.altura });
    if (!n.grupo) continue;
    grafo.setNode(`grupo:${n.grupo}`, {});
    grafo.setParent(n.id, `grupo:${n.grupo}`);
  }
  // Deitado, o nome da seta ocupa o caminho dela; em pé, só a altura de uma linha.
  ligacoes.forEach((l, i) => grafo.setEdge(l.de, l.para, { width: l.largura ?? 0, height: l.altura ?? 0, labelpos: "c" }, String(i)));
  layout(grafo);
  const caixas = nos.map((n) => {
    const { x, y } = grafo.node(n.id);
    return { x: x - n.largura / 2, y: y - n.altura / 2, largura: n.largura, altura: n.altura };
  });
  const caminhos = ligacoes.map((l, i) => grafo.edge({ v: l.de, w: l.para, name: String(i) }).points.map((p) => [p.x, p.y]));
  return { caixas, caminhos };
}

/** Quanto maior a nota, mais fácil de ler: letra grande na tela, setas curtas e sem cruzar. */
function nota({ caixas }, pares) {
  const largura = Math.max(...caixas.map((c) => c.x + c.largura)) - Math.min(...caixas.map((c) => c.x));
  const altura = Math.max(...caixas.map((c) => c.y + c.altura)) - Math.min(...caixas.map((c) => c.y));
  const centros = caixas.map((c) => [c.x + c.largura / 2, c.y + c.altura / 2]);
  const retas = pares.map(([a, b]) => [centros[a], centros[b]]);
  let ruins = 0;
  let comprido = 0;
  retas.forEach(([a, b], i) => {
    comprido += Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let j = i + 1; j < retas.length; j++) if (cruza(a, b, ...retas[j])) ruins += 1;
    caixas.forEach((c, k) => {
      if (!pares[i].includes(k) && corta(a, b, c)) ruins += 1.5;
    });
  });
  const cabe = Math.min(1.1, TELA[0] / largura, TELA[1] / altura);
  return Math.log(cabe) - (ruins / Math.max(4, retas.length)) * 0.5 - (comprido / Math.max(1, retas.length) / 1000) * 0.6;
}

/**
 * Posição de cada nó e caminho de cada ligação. Experimenta vários arranjos e fica com o que se lê melhor.
 * nos: { id, largura, altura, grupo? }; ligacoes: { de, para, largura?, altura? } (tamanho do nome da seta).
 * Com aMao, poucas peças são arrumadas uma a uma e as setas seguem direto: caminhos vem vazio.
 * Nó com nota: true é um comentário, ligado à peça de que fala.
 */
export function distribuir(nos, ligacoes, direcao, { aMao = false } = {}) {
  const temGrupo = nos.some((n) => n.grupo);
  const indice = new Map(nos.map((n, i) => [n.id, i]));
  const pares = ligacoes.map((l) => [indice.get(l.de), indice.get(l.para)]);
  let melhor;
  const opcoes = [];
  for (const rankdir of direcao && direcao !== "volta" ? [direcao === "baixo" ? "TB" : "LR"] : ["LR", "TB"])
    for (const ranker of ["network-simplex", "tight-tree", "longest-path"]) {
      const opcao = arranjo(nos, ligacoes, { rankdir, ranker, temGrupo });
      const valor = nota(opcao, pares);
      opcoes.push({ ...opcao, valor });
      if (!melhor || valor > melhor.valor + 0.001) melhor = { ...opcao, valor };
    }
  if (aMao && nos.length > 1) {
    const nomes = ligacoes.map((l) => (l.largura ? { largura: l.largura, altura: l.altura } : null));
    const feitos = opcoes
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 4)
      .flatMap((o) => arrumado(nos, pares, nomes, o.caixas, direcao) ?? [])
      .sort((a, b) => a.valor - b.valor);
    if (feitos.length) return { lugares: new Map(nos.map((n, i) => [n.id, feitos[0].lugares[i]])), caminhos: [] };
  }
  return { lugares: new Map(nos.map((n, i) => [n.id, { x: melhor.caixas[i].x, y: melhor.caixas[i].y }])), caminhos: melhor.caminhos };
}
