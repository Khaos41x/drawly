const canais = (hex) => {
  const h = hex.length < 6 ? [...hex.slice(1)].map((c) => c + c).join("") : hex.slice(1);
  return { rgb: [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), alfa: h.slice(6) };
};
export const paraHex = (rgb) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;

/**
 * O tema escuro do editor aplica invert(93%) hue-rotate(180deg) a tudo que não é imagem.
 * Devolve a cor que, depois disso, aparece como a pedida.
 */
export function inverterTemaEscuro(rgb) {
  const [r, g, b] = rgb.map((v) => v / 255);
  let girada = [-0.574 * r + 1.43 * g + 0.144 * b, 0.426 * r + 0.43 * g + 0.144 * b, 0.426 * r + 1.43 * g - 0.856 * b];
  // Branco puro não existe nesse tema: escurece a cor inteira em vez de desviar o tom.
  const topo = Math.max(...girada);
  if (topo > 0.93) girada = girada.map((v) => (v * 0.93) / topo);
  return girada.map((v) => (255 * (0.93 - v)) / 0.86);
}

export function corNoTemaEscuro(hex) {
  if (!hex || hex === "transparent") return hex;
  const { rgb, alfa } = canais(hex);
  return paraHex(inverterTemaEscuro(rgb)) + alfa;
}

/** Cor que não muda no tema escuro: o editor do Drawly reconhece esta transparência, que o olho não vê. */
export const fiel = (rgb) => `${paraHex(rgb)}fe`;

export const clarear = (hex, quanto) => paraHex(canais(hex).rgb.map((v) => v + (255 - v) * quanto));
