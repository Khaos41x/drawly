import type { RealtimeChannel } from "@supabase/supabase-js";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { CloudError, rpc } from "./cloud";
import {
  addCard,
  addColumn,
  editCard,
  moveCard,
  removeCard,
  removeColumn,
  renameColumn,
  type Card,
  type Change,
  type Column,
} from "./kanban";
import {
  allEfforts,
  claudeModels,
  connectKey,
  effortsOf,
  firstModel,
  prettyModel,
  serviceOf,
  services,
  type Effort,
  type Model,
  type Service,
  type ServiceId,
} from "./services";
import { client, friendlyError } from "./supabase";

export type Agent = "claude" | "codex" | "opencode" | "chave";
/** The programs that run on the person's computer. */
export type Local = Exclude<Agent, "chave">;
export const locals: Record<Local, string> = {
  claude: "Claude",
  codex: "Codex",
  opencode: "opencode",
};
const localIds = Object.keys(locals) as Local[];
export const AI_NAME = "Otto";
/** The same words mcp/kanban.mjs uses. */
export type KanbanEdit =
  | ({ acao: "criar"; coluna: string } & Card)
  | ({ acao: "editar"; cartao: string } & Partial<Omit<Card, "id">>)
  | { acao: "mover"; cartao: string; coluna: string }
  | { acao: "apagar"; cartao: string }
  | { acao: "criar_coluna"; id: string; nome: string }
  | { acao: "renomear_coluna"; coluna: string; nome: string }
  | { acao: "apagar_coluna"; coluna: string };
/** The same words mcp/documento.mjs uses; the new blocks take their ids from `id`. */
export type TextEdit = { id: string; bloco: string } & (
  | { acao: "trocar" | "inserir_antes" | "inserir_depois"; texto: string }
  | { acao: "marcar"; feito: boolean }
  | { acao: "apagar" }
);
/** The outline of a piece Otto is still describing. */
export interface Sketch {
  tipo: string;
  ref?: string;
  x?: number;
  y?: number;
  largura?: number;
  altura?: number;
  texto?: string;
  tamanho?: number;
  tamanho_fonte?: number;
  de?: string;
  para?: string;
  pontos?: [number, number][];
}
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
  kanbans: { id?: string; titulo: string; colunas: Column[] }[];
  documento: string;
  blocos?: TextEdit[];
  titulo?: string;
  /** New pieces that go behind everything. */
  fundo?: string[];
  /** Grows with each part that arrives. */
  versao?: number;
  /** Otto is drawing right now, and this is what can already be told. */
  mao?: { esboco: Sketch[] };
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
  atualizado_em?: string;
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
  /** The chat this request belongs to. */
  papo?: string;
  /** What the button said, when a button wrote the request. */
  rotulo?: string;
  servico?: ServiceId;
  modelo?: string;
  esforco?: Effort;
  web?: boolean;
  /** Draw at once: no planning, no reading before. */
  rapido?: boolean;
  vendo?: string;
  repositorio?: string;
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
      case "apagar_coluna":
        return removeColumn(edit.coluna);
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
    proposal.documento ? "escreveu no documento" : "",
    proposal.blocos?.length
      ? `mexeu em ${count(new Set(proposal.blocos.map((edit) => edit.bloco)).size, "trecho", "trechos")} do documento`
      : "",
    proposal.titulo ? "mudou o título" : "",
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
const keyName = (userId: string, service: ServiceId) =>
  `drawly-ia-chave:${userId}${service === "anthropic" ? "" : `:${service}`}`;
const modelsName = (service: ServiceId) => `drawly-ia-modelos:${service}`;
export const readKey = (userId: string, service: ServiceId) =>
  read(keyName(userId, service)) ?? "";
function parse<T>(words: string | null, other: T): T {
  try {
    return words ? (JSON.parse(words) as T) : other;
  } catch {
    return other;
  }
}
const modelsOf = (service: Service) =>
  service.id === "anthropic"
    ? claudeModels
    : parse<Model[]>(read(modelsName(service.id)), []);
/** What the person picked; what is missing takes the first that works. */
export interface Choice {
  agent?: Agent;
  service?: ServiceId;
  /** By plan or service, so that each one remembers its own. */
  models?: Record<string, string>;
  effort?: Effort;
  /** Several cursors draw at the same time, and he thinks less before it. */
  fast?: boolean;
}
const choiceKey = "drawly-ia-escolha";
export function useAiSettings(userId: string) {
  const picked = useSyncExternalStore(follow, () => read(choiceKey));
  const old = useSyncExternalStore(follow, () => read("drawly-ia-agente"));
  const ask = useSyncExternalStore(follow, () => read("drawly-ia-perguntar"));
  const keys = useSyncExternalStore(follow, () =>
    services
      .filter((service) => readKey(userId, service.id))
      .map((service) => service.id)
      .join(),
  );
  const choice = useMemo<Choice>(
    () =>
      parse<Choice>(picked, {
        agent: old === "codex" || old === "chave" ? old : undefined,
      }),
    [picked, old],
  );
  const connected = useMemo(
    () => (keys ? (keys.split(",") as ServiceId[]) : []),
    [keys],
  );
  const choose = (next: Choice) =>
    write(choiceKey, JSON.stringify({ ...choice, ...next }));
  return {
    choice,
    choose,
    /** Services with a key in this browser. */
    connected,
    hasKey: connected.length > 0,
    /** Ask before changing the board, instead of working on it live. */
    ask: ask === "sim",
    setAsk: (on: boolean) => write("drawly-ia-perguntar", on ? "sim" : null),
    connect: async (service: Service, key: string) => {
      const models = await connectKey(service, key);
      write(keyName(userId, service.id), key);
      if (service.id !== "anthropic")
        write(modelsName(service.id), JSON.stringify(models));
      choose({ agent: "chave", service: service.id });
    },
    disconnect: (service: ServiceId) => {
      write(keyName(userId, service), null);
      write(modelsName(service), null);
    },
  };
}

// ---------- One line to this person's computers, open while the page is.
export interface Computer {
  computador: string;
  agentes: Agent[];
  /** Public key of the notices this computer sends. */
  aviso?: string;
  /** Older versions of the program do not choose a model nor search. */
  web?: boolean;
  modelos?: Partial<
    Record<"codex" | "opencode", (Model & { esforcos?: Effort[] })[]>
  >;
}
type News = { id: string; count: number };
type Link = { computers: Computer[]; news: News };
let link: Link = { computers: [], news: { id: "", count: 0 } };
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
  link = { computers: [], news: { id: "", count: 0 } };
  channel
    .on("broadcast", { event: "pedido" }, ({ payload }) =>
      setLink({
        news: { id: String(payload?.id ?? ""), count: link.news.count + 1 },
      }),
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
        if (status === "SUBSCRIBED")
          setLink({ news: { id: "", count: link.news.count + 1 } });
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
/** Who thinks now: what was picked, or whatever is connected. */
export interface Who {
  agent: Agent;
  service?: Service;
  online: boolean;
  /** "Claude", "Codex", "Gemini"… */
  name: string;
  where: string;
  model: string;
  models: Model[];
  effort?: Effort;
  efforts: Effort[];
  web: boolean;
  /** The program on the computer is from before the choice of models. */
  outdated: boolean;
}
/** Fast thinks as little as the model can. */
const effortOf = ({ effort, fast }: Choice, efforts: Effort[]) =>
  [fast ? ("low" as const) : undefined, effort].find(
    (item): item is Effort => !!item && efforts.includes(item),
  );
export function whoAnswers(
  choice: Choice,
  connected: ServiceId[],
  computers: Computer[],
): Who {
  const here = new Set(computers.flatMap((item) => item.agentes));
  const wanted = choice.agent ?? "claude";
  const agent: Agent =
    wanted === "chave"
      ? connected.length
        ? "chave"
        : (localIds.find((item) => here.has(item)) ?? "claude")
      : here.has(wanted)
        ? wanted
        : (localIds.find((item) => here.has(item)) ??
          (connected.length ? "chave" : wanted));
  if (agent === "chave") {
    const service = serviceOf(
      connected.includes(choice.service!) ? choice.service : connected[0],
    );
    const models = modelsOf(service);
    const picked = choice.models?.[service.id];
    const model =
      models.find((item) => item.id === picked)?.id ??
      firstModel(models, service.preferidos);
    const efforts = effortsOf(model, service.esforcos);
    return {
      agent,
      service,
      online: true,
      name: service.nome,
      where: "com a sua chave",
      model,
      models,
      efforts,
      effort: effortOf(choice, efforts),
      web: service.web,
      outdated: false,
    };
  }
  const computer = computers.find((item) => item.agentes.includes(agent));
  const models =
    agent === "claude" ? claudeModels : (computer?.modelos?.[agent] ?? []);
  const model =
    models.find((item) => item.id === choice.models?.[agent])?.id ??
    firstModel(models, agent === "codex" ? [/-luna$/] : []);
  const efforts =
    agent === "claude"
      ? effortsOf(model, allEfforts)
      : (computer?.modelos?.[agent]?.find((item) => item.id === model)
          ?.esforcos ?? []);
  return {
    agent,
    online: !!computer,
    name: locals[agent],
    where: computer ? "no computador" : "computador desligado",
    model,
    models,
    efforts,
    effort: effortOf(choice, efforts),
    web: !computer || !!computer.web,
    outdated: !!computer && !computer.web,
  };
}
/** The pictures sent in this tab: the cloud forgets them when the work ends. */
export const sentPhotos = new Map<string, string>();
/** "Opus 5.6", the way it was when the request was made. */
export const modelOf = (request: AiRequest) =>
  request.contexto?.modelo
    ? prettyModel(request.contexto.modelo)
    : request.agente === "chave"
      ? serviceOf(request.contexto?.servico).nome
      : locals[request.agente];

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

const kept = [
  "papo",
  "rotulo",
  "servico",
  "modelo",
  "esforco",
  "repositorio",
] as const;
const columns = `id,quadro_id,texto,agente,situacao,passos,resposta,criado_em,atualizado_em,versao:proposta->versao,${kept
  .map((key) => `${key}:contexto->${key}`)
  .join()}`;
type Row = Omit<AiRequest, "proposta"> &
  AiContext & { atualizado_em: string; versao: number | null };
const shape = (row: Row): AiRequest => ({
  ...row,
  proposta: null,
  contexto: Object.fromEntries(
    kept.flatMap((key) => (row[key] ? [[key, row[key]]] : [])),
  ),
});
export const chatOf = (request: AiRequest) =>
  request.contexto?.papo ?? request.id;

/** The proposal can be large: it only comes when it is another one. */
async function withProposals(rows: Row[], known: AiRequest[]) {
  const wanted = rows.filter(
    (row) =>
      row.situacao === "proposta" ||
      (row.situacao === "fazendo" && row.versao !== null),
  );
  const old = new Map(known.map((item) => [item.id, item.proposta]));
  const kept = (row: Row) => {
    const mine = old.get(row.id);
    return mine && mine.versao === (row.versao ?? undefined) ? mine : null;
  };
  const missing = wanted.filter((row) => !kept(row)).map((row) => row.id);
  const fresh = new Map<string, Proposal | null>();
  if (missing.length) {
    const { data, error } = await client()
      .from("pedidos_ia")
      .select("id,proposta")
      .in("id", missing);
    if (error) throw new CloudError(error);
    for (const row of data) fresh.set(row.id, row.proposta as Proposal | null);
  }
  const has = new Set(wanted.map((row) => row.id));
  return rows.map((row) => ({
    ...shape(row),
    proposta: has.has(row.id) ? (kept(row) ?? fresh.get(row.id) ?? null) : null,
  }));
}

export function useAiRequests(board: string, news: News) {
  const [requests, setRequests] = useState<AiRequest[]>([]);
  const [error, setError] = useState("");
  const known = useRef<AiRequest[]>([]);
  // One at a time: an answer that comes late must not undo a newer one.
  const line = useRef(Promise.resolve());
  const reload = useCallback(
    (id?: string) => {
      const read = async () => {
        const from = client().from("pedidos_ia").select(columns);
        const { data, error: failure } = await (id
          ? from.eq("id", id)
          : from
              .eq("quadro_id", board)
              .order("criado_em", { ascending: false })
              .limit(100));
        if (failure) throw new CloudError(failure);
        const rows = await withProposals(
          (data as unknown as Row[]).filter((row) => row.quadro_id === board),
          known.current,
        );
        known.current = (
          id
            ? [...known.current.filter((item) => item.id !== id), ...rows]
            : rows
        ).toSorted((a, b) => a.criado_em.localeCompare(b.criado_em));
        setError("");
        setRequests(known.current);
      };
      line.current = line.current
        .then(read)
        .catch((cause: unknown) => setError(friendlyError(cause)));
      return line.current;
    },
    [board],
  );
  // While Otto writes, each notice brings only the request that changed.
  useEffect(() => {
    void Promise.resolve().then(() => reload(news.id || undefined));
  }, [reload, news]);
  return { requests, error, reload };
}

/** One line of the history. */
export interface Chat {
  papo: string;
  quadro: string;
  titulo: string;
  quando: string;
}
export async function listChats(): Promise<Chat[]> {
  const { data, error } = await client()
    .from("pedidos_ia")
    .select(
      "id,quadro_id,texto,criado_em,papo:contexto->papo,rotulo:contexto->rotulo",
    )
    .order("criado_em", { ascending: false })
    .limit(1000);
  if (error) throw new CloudError(error);
  const chats = new Map<string, Chat>();
  for (const row of data as unknown as (AiRequest & AiContext)[]) {
    const papo = row.papo ?? row.id;
    const known = chats.get(papo);
    // The first thing asked names the chat.
    if (known) known.titulo = row.rotulo ?? row.texto;
    else
      chats.set(papo, {
        papo,
        quadro: row.quadro_id,
        titulo: row.rotulo ?? row.texto,
        quando: row.criado_em,
      });
  }
  return [...chats.values()];
}
export const removeChat = (papo: string) =>
  rpc("drawly_ia_apagar_conversa", { p_papo: papo });
// Opening a chat of another board: the board picks it up when it arrives.
const nextChat = "drawly-ia-abrir";
export const leaveChat = (papo: string) => {
  try {
    sessionStorage.setItem(nextChat, papo);
  } catch {
    /* The board opens without the chat. */
  }
};
export const pickChat = () => {
  try {
    const papo = sessionStorage.getItem(nextChat);
    sessionStorage.removeItem(nextChat);
    return papo;
  } catch {
    return null;
  }
};
