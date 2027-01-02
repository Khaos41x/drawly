export interface Pintura {
  largura: number;
  altura: number;
  claridade: number;
  pecas: {
    pontos: [number, number][];
    cor: [number, number, number];
    area: number;
  }[];
}
export interface Foco {
  x: number;
  y: number;
  largura: number;
  altura: number;
}
export function decompor(pedido: {
  base64: string;
  pecas: number;
  claridade?: number;
  foco?: Foco[];
}): Promise<Pintura>;
