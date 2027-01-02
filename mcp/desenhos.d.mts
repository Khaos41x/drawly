import type { Pintura } from "./pintura.mjs";
export interface Item {
  tipo: "linha" | "texto" | "elipse" | "retangulo";
  grupo?: string;
  x?: number;
  y?: number;
  largura?: number;
  altura?: number;
  pontos?: [number, number][];
  texto?: string;
  tamanho_fonte?: number;
  cor?: string;
  fundo?: string;
  preenchimento?: "solido";
  espessura?: number;
  rugosidade?: number;
  arredondado?: boolean;
  fonte?: "titulo";
  angulo?: number;
}
export type Medir = (
  textos: { texto: string; tamanho_fonte: number }[],
) => Promise<{ largura: number; altura: number }[]>;
export type Desenhar = (
  elementos: readonly unknown[],
  pedido: Record<string, unknown>,
  medir: Medir,
) => Promise<{
  adicionar: Item[];
  /** Pieces this one takes the place of. */
  apagar?: string[];
  problemas?: string[];
  relatorio: { avisos?: string[] };
}>;
export const desenharTabela: Desenhar;
export const desenharVitrine: Desenhar;
export const desenharCircuito: Desenhar;
export const desenharTecnico: Desenhar;
export const PINOS: string;
export const TIPOS_DE_PECA: string[];
export const TRACOS_TECNICOS: string[];
export function lugarLivre(elementos: readonly unknown[]): {
  x: number;
  y: number;
};
export function itensDaPintura(
  pintura: Pintura,
  lugar: { x: number; y: number; largura: number; inteira?: boolean },
): { itens: Item[]; altura: number };
