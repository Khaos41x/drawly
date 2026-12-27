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
  type AiContext,
  type AiRequest,
  type Computer,
  type Proposal,
} from "./lib/ai";
import { applyProposal, proposalFrom, type OpenKanban } from "./lib/aiScene";
import { askToNotify, noticeAddress } from "./lib/notice";
import { client, friendlyError } from "./lib/supabase";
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

/** Everything the board needs to talk to the AI of this person. */
export function useAi({
  board,
  userId,
  api,
  addToDocument,
}: Pick<Studio, "board" | "userId" | "api"> & {
  addToDocument: (markdown: string) => void;
}) {
  const link = useAiLink(userId);
  const settings = useAiSettings(userId);
  const { requests, error, reload } = useAiRequests(board.id, link.news);
  const [problem, setProblem] = useState("");
  const [deciding, setDeciding] = useState(false);
  const who = whoAnswers(settings.agent, settings.hasKey, link.computers);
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
          await setRequest(request.id, "fazendo", { steps: ["Leu o quadro"] });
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
          const { foto, camadas } = request.contexto ?? {};
          if (foto && camadas) {
            const objetos = await cutWithKey(
              readKey(userId),
              foto,
              control.signal,
            );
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
            readKey(userId),
            request,
            elements,
            open,
            text.data?.texto ?? "",
            control.signal,
          );
          const proposal = await proposalFrom(draft, elements, open);
          const words = describe(
            proposal,
            new Map(elements.map((element) => [element.id, element])),
          );
          await setRequest(request.id, words ? "proposta" : "feito", {
            answer: draft.resposta,
            steps: ["Leu o quadro"],
            proposal: words ? proposal : null,
          });
        } catch (cause) {
          await setRequest(request.id, "erro", { answer: keyError(cause) });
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
    async (text: string, selected: string[], extra?: AiContext) => {
      setProblem("");
      const state = api?.getAppState();
      const zoom = state?.zoom.value ?? 1;
      try {
        const request = await askAi(board.id, text, who.agent, {
          selecionados: selected.slice(0, 500),
          ...extra,
          ...(await notice(link.computers)),
          conversa: requests
            .filter((item) => item.situacao === "feito")
            .slice(-4)
            .map((item) => ({
              pedido: item.texto.slice(0, 2000),
              resposta: item.resposta.slice(0, 2000),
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
        await reload();
        if (who.agent === "chave") void work();
        return true;
      } catch (cause) {
        setProblem(friendlyError(cause));
        return false;
      }
    },
    [api, board.id, who.agent, requests, reload, work, link.computers],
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
          if (request.proposta.documento)
            addToDocument(request.proposta.documento);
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
    [api, board.id, addToDocument, reload, local],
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
    waiting:
      settings.ask || !waiting || !mine.current.has(waiting.id)
        ? waiting
        : null,
    deciding,
    problem: problem || error,
    askFor: ask,
    useKey: (key: string) => settings.setKey(key),
    propose,
    tellMe,
    cancel,
    decide,
  };
}
export type Ai = ReturnType<typeof useAi>;
