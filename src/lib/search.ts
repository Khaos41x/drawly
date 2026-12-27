import { CloudError } from "./cloud";
import { client } from "./supabase";

export interface Found {
  tipo: "quadro" | "documento" | "kanban" | "comentario";
  quadro_id: string | null;
  /** The board, the Kanban or the conversation. */
  alvo: string;
  titulo: string;
  trecho: string;
}
/** Where to land inside a board that is about to open. */
export type Target =
  { kind: "text" | "document"; term: string } | { kind: "comment"; id: string };

export async function search(term: string): Promise<Found[]> {
  const { data, error } = await client().rpc("drawly_buscar", {
    p_termo: term,
  });
  if (error) throw new CloudError(error);
  return data as Found[];
}
export const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");

/** Splits a text around the first match, ignoring accents and capitals. */
export function highlight(
  text: string,
  term: string,
): [string, string, string] {
  // One letter in, one letter out, so positions still match the original.
  const flat = [...text].map((char) => fold(char)[0] ?? char).join("");
  const wanted = fold(term.trim());
  const index = wanted ? flat.indexOf(wanted) : -1;
  if (index < 0) return [text, "", ""];
  const letters = [...text];
  const end = index + [...wanted].length;
  return [
    letters.slice(0, index).join(""),
    letters.slice(index, end).join(""),
    letters.slice(end).join(""),
  ];
}
