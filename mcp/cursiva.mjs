import { readFileSync } from "node:fs";

// EMS Allure (SIL OFL, créditos no próprio arquivo): cada letra é um caminho de caneta, não um contorno.
const fonte = readFileSync(new URL("./EMSAllure.svg", import.meta.url), "utf8");
const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decodificar = (texto) =>
  texto.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (_, hex, dec, nome) =>
    nome ? ENTIDADES[nome] : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)),
  );
const letras = new Map(
  [...fonte.matchAll(/<glyph\s[^>]*>/g)].map(([marca]) => {
    const atributo = (nome) => marca.match(new RegExp(`\\s${nome}="([^"]*)"`))?.[1];
    const tracos = (atributo("d") ?? "")
      .split("M")
      .map((parte) => (parte.match(/-?[\d.]+/g) ?? []).map(Number))
      .filter((n) => n.length >= 4)
      .map((n) => Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i], n[2 * i + 1]]));
    return [decodificar(atributo("unicode") ?? ""), { avanco: Number(atributo("horiz-adv-x")), tracos }];
  }),
);

// Pena: mais pressão ao descer, menos ao subir.
const pressoes = (traco) =>
  traco.map((_, i) => {
    const [ax, ay] = traco[Math.max(i - 1, 0)];
    const [bx, by] = traco[Math.min(i + 1, traco.length - 1)];
    return 0.5 + (0.28 * (ay - by)) / (Math.hypot(bx - ax, by - ay) || 1);
  });

/** Troca um item "cursiva" pelos traços de caneta que o escrevem. */
export function escreverCursiva({ texto, x, y, tamanho_fonte: tamanho = 72, ...estilo }, indice) {
  const escala = tamanho / 1000;
  const grupo = estilo.grupo ?? `cursiva-${indice}`;
  const itens = [];
  texto.normalize("NFC").split("\n").forEach((linha, n) => {
    let caneta = x;
    const base = y + tamanho * (0.8 + n * 1.15);
    for (const caractere of linha) {
      const letra = letras.get(caractere);
      if (!letra) throw new Error(`A cursiva não tem o caractere "${caractere}".`);
      for (const traco of letra.tracos)
        itens.push({
          espessura: tamanho / 110,
          ...estilo,
          grupo,
          pressoes: pressoes(traco),
          tipo: "traco",
          pontos: traco.map(([px, py]) => [caneta + px * escala, base - py * escala]),
        });
      caneta += letra.avanco * escala;
    }
  });
  return itens;
}
