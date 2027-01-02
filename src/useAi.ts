import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addNotice,
  askAi,
  describe,
  readKey,
  sentPhotos,
  setRequest,
  takeRequest,
  useAiLink,
  useAiRequests,
  useAiSettings,
  whoAnswers,
  chatOf,
  pickChat,
  type AiContext,
  type AiRequest,
  type Computer,
  type Proposal,
} from "./lib/ai";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { proposalFrom, type OpenKanban } from "./lib/aiScene";
import { askToNotify, noticeAddress } from "./lib/notice";
import { client, friendlyError } from "./lib/supabase";
import { get } from "./lib/github";
import { serviceOf } from "./lib/services";
import type { Tool, Ways } from "./lib/aiKey";
import type { Studio } from "./studioContext";
import { useLive } from "./useLive";

const nothing: Proposal = {
  adicionar: [],
  mudar: [],
  apagar: [],
  kanban: [],
  kanbans: [],
  documento: "",
};
async function notice(computers: Computer[]) {
  const key = computers.find((item) => item.aviso)?.aviso;
  const aviso = key && (await noticeAddress(key).catch(() => null));
  return aviso ? { aviso } : {};
}

/** The code of the linked repository, read with the key of this browser. */
async function codeTool(repo: string, onStep: (step: string) => void) {
  const { leitor } = await import("../mcp/repositorio.mjs");
  const code = leitor(get, repo);
  const tool: Tool = {
    name: "ler_github",
    description:
      "Lê o repositório ligado ao quadro. Assunto resumo: arquivos, LEIAME, configurações, issues, pedidos de mudança e commits. Assunto arquivos: o conteúdo dos caminhos pedidos, até 12. Assunto vulnerabilidades: confere as versões das dependências em uma base pública.",
    schema: {
      type: "object",
      properties: {
        assunto: {
          type: "string",
          enum: ["resumo", "arquivos", "vulnerabilidades"],
        },
        caminhos: { type: "array", items: { type: "string" } },
      },
      required: ["assunto", "caminhos"],
      additionalProperties: false,
    },
    run: async ({ assunto, caminhos }) => {
      const paths = Array.isArray(caminhos) ? caminhos.map(String) : [];
      if (assunto === "vulnerabilidades") {
        onStep("Conferiu as dependências");
        return code.falhas();
      }
      if (paths.length) {
        onStep(
          paths.length > 1
            ? `Leu ${Math.min(12, paths.length)} arquivos do código`
            : `Leu ${paths[0].slice(0, 70)}`,
        );
        return code.arquivos(paths);
      }
      onStep("Leu o repositório");
      return code.resumo();
    },
  };
  return tool;
}
/** A chat goes on for half a day; after that the panel starts clean. */
const fresh = 12 * 3600_000;
/** What was asked in this tab: a reload goes on with it. */
const mineKey = "drawly-ia-meus";
const readMine = () => {
  try {
    return new Set<string>(JSON.parse(sessionStorage.getItem(mineKey) ?? "[]"));
  } catch {
    return new Set<string>();
  }
};

/** Everything the board needs to talk to the AI of this person. */
export function useAi({
  board,
  userId,
  api,
  mode,
  repo,
  addToDocument,
  show,
  rename,
  asks,
}: Pick<Studio, "board" | "userId" | "api" | "mode"> & {
  repo: string | null;
  addToDocument: (markdown: string) => void;
  show: (part: "documento" | "quadro") => void;
  rename?: (title: string) => void;
  /** This screen decides with its own buttons. */
  asks: boolean;
}) {
  const link = useAiLink(userId);
  const settings = useAiSettings(userId);
  const askFirst = settings.ask || asks;
  const { requests, error, reload } = useAiRequests(board.id, link.news);
  const [problem, setProblem] = useState("");
  const [deciding, setDeciding] = useState(false);
  const who = whoAnswers(settings.choice, settings.connected, link.computers);
  const [picked, setPicked] = useState(pickChat);
  const [opened] = useState(() => ({
    chat: crypto.randomUUID() as string,
    since: Date.now() - fresh,
  }));
  const last = requests.at(-1);
  const chat =
    picked ??
    (last && Date.parse(last.criado_em) > opened.since
      ? chatOf(last)
      : opened.chat);
  /** What the key is writing now; the computer sends its words by the cloud. */
  const [live, setLive] = useState<Pick<
    AiRequest,
    "id" | "resposta" | "passos"
  > | null>(null);
  const working = useRef<AbortController | null>(null);
  const [mine, setMine] = useState(readMine);
  /** The search is on; turning it off is only for this chat. */
  const [offline, setOffline] = useState("");
  const web = who.web && offline !== chat;
  const title = useRef(board.titulo);
  useEffect(() => {
    title.current = board.titulo;
  });
  const player = useLive({
    api,
    board: board.id,
    title: board.titulo,
    fast: !!settings.choice.fast,
    show,
    rename,
  });

  /** With the own key, this page does the work the computer would do. */
  const work = useCallback(async () => {
    if (working.current || !api) return;
    const control = new AbortController();
    working.current = control;
    try {
      for (;;) {
        const request = await takeRequest();
        if (!request?.id) return;
        const { askWithKey, cutWithKey, keyError } =
          await import("./lib/aiKey");
        try {
          if (request.quadro_id !== board.id)
            throw new Error("O quadro foi fechado antes da resposta.");
          const {
            foto,
            camadas,
            servico,
            modelo,
            esforco,
            web,
            rapido,
            repositorio,
          } = request.contexto ?? {};
          const service = serviceOf(servico);
          const steps: string[] = [];
          let words = "";
          const show = () =>
            setLive({ id: request.id, resposta: words, passos: [...steps] });
          show();
          const ways: Ways = {
            service,
            key: readKey(userId, service.id),
            model: modelo ?? "claude-haiku-5-5",
            effort: esforco,
            web: !!web && service.web,
            fast: !!rapido,
            signal: control.signal,
            onText: (text) => {
              words = text;
              show();
            },
            onStep: (step) => {
              if (steps.at(-1) !== step) steps.push(step);
              // What came before a tool was only thinking out loud.
              words = "";
              show();
            },
          };
          if (!ways.key)
            throw new Error("A chave usada nesta conversa não está mais aqui.");
          const elements = api.getSceneElementsIncludingDeleted();
          const shown = new Set(
            elements
              .filter((element) => !element.isDeleted)
              .map((element) => element.customData?.kanban as string),
          );
          const [kanbans, text] = await Promise.all([
            client().from("kanbans").select("id,titulo,quadro_id,conteudo"),
            client()
              .from("documentos")
              .select("texto")
              .eq("quadro_id", board.id)
              .maybeSingle(),
          ]);
          const open: OpenKanban[] = (kanbans.data ?? [])
            .filter((item) => item.quadro_id === board.id || shown.has(item.id))
            .map((item) => ({
              id: item.id,
              titulo: item.titulo,
              colunas: item.conteudo.colunas,
            }));
          if (foto && camadas) {
            const objetos = await cutWithKey(ways, foto);
            await setRequest(
              request.id,
              objetos.length ? "proposta" : "feito",
              {
                answer: objetos.length
                  ? "Cada objeto virou uma camada."
                  : "Não achei objetos para separar nesta foto.",
                steps: ["Olhou a foto"],
                proposal: objetos.length
                  ? { ...nothing, camadas: { foto: camadas, objetos } }
                  : null,
              },
            );
            continue;
          }
          const ready = new Map<string, ExcalidrawElement[]>();
          const gone = new Map<string, string[]>();
          const { drawingTools } = await import("./lib/aiDrawings");
          const draft = await askWithKey(
            ways,
            request,
            elements,
            open,
            text.data?.texto ?? "",
            [
              ...drawingTools(elements, ready, ways.onStep, foto, gone),
              ...(repositorio
                ? [await codeTool(repositorio, ways.onStep)]
                : []),
            ],
            title.current,
          );
          draft.prontos = [...ready.values()].flat();
          draft.apagar = [
            ...new Set([...draft.apagar, ...[...gone.values()].flat()]),
          ];
          const proposal = await proposalFrom(draft, elements, open);
          const changes = describe(
            proposal,
            new Map(elements.map((element) => [element.id, element])),
          );
          await setRequest(request.id, changes ? "proposta" : "feito", {
            answer: draft.resposta || "Pronto.",
            steps,
            proposal: changes ? proposal : null,
          });
        } catch (cause) {
          await setRequest(request.id, "erro", { answer: keyError(cause) });
        } finally {
          setLive(null);
        }
      }
    } catch (cause) {
      setProblem(friendlyError(cause));
    } finally {
      working.current = null;
    }
  }, [api, board.id, userId]);
  useEffect(() => () => working.current?.abort(), []);

  const ask = useCallback(
    async (text: string, selected: string[] = [], extra?: AiContext) => {
      setProblem("");
      const state = api?.getAppState();
      const zoom = state?.zoom.value ?? 1;
      try {
        const request = await askAi(board.id, text, who.agent, {
          selecionados: selected.slice(0, 500),
          papo: chat,
          servico: who.service?.id,
          modelo: who.model || undefined,
          esforco: who.effort,
          web,
          ...(settings.choice.fast && { rapido: true }),
          vendo: {
            documento: "só o documento",
            // Said to every version of the program on the computer.
            quadro:
              "só o quadro. Desenho pedido fica só nele, sem documento nem Kanban que ninguém pediu",
            dividido: "o documento e o quadro, lado a lado",
          }[mode],
          ...(repo && { repositorio: repo }),
          ...extra,
          ...(await notice(link.computers)),
          conversa: requests
            .filter(
              (item) =>
                chatOf(item) === chat &&
                (item.situacao === "feito" || item.situacao === "proposta"),
            )
            .slice(-10)
            .map((item) => ({
              pedido: item.texto.slice(0, 4000),
              resposta: item.resposta.slice(0, 8000),
            })),
          ...(state && {
            visivel: {
              x: Math.round(-state.scrollX),
              y: Math.round(-state.scrollY),
              largura: Math.round(state.width / zoom),
              altura: Math.round(state.height / zoom),
            },
          }),
        });
        if (extra?.foto) sentPhotos.set(request.id, extra.foto);
        const next = new Set([...mine, request.id].slice(-30));
        setMine(next);
        try {
          sessionStorage.setItem(mineKey, JSON.stringify([...next]));
        } catch {
          /* Only a reload in the middle would ask before going on. */
        }
        setPicked(chat);
        await reload();
        if (who.agent === "chave") void work();
        return true;
      } catch (cause) {
        setProblem(friendlyError(cause));
        return false;
      }
    },
    [
      api,
      board.id,
      who,
      web,
      settings.choice.fast,
      mine,
      chat,
      mode,
      repo,
      requests,
      reload,
      work,
      link.computers,
    ],
  );
  /** Turns notices on, for this request too. */
  const tellMe = useCallback(
    async (request: AiRequest) => {
      if (!(await askToNotify())) return;
      const { aviso } = await notice(link.computers);
      if (aviso) await addNotice(request, aviso);
      await reload();
    },
    [link.computers, reload],
  );
  const cancel = useCallback(
    async (request: AiRequest) => {
      if (request.agente === "chave") working.current?.abort();
      await setRequest(request.id, "cancelado").catch((cause: unknown) =>
        setProblem(friendlyError(cause)),
      );
      await reload();
    },
    [reload],
  );

  /** What the phone understood alone; nobody else needs to know about it. */
  const [local, setLocal] = useState<AiRequest | null>(null);
  const propose = useCallback(
    (text: string, proposal: Proposal) =>
      setLocal({
        id: crypto.randomUUID(),
        quadro_id: board.id,
        texto: text,
        agente: "claude",
        situacao: "proposta",
        passos: [],
        resposta: "",
        proposta: proposal,
        criado_em: new Date().toISOString(),
      }),
    [board.id],
  );
  const [failed, setFailed] = useState("");
  /** Asked here, and it enters by itself while Otto works. */
  const isLive = useCallback(
    (request: AiRequest) =>
      !askFirst && mine.has(request.id) && failed !== request.id,
    [askFirst, mine, failed],
  );
  const waiting = useMemo(
    () =>
      local ??
      requests.find(
        (item) =>
          item.situacao === "proposta" && item.proposta && !isLive(item),
      ) ??
      null,
    [local, requests, isLive],
  );
  const { play, finish } = player;
  const decide = useCallback(
    async (request: AiRequest, keep: boolean) => {
      if (!api || !request.proposta) return;
      setDeciding(true);
      setProblem("");
      try {
        if (keep) {
          await play(request.id, request.proposta, true, !isLive(request));
          await finish(request.id);
        }
        if (request.id === local?.id) setLocal(null);
        else await setRequest(request.id, keep ? "feito" : "cancelado");
      } catch (cause) {
        setFailed(request.id);
        setProblem(friendlyError(cause));
      } finally {
        await reload();
        setDeciding(false);
      }
    },
    [api, play, finish, reload, local, isLive],
  );
  // The work enters part by part; the last one closes the request.
  const entered = useRef(new Set<string>());
  useEffect(() => {
    if (!api) return;
    for (const request of requests) {
      if (!isLive(request) || entered.current.has(request.id)) continue;
      const { situacao, proposta } = request;
      if (situacao === "fazendo" && proposta) {
        void play(request.id, proposta).catch((cause: unknown) =>
          setProblem(friendlyError(cause)),
        );
      } else if (situacao === "proposta" && proposta) {
        entered.current.add(request.id);
        void Promise.resolve().then(() => decide(request, true));
      } else if (["feito", "erro", "cancelado"].includes(situacao)) {
        entered.current.add(request.id);
        void finish(request.id);
      }
    }
  }, [api, requests, isLive, play, finish, decide]);
  return {
    ...settings,
    who,
    computers: link.computers,
    requests,
    chat,
    openChat: setPicked,
    newChat: () => setPicked(crypto.randomUUID()),
    talk: requests
      .filter((item) => chatOf(item) === chat)
      .map((item) =>
        item.id === live?.id && item.situacao === "fazendo"
          ? { ...item, ...live }
          : item,
      ),
    waiting,
    /** With the question on, the idea can be seen while it is being made. */
    preview:
      waiting ??
      (askFirst
        ? (requests.find(
            (item) => item.situacao === "fazendo" && item.proposta,
          ) ?? null)
        : null),
    isLive,
    stage: player.stage,
    sketch: player.sketch,
    fast: !!settings.choice.fast,
    writer: player.writer,
    done: player.done,
    recent: player.recent,
    /** An idea that did not come from the chat. */
    put: async (proposal: Proposal) => {
      const id = crypto.randomUUID();
      await play(id, proposal, true);
      await finish(id);
    },
    undo: (id: string) =>
      player
        .undo(id)
        .catch((cause: unknown) => setProblem(friendlyError(cause))),
    web,
    setWeb: (on: boolean) => setOffline(on ? "" : chat),
    deciding,
    problem: problem || error,
    askFor: ask,
    propose,
    /** Puts words at the end of the document. */
    toDocument: addToDocument,
    repo,
    reload,
    tellMe,
    cancel,
    decide,
  };
}
export type Ai = ReturnType<typeof useAi>;
