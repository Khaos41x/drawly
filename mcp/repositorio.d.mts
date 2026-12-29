export function dependencias(
  caminho: string,
  texto: string,
): [string, string, string][];
export function vulnerabilidades(
  pacotes: [string, string, string][],
  buscar?: typeof fetch,
): Promise<unknown>;
export function leitor(
  pegar: <T>(caminho: string, cru?: boolean) => Promise<T>,
  repositorio: string,
  buscar?: typeof fetch,
): {
  resumo(): Promise<unknown>;
  arquivos(caminhos: string[]): Promise<unknown>;
  falhas(): Promise<unknown>;
};
