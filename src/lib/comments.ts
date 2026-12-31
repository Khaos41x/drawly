import { useCallback, useEffect, useRef, useState } from "react";
import { CloudError } from "./cloud";
import { client, friendlyError } from "./supabase";

/** Where a conversation is pinned: a point of the board or a piece of the document. */
export type Anchor =
  | {
      x: number;
      y: number;
      /** Piece it follows, and the distance from its corner. */
      elemento?: string;
      dx?: number;
      dy?: number;
    }
  | {
      bloco: string;
      /** The words as they were; shown in the panel, and the way back to them
       *  when the marks below no longer find the text. */
      trecho: string;
      /** First and last letter in the shared text: they move along with it. */
      de?: string;
      ate?: string;
      /** Born from an @ in the text: it warns the person, and only becomes a
       *  conversation of the board when someone answers. */
      citacao?: true;
    };
export interface Comment {
  id: string;
  pai_id: string | null;
  autor_id: string;
  autor: string;
  texto: string;
  ancora: Anchor | null;
  criado_em: string;
  editado_em: string | null;
  resolvido_em: string | null;
  novo: boolean;
  para_mim: boolean;
}
export interface Thread extends Comment {
  respostas: Comment[];
}
export interface InboxItem {
  id: string;
  conversa: string;
  quadro_id: string;
  quadro: string;
  autor_id: string;
  autor: string;
  texto: string;
  criado_em: string;
  novo: boolean;
  resolvido: boolean;
}
async function call<T>(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await client().rpc(name, args);
  if (error) throw new CloudError(error);
  return data as T;
}

/** Mentions are written as @[Name](id) and shown as @Name. */
export const mention = (person: { id: string; nome: string }) =>
  `@[${person.nome.replace(/[[\]()]/g, "")}](${person.id})`;
/** Turns the typed @Name of someone here into a mention. */
export const withMentions = (
  text: string,
  people: { id: string; nome: string }[],
) =>
  people
    .toSorted((a, b) => b.nome.length - a.nome.length)
    .reduce(
      (value, person) => value.replaceAll(`@${person.nome}`, mention(person)),
      text,
    );
const mentionPattern = /@\[([^\]]+)\]\(([0-9a-f-]{36})\)/g;
export const mentioned = (text: string) => [
  ...new Set([...text.matchAll(mentionPattern)].map((match) => match[2])),
];
export const plain = (text: string) => text.replace(mentionPattern, "@$1");
export function pieces(text: string): { text: string; person?: string }[] {
  const found: { text: string; person?: string }[] = [];
  let end = 0;
  for (const match of text.matchAll(mentionPattern)) {
    if (match.index > end) found.push({ text: text.slice(end, match.index) });
    found.push({ text: `@${match[1]}`, person: match[2] });
    end = match.index + match[0].length;
  }
  if (end < text.length) found.push({ text: text.slice(end) });
  return found;
}
export const threadsOf = (comments: Comment[]): Thread[] =>
  comments
    .filter((item) => !item.pai_id)
    .map((item) => ({
      ...item,
      respostas: comments.filter((other) => other.pai_id === item.id),
    }));

export const isConversation = ({ ancora, respostas }: Thread) =>
  !(ancora && "citacao" in ancora) || respostas.length > 0;

export const addComment = (
  board: string,
  text: string,
  place: { parent?: string; anchor?: Anchor },
) =>
  call<string>("drawly_comentar", {
    p_id: crypto.randomUUID(),
    p_quadro: board,
    p_texto: text,
    p_pai: place.parent ?? null,
    p_ancora: place.anchor ?? null,
    p_mencoes: mentioned(text),
  });
export const editComment = (id: string, text: string) =>
  call<void>("drawly_comentario_editar", { p_id: id, p_texto: text });
export const resolveComment = (id: string, resolved: boolean) =>
  call<void>("drawly_comentario_resolver", { p_id: id, p_resolvido: resolved });
export const deleteComment = (id: string) =>
  call<void>("drawly_comentario_excluir", { p_id: id });
export const readThread = (id: string) =>
  call<void>("drawly_mencoes_ler", { p_conversa: id });

/** `version` changes when the board's room announces news. */
export function useComments(board: string, version: number) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [error, setError] = useState("");
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const data = await call<Comment[]>("drawly_comentarios", {
        p_quadro: board,
      });
      if (request !== latest.current) return;
      setComments(data);
      setError("");
    } catch (cause) {
      if (request === latest.current) setError(friendlyError(cause));
    }
  }, [board]);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload, version]);
  return { comments, error, reload };
}
/** Comments that mention this person or answer their conversations. */
export function useInbox(version: number) {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      setItems(await call<InboxItem[]>("drawly_meus_comentarios"));
      setError("");
    } catch (cause) {
      setError(friendlyError(cause));
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload, version]);
  return { items, error, reload };
}
