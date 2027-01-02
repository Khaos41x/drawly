/** O azul da marca, para desenhar. */
export const AZUL = "#2b6cff";

// Traços de caneta em frações da área pedida, tirados da marca.
const TRACOS = {
  sublinhado: [[[0, 0.42], [0.09, 0.3], [0.2, 0.36], [0.31, 0.55], [0.4, 0.72], [0.455, 0.62], [0.45, 0.3], [0.415, 0.24], [0.395, 0.45], [0.43, 0.74], [0.52, 0.66], [0.66, 0.46], [0.82, 0.36], [1, 0.44]]],
  circulo: [[[0.62, 0.03], [0.4, 0], [0.18, 0.1], [0.03, 0.34], [0.02, 0.62], [0.16, 0.87], [0.42, 1], [0.7, 0.96], [0.92, 0.78], [1, 0.5], [0.93, 0.24], [0.74, 0.07], [0.5, 0.02], [0.36, 0.05]]],
  seta: [
    [[0, 0.1], [0.16, 0.42], [0.36, 0.62], [0.52, 0.56], [0.52, 0.32], [0.4, 0.26], [0.36, 0.48], [0.52, 0.76], [0.76, 0.9], [1, 0.92]],
    [[0.86, 0.72], [1, 0.92], [0.83, 1.08]],
  ],
  visto: [[[0, 0.55], [0.16, 0.7], [0.34, 1], [0.52, 0.6], [0.76, 0.22], [1, 0]]],
};
export const MARCAS = Object.keys(TRACOS);
export function marcar({ marca, x, y, largura, altura = marca === "sublinhado" ? Math.max(18, Math.min(60, largura * 0.2)) : largura, cor = AZUL, espessura = largura > 150 ? 6 : 4, ...resto }, indice) {
  return TRACOS[marca].map((traco) => ({
    ...resto,
    tipo: "linha",
    grupo: resto.grupo ?? `marca-${indice}`,
    pontos: traco.map(([px, py]) => [Math.round((x + px * largura) * 10) / 10, Math.round((y + py * altura) * 10) / 10]),
    arredondado: true,
    cor,
    espessura,
    rugosidade: 0,
  }));
}
