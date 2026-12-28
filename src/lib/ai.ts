import type { RealtimeChannel } from "@supabase/supabase-js";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { CloudError, rpc } from "./cloud";
import {
  addCard,
  addColumn,
  editCard,
  moveCard,
  removeCard,
  renameColumn,
  type Card,
  type Change,
  type Column,
} from "./kanban";
import { client, friendlyError } from "./supabase";

export type Agent = "claude" | "codex" | "chave";
export const agentNames: Record<Agent, string> = {
  claude: "Claude Code",
  codex: "Codex",
  chave: "Claude, com a sua chave",
};
/** The same words mcp/kanban.mjs uses. */
export type KanbanEdit =
  | ({ acao: "criar"; coluna: string } & Card)
  | ({ acao: "editar"; cartao: string } & Partial<Omit<Card, "id">>)
  | { acao: "mover"; cartao: string; coluna: string }
  | { acao: "apagar"; cartao: string }
  | { acao: "criar_coluna"; id: string; nome: string }
  | { acao: "renomear_coluna"; coluna: string; nome: string };
/** Outlines go from 0 to 1 across the photo, from the front object to the back. */
export interface Cut {
  foto: string;
  objetos: { nome: string; contorno: [number, number][] }[];
}
export interface Proposal {
  adicionar: ExcalidrawElement[];
  /** `antes` is the piece as the AI saw it. */
  mudar: { antes: ExcalidrawElement; elemento: ExcalidrawElement }[];
  apagar: string[];
  /** The pieces to erase as the AI saw them: who edited one keeps it. */
  apagados?: ExcalidrawElement[];
  kanban: { kanban: string; titulo: string; mudancas: KanbanEdit[] }[];
  kanbans: { titulo: string; colunas: Column[] }[];
  documento: string;
  camadas?: Cut;
}
export interface AiRequest {
  id: string;
  quadro_id: string;
  texto: string;
  agente: Agent;
  situacao: "fila" | "fazendo" | "proposta" | "feito" | "erro" | "cancelado";
  passos: string[];
  resposta: string;
  proposta: Proposal | null;
  contexto?: AiContext;
  criado_em: string;
}
/** The face of the AI: how the last request is going. */
export function moodOf(requests: AiRequest[]) {
  const last = requests.at(-1)?.situacao;
  if (last === "fila") return "pensando";
  if (last === "fazendo") return "desenhando";
  if (last === "proposta") return "pronta";
  return last === "erro" ? "erro" : "parada";
}
export interface AiContext {
  selecionados?: string[];
  conversa?: { pedido: string; resposta: string }[];
  /** JPEG in base64: a sheet of paper to turn into pieces. */
  foto?: string;
  /** The picture of the board that `foto` shows, to be taken apart. */
  camadas?: string;
  /** Where to tell this phone that it is ready. */
  aviso?: PushSubscriptionJSON;
  visivel?: { x: number; y: number; largura: number; altura: number };
}

export const kanbanChange = (edits: KanbanEdit[]): Change => {
  const steps = edits.map((edit): Change => {
    switch (edit.acao) {
      case "criar": {
        const { id, titulo, descricao, prazo, pessoa, cor, quadro } = edit;
        return addCard(edit.coluna, {
          id,
          titulo,
          descricao,
          prazo,
          pessoa,
          cor,
          quadro,
        });
      }
      case "editar": {
        const patch: Partial<Card> & { acao?: string; cartao?: string } = {
          ...edit,
        };
        delete patch.acao;
        delete patch.cartao;
        return editCard(edit.cartao, patch);
      }
      case "mover":
        return moveCard(edit.cartao, edit.coluna, null);
      case "apagar":
        return removeCard(edit.cartao);
      case "criar_coluna":
        return addColumn({ id: edit.id, nome: edit.nome, cartoes: [] });
      case "renomear_coluna":
        return renameColumn(edit.coluna, edit.nome);
    }
  });
  return (state) => steps.reduce((value, step) => step(value), state);
};

const isLabel = (element: ExcalidrawElement) =>
  element.type === "text" && !!element.containerId;
const count = (total: number, one: string, many: string) =>
  total ? `${total} ${total === 1 ? one : many}` : "";
export function join(parts: string[]) {
  const list = parts.filter(Boolean);
  return list.length > 1
    ? `${list.slice(0, -1).join(", ")} e ${list.at(-1)}`
    : (list[0] ?? "");
}
/** A piece only counts as changed when something the eye sees changed. */
export const seen = (
  { elemento }: Proposal["mudar"][number],
  current: ExcalidrawElement | undefined,
) =>
  !current ||
  (
    ["x", "y", "width", "height", "strokeColor", "backgroundColor"] as const
  ).some((key) => elemento[key] !== current[key]) ||
  (elemento.type === "text" &&
    current.type === "text" &&
    elemento.text !== current.text);
/** "1 peça e 1 seta", "2 cartões", "texto no documento" */
export function describe(
  proposal: Proposal,
  current: ReadonlyMap<string, ExcalidrawElement> = new Map(),
) {
  const added = proposal.adicionar.filter((element) => !isLabel(element));
  // Pieces drawn as one group, such as a box with its icon, count once.
  const pieces = new Set(
    added
      .filter((element) => element.type !== "arrow")
      .map((element) => element.groupIds.at(-1) ?? element.id),
  ).size;
  const arrows = added.filter((element) => element.type === "arrow").length;
  const removed = new Set(proposal.apagar);
  const gone = proposal.apagar.filter((id) => {
    const element = current.get(id);
    return !(
      element?.type === "text" &&
      element.containerId &&
      removed.has(element.containerId)
    );
  }).length;
  const edits = proposal.kanban.flatMap((item) => item.mudancas);
  const cards =
    edits.filter((edit) => !edit.acao.endsWith("_coluna")).length +
    proposal.kanbans
      .flatMap((kanban) => kanban.colunas)
      .reduce((sum, column) => sum + column.cartoes.length, 0);
  const put = join([
    count(pieces, "peça", "peças"),
    count(arrows, "seta", "setas"),
    count(proposal.kanbans.length, "Kanban", "Kanbans"),
    count(cards, "cartão", "cartões"),
    proposal.documento ? "texto no documento" : "",
  ]);
  const changed = proposal.mudar.filter((change) =>
    seen(change, current.get(change.elemento.id)),
  );
  // Arrows follow the piece they hold on to; that is not news.
  const moved = changed.filter((change) => change.elemento.type !== "arrow");
  const cuts = proposal.camadas?.objetos.length ?? 0;
  return join([
    cuts ? `separou a foto em ${cuts + 1} camadas` : "",
    put && `colocou ${put}`,
    moved.length
      ? `mudou ${count(moved.length, "peça", "peças")}`
      : changed.length
        ? `mudou ${count(changed.length, "seta", "setas")}`
        : "",
    gone ? `tirou ${count(gone, "peça", "peças")}` : "",
  ]);
}

// ---------- What this browser remembers.
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const settingsChanged = new Set<() => void>();
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    throw new Error("Este navegador não deixa guardar a escolha.");
  }
  settingsChanged.forEach((listener) => listener());
};
const follow = (listener: () => void) => {
  settingsChanged.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    settingsChanged.delete(listener);
    window.removeEventListener("storage", listener);
  };
};
// The key never leaves this browser, except to the company that issued it.
const keyName = (userId: string) => `drawly-ia-chave:${userId}`;
export const readKey = (userId: string) => read(keyName(userId)) ?? "";
export function useAiSettings(userId: string) {
  const agent = useSyncExternalStore(follow, () => read("drawly-ia-agente"));
  const ask = useSyncExternalStore(follow, () => read("drawly-ia-perguntar"));
  const hasKey = useSyncExternalStore(follow, () => !!readKey(userId));
  return {
    agent: (agent === "codex" || agent === "chave" ? agent : "claude") as Agent,
    setAgent: (next: Agent) => write("drawly-ia-agente", next),
    /** Ask before changing the board. */
    ask: ask !== "nao",
    setAsk: (on: boolean) => write("drawly-ia-perguntar", on ? null : "nao"),
    hasKey,
    setKey: (key: string | null) => write(keyName(userId), key),
  };
}

// ---------- One line to this person's computers, open while the page is.
export interface Computer {
  computador: string;
  agentes: Agent[];
  /** Public key of the notices this computer sends. */
  aviso?: string;
}
type Link = { computers: Computer[]; news: number };
let link: Link = { computers: [], news: 0 };
let line: { user: string; channel: RealtimeChannel } | null = null;
const linkListeners = new Set<() => void>();
const setLink = (patch: Partial<Link>) => {
  link = { ...link, ...patch };
  linkListeners.forEach((listener) => listener());
};
function openLine(user: string) {
  if (line?.user === user) return;
  if (line) void client().removeChannel(line.channel);
  const channel = client().channel(`drawly-ia:${user}`, {
    config: { private: true, presence: { key: crypto.randomUUID() } },
  });
  line = { user, channel };
  link = { computers: [], news: 0 };
  channel
    .on("broadcast", { event: "pedido" }, () =>
      setLink({ news: link.news + 1 }),
    )
    .on("presence", { event: "sync" }, () =>
      setLink({
        computers: Object.values(channel.presenceState<Computer>())
          .flat()
          .filter((item) => Array.isArray(item.agentes)),
      }),
    );
  void client()
    .realtime.setAuth()
    .then(() =>
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") setLink({ news: link.news + 1 });
        else if (status !== "CLOSED") setLink({ computers: [] });
      }),
    )
    .catch(() => undefined);
}
const followLink = (listener: () => void) => {
  linkListeners.add(listener);
  return () => {
    linkListeners.delete(listener);
  };
};
export function useAiLink(userId: string) {
  const state = useSyncExternalStore(followLink, () => link);
  useEffect(() => openLine(userId), [userId]);
  return state;
}
/** Who answers now: the chosen program, or the key when the computer is off. */
export function whoAnswers(
  agent: Agent,
  hasKey: boolean,
  computers: Computer[],
): { agent: Agent; online: boolean } {
  if (agent === "chave" && hasKey) return { agent, online: true };
  const wanted = agent === "chave" ? "claude" : agent;
  const here = new Set(computers.flatMap((item) => item.agentes));
  if (here.has(wanted)) return { agent: wanted, online: true };
  const other = [...here][0];
  if (other) return { agent: other, online: true };
  return hasKey
    ? { agent: "chave", online: true }
    : { agent: wanted, online: false };
}

// ---------- Requests
export const askAi = (
  board: string,
  text: string,
  agent: Agent,
  context: AiContext,
) =>
  rpc<AiRequest>("drawly_ia_pedir", {
    p_id: crypto.randomUUID(),
    p_quadro: board,
    p_texto: text,
    p_agente: agent,
    p_contexto: context,
  });
export const addNotice = (request: AiRequest, aviso: PushSubscriptionJSON) =>
  rpc<AiRequest>("drawly_ia_pedir", {
    p_id: request.id,
    p_quadro: request.quadro_id,
    p_texto: request.texto,
    p_agente: request.agente,
    p_contexto: { aviso },
  });
export const setRequest = (
  id: string,
  status: AiRequest["situacao"],
  extra: {
    steps?: string[];
    answer?: string;
    proposal?: Proposal | null;
  } = {},
) =>
  rpc<string>("drawly_ia_atualizar", {
    p_id: id,
    p_situacao: status,
    p_passos: extra.steps ?? null,
    p_resposta: extra.answer ?? null,
    p_proposta: extra.proposal ?? null,
  });
export const takeRequest = () =>
  rpc<AiRequest | undefined>("drawly_ia_pegar", { p_agentes: ["chave"] });

export function useAiRequests(board: string, news: number) {
  const [requests, setRequests] = useState<AiRequest[]>([]);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    const { data, error: failure } = await client()
      .from("pedidos_ia")
      .select(
        "id,quadro_id,texto,agente,situacao,passos,resposta,proposta,criado_em",
      )
      .eq("quadro_id", board)
      .order("criado_em", { ascending: false })
      .limit(30);
    if (failure) return setError(friendlyError(new CloudError(failure)));
    setError("");
    setRequests((data as AiRequest[]).toReversed());
  }, [board]);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload, news]);
  return { requests, error, reload };
}
