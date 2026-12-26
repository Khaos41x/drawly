import { clarear } from "./cores.mjs";

const CAMADAS = 24;

/** Um ponto vira lâmpada; vários viram fita de luz. O halo é a soma de camadas quase transparentes. */
export function acender({ pontos, cor = "#ffb469", raio = 60, grupo, atras }, indice) {
  const comum = { grupo: grupo ?? `luz-${indice}`, atras, rugosidade: 0 };
  const nucleo = clarear(cor, 0.6);
  const [[x, y]] = pontos;
  const disco = (r, fundo, opacidade) => ({
    ...comum,
    tipo: "elipse",
    x: x - r,
    y: y - r,
    largura: r * 2,
    altura: r * 2,
    cor: "transparent",
    fundo,
    preenchimento: "solido",
    opacidade,
  });
  const fita = (espessura, cor, opacidade) => ({ ...comum, tipo: "linha", pontos, cor, espessura, opacidade });
  const halo = Array.from({ length: CAMADAS }, (_, i) => raio * (1 - i / CAMADAS) ** 1.5);
  if (pontos.length === 1) return [...halo.map((r) => disco(r, cor, 3)), disco(raio * 0.1, nucleo, 100)];
  return [...halo.map((r) => fita(r * 2, cor, 3)), fita(Math.max(1.5, raio * 0.05), nucleo, 100)];
}
