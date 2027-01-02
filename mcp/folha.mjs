import { equilibrar, lugarLivre } from "./composicao.mjs";
import { fiel } from "./cores.mjs";
import { AZUL, marcar } from "./marcas.mjs";

/** O que todo desenho do Drawly tem em comum. */
export const TINTA = "#1e1e1e";
export const CINZA = "#6e6e73";
export const FIO = "#c7c7cc";
export const AZUL_CLARO = "#dfe8ff";
export { AZUL };
export const arredondar = (v) => Math.round(v * 10) / 10;

/** Título grande, risco azul embaixo da última palavra e meia frase em cinza. Devolve onde o desenho começa. */
export async function cabecalho(elementos, { titulo, subtitulo, x, y }, medir, { tamanho = 56, folga = 70 } = {}) {
  const base = lugarLivre(elementos);
  const [tx, ty] = [x ?? base.x, y ?? base.y];
  if (!titulo) return { x: tx, y: ty, largura: 0, pecas: [] };
  const apoio = subtitulo && equilibrar(subtitulo, 620, 24);
  const [grande, pequeno] = await medir([{ texto: titulo, tamanho_fonte: tamanho }, { texto: apoio || " ", tamanho_fonte: 24 }]);
  const risco = Math.min(280, Math.max(110, grande.largura * (titulo.split(" ").at(-1).length / titulo.length)));
  const pecas = [
    { tipo: "texto", x: tx, y: ty, texto: titulo, tamanho_fonte: tamanho },
    ...marcar({ marca: "sublinhado", x: tx + grande.largura - risco, y: ty + grande.altura - 6, largura: risco, altura: risco * 0.2, espessura: 6 }, "titulo"),
  ];
  let fim = ty + grande.altura + 30;
  if (apoio) {
    pecas.push({ tipo: "texto", x: tx, y: fim + 14, texto: apoio, tamanho_fonte: 24, cor: CINZA });
    fim += 14 + pequeno.altura;
  }
  return { x: tx, y: fim + folga, largura: Math.max(grande.largura, apoio ? pequeno.largura : 0), pecas };
}

/** As peças de cor de uma foto, com a base na cor média que fecha as frestas entre elas. */
export function itensDaPintura(pintura, { x, y, largura, inteira = true }) {
  const escala = largura / pintura.largura;
  const [l, a] = [pintura.largura, pintura.altura];
  const coberto = pintura.pecas.reduce((soma, p) => soma + p.area, 0);
  const media = [0, 1, 2].map((c) => pintura.pecas.reduce((soma, p) => soma + p.cor[c] * p.area, 0) / coberto);
  // Imagem vazada ou recortada fica sem base: ela taparia o que é vazio.
  const base = inteira && coberto > l * a * 0.9 ? [{ pontos: [[1, 1], [l - 1, 1], [l - 1, a - 1], [1, a - 1], [1, 1]], cor: media }] : [];
  const itens = [...base, ...pintura.pecas].map(({ pontos, cor }) => ({
    tipo: "linha",
    grupo: "pintura",
    pontos: pontos.map(([px, py]) => [arredondar(x + px * escala), arredondar(y + py * escala)]),
    cor: fiel(cor),
    fundo: fiel(cor),
    preenchimento: "solido",
    espessura: Math.max(0.5, escala * 1.2),
    rugosidade: 0,
  }));
  return { itens, altura: Math.round(a * escala) };
}
