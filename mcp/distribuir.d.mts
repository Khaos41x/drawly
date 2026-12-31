type No = { id: string; largura: number; altura: number; grupo?: string };
type Ligacao = { de: string; para: string; largura?: number; altura?: number };
export function distribuir(
  nos: No[],
  ligacoes: Ligacao[],
  direcao?: "direita" | "baixo",
): {
  lugares: Map<string, { x: number; y: number }>;
  caminhos: [number, number][][];
};
export function corta(
  a: [number, number],
  b: [number, number],
  caixa: { x: number; y: number; largura: number; altura: number },
  folga?: number,
): boolean;
