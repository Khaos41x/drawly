import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addNotice,
  askAi,
  describe,
  readKey,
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
import { applyProposal, proposalFrom, type OpenKanban } from "./lib/aiScene";
import { askToNotify, noticeAddress } from "./lib/notice";
import { client, friendlyError } from "./lib/supabase";
import { get } from "./lib/github";
import { serviceOf } from "./lib/services";
import type { Tool, Ways } from "./lib/aiKey";
import type { Studio } from "./studioContext";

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

/** Everything the board needs to talk to the AI of this person. */
export function useAi({
  board,
  userId,
  api,
  mode,
  setMode,
  repo,
  addToDocument,
}: Pick<Studio, "board" | "userId" | "api" | "mode" | "setMode"> & {
  repo: string | null;
  addToDocument: (markdown: string) => void;
}) {
  const link = useAiLink(userId);
  const settings = useAiSettings(userId);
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
  const mine = useRef(new Set<string>());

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
          const { foto, camadas, servico, modelo, esforco, web, repositorio } =
            request.contexto ?? {};
          const service = serviceOf(servico);
          const steps: string[] = [];
          let words = "";
          const show = () =>
            setLive({ id: request.id, resposta: words, passos: [...steps] });
          show();
          const ways: Ways = {
            service,
            key: readKey(userId, service.id),
            model: modelo ?? "claude-opus-5-6",
            effort: esforco,
            web: !!web && service.web,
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
          const draft = await askWithKey(
            ways,
            request,
            elements,
            open,
            text.data?.texto ?? "",
            repositorio ? await codeTool(repositorio, ways.onStep) : null,
          );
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
          web: who.web && settings.choice.web !== false,
          vendo: {
            documento: "só o documento",
            quadro: "só o quadro",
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
        mine.current.add(request.id);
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
      settings.choice.web,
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
  const waiting = useMemo(
    () =>
      local ??
      requests.find((item) => item.situacao === "proposta" && item.proposta) ??
      null,
    [local, requests],
  );
  const decide = useCallback(
    async (request: AiRequest, keep: boolean) => {
      if (!api || !request.proposta) return;
      setDeciding(true);
      setProblem("");
      try {
        if (keep) {
          await applyProposal(api, board.id, request.proposta);
          const { documento, adicionar, mudar, apagar, kanbans } =
            request.proposta;
          if (documento) addToDocument(documento);
          // What entered the board has to be seen.
          else if (
            mode === "documento" &&
            [adicionar, mudar, apagar, kanbans].some((list) => list.length)
          )
            setMode("dividido");
        }
        if (request.id === local?.id) setLocal(null);
        else await setRequest(request.id, keep ? "feito" : "cancelado");
      } catch (cause) {
        setProblem(friendlyError(cause));
      } finally {
        await reload();
        setDeciding(false);
      }
    },
    [api, board.id, addToDocument, reload, local, mode, setMode],
  );
  // Without asking first, what was requested here enters as soon as it is ready.
  const entered = useRef("");
  useEffect(() => {
    if (
      settings.ask ||
      !waiting ||
      !api ||
      !mine.current.has(waiting.id) ||
      entered.current === waiting.id
    )
      return;
    entered.current = waiting.id;
    void Promise.resolve().then(() => decide(waiting, true));
  }, [settings.ask, waiting, api, decide]);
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
    waiting:
      settings.ask || !waiting || !mine.current.has(waiting.id)
        ? waiting
        : null,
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
