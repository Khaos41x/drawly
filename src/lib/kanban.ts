import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { CloudError, rpc } from "./cloud";
import { client, friendlyError } from "./supabase";

// On a board, a Kanban is a native embed; the link says which one it shows.
export const kanbanAddress = "https://usedrawly.vercel.app/#kanban=";
export const isKanbanLink = (link: string) =>
  link.startsWith(kanbanAddress) ? true : undefined;
export const kanbanOf = (element: { link?: string | null }) =>
  element.link?.startsWith(kanbanAddress)
    ? element.link.slice(kanbanAddress.length)
    : "";

export interface Card {
  id: string;
  titulo: string;
  descricao?: string;
  pessoa?: string;
  /** yyyy-mm-dd */
  prazo?: string;
  /** Board that explains this card. */
  quadro?: string;
  /** Color of the note. Without it, a plain card. */
  cor?: NoteColor;
}
export const noteColors = {
  amarelo: "Amarelo",
  azul: "Azul",
  rosa: "Rosa",
  verde: "Verde",
};
export type NoteColor = keyof typeof noteColors;
export interface Column {
  id: string;
  nome: string;
  cartoes: Card[];
}
export interface KanbanInfo {
  id: string;
  titulo: string;
  proprietario_id: string;
  quadro_id: string | null;
  pasta_id: string | null;
  atualizado_em: string;
  /** Put away: out of the lists, with everything in it. */
  arquivado?: boolean | null;
}
export const kanbanInfo =
  "id,titulo,proprietario_id,quadro_id,pasta_id,atualizado_em,arquivado:conteudo->arquivado";
export interface Kanban extends KanbanInfo {
  conteudo: { colunas: Column[]; arquivado?: boolean };
  revisao: number;
}
export type State = {
  titulo: string;
  colunas: Column[];
  arquivado?: boolean;
};
/** A pure change, so it can be replayed on top of someone else's. */
export type Change = (state: State) => State;

const columnsOf = (
  state: State,
  id: string,
  next: (column: Column) => Column,
) => ({
  ...state,
  colunas: state.colunas.map((column) =>
    column.id === id ? next(column) : column,
  ),
});
export const rename =
  (titulo: string): Change =>
  (state) => ({ ...state, titulo });
export const putAway =
  (arquivado: boolean): Change =>
  (state) => ({ ...state, arquivado: arquivado || undefined });
export const addCard =
  (column: string, card: Card, at?: number): Change =>
  (state) =>
    columnsOf(state, column, (item) => ({
      ...item,
      cartoes: item.cartoes.some((other) => other.id === card.id)
        ? item.cartoes
        : item.cartoes.toSpliced(at ?? item.cartoes.length, 0, card),
    }));
export const editCard =
  (id: string, patch: Partial<Card>): Change =>
  (state) => ({
    ...state,
    colunas: state.colunas.map((column) => ({
      ...column,
      cartoes: column.cartoes.map((card) =>
        card.id === id ? { ...card, ...patch } : card,
      ),
    })),
  });
export const removeCard =
  (id: string): Change =>
  (state) => ({
    ...state,
    colunas: state.colunas.map((column) => ({
      ...column,
      cartoes: column.cartoes.filter((card) => card.id !== id),
    })),
  });
/** `before` is the card that will come right after, or null for the end. */
export const moveCard =
  (id: string, column: string, before: string | null): Change =>
  (state) => {
    const card = state.colunas
      .flatMap((item) => item.cartoes)
      .find((item) => item.id === id);
    if (
      !card ||
      before === id ||
      !state.colunas.some((item) => item.id === column)
    )
      return state;
    return columnsOf(removeCard(id)(state), column, (item) => {
      const index = item.cartoes.findIndex((other) => other.id === before);
      return {
        ...item,
        cartoes: item.cartoes.toSpliced(
          index < 0 ? item.cartoes.length : index,
          0,
          card,
        ),
      };
    });
  };
export const addColumn =
  (column: Column, at?: number): Change =>
  (state) => ({
    ...state,
    colunas: state.colunas.some((item) => item.id === column.id)
      ? state.colunas
      : state.colunas.toSpliced(at ?? state.colunas.length, 0, column),
  });
export const renameColumn =
  (id: string, nome: string): Change =>
  (state) =>
    columnsOf(state, id, (column) => ({ ...column, nome }));
export const removeColumn =
  (id: string): Change =>
  (state) => ({
    ...state,
    colunas: state.colunas.filter((column) => column.id !== id),
  });
export const moveColumn =
  (id: string, to: number): Change =>
  (state) => {
    const column = state.colunas.find((item) => item.id === id);
    if (!column) return state;
    return {
      ...state,
      colunas: state.colunas
        .filter((item) => item !== column)
        .toSpliced(Math.max(0, to), 0, column),
    };
  };

export const newColumns = (): Column[] =>
  ["A fazer", "Fazendo", "Pronto"].map((nome) => ({
    id: crypto.randomUUID(),
    nome,
    cartoes: [],
  }));
export const createKanban = (
  titulo: string,
  place: { quadro?: string; pasta?: string | null } = {},
  colunas = newColumns(),
  id: string = crypto.randomUUID(),
) =>
  rpc<Kanban>("drawly_kanban_criar", {
    p_id: id,
    p_titulo: titulo,
    p_conteudo: { colunas },
    p_quadro: place.quadro ?? null,
    p_pasta: place.pasta ?? null,
  });
/** Whoever opens the board opens the Kanban too. */
export const bringKanban = (id: string, board: string) =>
  rpc<void>("drawly_kanban_levar", { p_id: id, p_quadro: board });
export const copyKanban = async (info: KanbanInfo) => {
  const kanban = await loadKanban(info.id);
  if (!kanban) throw new Error("Este Kanban não existe mais.");
  return createKanban(
    `${kanban.titulo.slice(0, 190)} (cópia)`,
    { quadro: info.quadro_id ?? undefined, pasta: info.pasta_id },
    kanban.conteudo.colunas.map((column) => ({
      ...column,
      id: crypto.randomUUID(),
      cartoes: column.cartoes.map((card) => ({
        ...card,
        id: crypto.randomUUID(),
      })),
    })),
  );
};
export const moveKanban = (info: KanbanInfo, folder: string | null) =>
  rpc<void>("drawly_kanban_levar", {
    p_id: info.id,
    p_quadro: info.quadro_id,
    p_pasta: folder,
  });
export const deleteKanban = (id: string) =>
  rpc<void>("drawly_kanban_excluir", { p_id: id });
export async function loadKanban(id: string): Promise<Kanban | null> {
  const { data, error } = await client()
    .from("kanbans")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new CloudError(error);
  return data as Kanban | null;
}

const stateOf = (kanban: Kanban): State => ({
  titulo: kanban.titulo,
  ...kanban.conteudo,
});
/** Saves a change, replaying it when someone else saved first. */
export async function saveChange(
  base: Kanban,
  change: Change,
): Promise<Kanban> {
  let kanban = base;
  for (let attempt = 0; ; attempt++) {
    const { titulo, ...conteudo } = change(stateOf(kanban));
    try {
      return await rpc<Kanban>("drawly_kanban_salvar", {
        p_id: kanban.id,
        p_revisao: kanban.revisao,
        p_titulo: titulo.trim() || "Sem título",
        p_conteudo: conteudo,
      });
    } catch (error) {
      if ((error as CloudError).code !== "40001" || attempt >= 5) throw error;
      const fresh = await loadKanban(kanban.id);
      if (!fresh)
        throw new Error("Este Kanban foi excluído.", { cause: error });
      kanban = fresh;
    }
  }
}

// ---------- One live copy per Kanban, shared by every place that shows it.
type Entry = {
  confirmed: Kanban | null;
  waiting: Change[];
  state: { kanban: Kanban | null; loading: boolean; error: string };
  listeners: Set<() => void>;
  channel?: RealtimeChannel;
  busy: boolean;
};
const entries = new Map<string, Entry>();
function publish(
  entry: Entry,
  patch: { loading?: boolean; error?: string } = {},
) {
  const { confirmed } = entry;
  const shown =
    confirmed &&
    (() => {
      const { titulo, ...conteudo } = entry.waiting.reduce(
        (value, change) => change(value),
        stateOf(confirmed),
      );
      return { ...confirmed, titulo, conteudo };
    })();
  entry.state = { ...entry.state, loading: false, ...patch, kanban: shown };
  entry.listeners.forEach((listener) => listener());
}
async function refresh(id: string, entry: Entry) {
  try {
    const fresh = await loadKanban(id);
    if (!fresh || !entry.confirmed || fresh.revisao >= entry.confirmed.revisao)
      entry.confirmed = fresh;
    publish(entry, { error: "" });
  } catch (error) {
    publish(entry, { error: friendlyError(error) });
  }
}
async function flush(entry: Entry) {
  if (entry.busy || !entry.confirmed) return;
  entry.busy = true;
  try {
    while (entry.waiting.length && entry.confirmed) {
      const batch = entry.waiting.slice();
      entry.confirmed = await saveChange(entry.confirmed, (state) =>
        batch.reduce((value, change) => change(value), state),
      );
      entry.waiting = entry.waiting.slice(batch.length);
      publish(entry, { error: "" });
    }
  } catch (error) {
    publish(entry, { error: friendlyError(error) });
    // The change stays on screen and is tried again on the next one or on reconnection.
  } finally {
    entry.busy = false;
  }
}
globalThis.addEventListener?.("online", () =>
  entries.forEach((entry) => void flush(entry)),
);

/** Changes a Kanban from a list, whether or not it is also open. */
export async function changeKanban(id: string, change: Change) {
  const kanban = await loadKanban(id);
  if (!kanban) throw new Error("Este Kanban não existe mais.");
  const saved = await saveChange(kanban, change);
  const entry = entries.get(id);
  if (!entry) return;
  entry.confirmed = saved;
  publish(entry);
}

export function useKanban(id: string) {
  const [, redraw] = useState(0);
  const entry = useRef<Entry | null>(null);
  useEffect(() => {
    let current = entries.get(id);
    if (!current) {
      current = {
        confirmed: null,
        waiting: [],
        state: { kanban: null, loading: true, error: "" },
        listeners: new Set(),
        busy: false,
      };
      entries.set(id, current);
    }
    entry.current = current;
    const item = current;
    const listener = () => redraw((count) => count + 1);
    item.listeners.add(listener);
    listener();
    if (item.listeners.size === 1) {
      void refresh(id, item);
      void client()
        .realtime.setAuth()
        .then(() => {
          if (!item.listeners.size || item.channel) return;
          item.channel = client()
            .channel(`drawly-kanban:${id}`, { config: { private: true } })
            .on("broadcast", { event: "mudou" }, ({ payload }) => {
              if (!(Number(payload?.revisao) <= (item.confirmed?.revisao ?? 0)))
                void refresh(id, item);
            });
          item.channel.subscribe((status) => {
            if (status === "SUBSCRIBED") void refresh(id, item);
          });
        });
    }
    return () => {
      item.listeners.delete(listener);
      if (item.listeners.size) return;
      if (item.channel) void client().removeChannel(item.channel);
      item.channel = undefined;
      if (!item.waiting.length) entries.delete(id);
    };
  }, [id]);
  const apply = useCallback((change: Change) => {
    const item = entry.current;
    if (!item) return;
    item.waiting = [...item.waiting, change];
    publish(item);
    void flush(item);
  }, []);
  const state = entries.get(id)?.state;
  return {
    kanban: state?.kanban ?? null,
    loading: state?.loading ?? true,
    error: state?.error ?? "",
    apply,
  };
}
