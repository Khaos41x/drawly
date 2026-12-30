export interface Bloco {
  id: string;
  type: string;
  props: Record<string, unknown>;
  content?: unknown;
  children: Bloco[];
}
export function blocosDe(markdown: string, prefixo?: string): Bloco[];
export function trocaDe(blocos: Bloco[]): {
  primeiro: Omit<Bloco, "children">;
  resto: Bloco[];
};
