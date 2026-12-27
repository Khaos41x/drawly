import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowUp,
  CircleAlert,
  Eye,
  FileText,
  Frame,
  LoaderCircle,
  PencilLine,
  Shapes,
  SquareDashedMousePointer,
  SquareKanban,
  X,
  type LucideIcon,
} from "lucide-react";
import { AgentLogo } from "./AgentLogo";
import { agentNames, type AiRequest } from "./lib/ai";
import type { Ai } from "./useAi";
import { useStudio } from "./studioContext";

const iconOf = (step: string): LucideIcon =>
  /ícone/.test(step)
    ? Shapes
    : /Kanban|cart/.test(step)
      ? SquareKanban
      : /documento/i.test(step)
        ? FileText
        : /^(Leu|Olhou|Procurou)/.test(step)
          ? Eye
          : PencilLine;

/** What is selected on the board, as it changes. */
function useSelection() {
  const { api } = useStudio();
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    if (!api) return;
    const read = () => {
      const chosen = api.getAppState().selectedElementIds;
      setIds(
        api
          .getSceneElements()
          .filter((element) => chosen[element.id])
          .map((element) => element.id),
      );
    };
    read();
    return api.onStateChange(["selectedElementIds"], read);
  }, [api]);
  return ids;
}

function Answer({ request, ai }: { request: AiRequest; ai: Ai }) {
  const busy = request.situacao === "fila" || request.situacao === "fazendo";
  const steps = busy ? request.passos.slice(0, -1) : request.passos;
  return (
    <>
      <p className="ai-asked">{request.texto}</p>
      {request.resposta && request.situacao !== "erro" && (
        <p className="ai-answer">
          {request.resposta
            .split(/\*\*(.+?)\*\*/)
            .map((part, index) =>
              index % 2 ? <strong key={index}>{part}</strong> : part,
            )}
        </p>
      )}
      {steps.length > 0 && (
        <ul className="ai-steps">
          {steps.map((step, index) => {
            const Icon = iconOf(step);
            return (
              <li key={index}>
                <Icon size={14} strokeWidth={1.7} aria-hidden="true" />
                {step}
              </li>
            );
          })}
        </ul>
      )}
      {busy && (
        <p className="ai-now" role="status">
          {request.situacao === "fila" && !ai.who.online ? (
            <CircleAlert size={15} aria-hidden="true" />
          ) : (
            <LoaderCircle className="spin" size={15} aria-hidden="true" />
          )}
          <span>
            {request.situacao === "fila"
              ? ai.who.online
                ? "Na fila"
                : "Guardado. Começa quando o seu computador ligar."
              : (request.passos.at(-1) ?? "Olhando o quadro")}
          </span>
          <button
            className="inline-link"
            onClick={() => void ai.cancel(request)}
          >
            Cancelar
          </button>
        </p>
      )}
      {request.situacao === "cancelado" && (
        <p className="ai-note">
          {request.resposta ? "Você desfez." : "Cancelado."}
        </p>
      )}
      {request.situacao === "erro" && (
        <p className="ai-note error" role="alert">
          {request.resposta}
        </p>
      )}
    </>
  );
}

export function AiComposer({
  ai,
  autoFocus,
  onSent,
}: {
  ai: Ai;
  autoFocus?: boolean;
  onSent?: () => void;
}) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const selected = useSelection();
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (!field.current) return;
    field.current.style.height = "auto";
    field.current.style.height = `${Math.min(180, field.current.scrollHeight)}px`;
  }, [text]);
  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    if (await ai.askFor(text.trim().slice(0, 8000), selected)) {
      setText("");
      onSent?.();
    }
    setSending(false);
  };
  return (
    <form
      className="ai-composer"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <textarea
        ref={field}
        rows={1}
        autoFocus={autoFocus}
        maxLength={8000}
        aria-label="Pedido para a IA"
        placeholder="Peça um desenho, texto ou tarefa"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key !== "Enter" ||
            event.shiftKey ||
            event.nativeEvent.isComposing
          )
            return;
          event.preventDefault();
          void send();
        }}
      />
      <div>
        <span className="ai-scope">
          {selected.length ? (
            <SquareDashedMousePointer size={15} aria-hidden="true" />
          ) : (
            <Frame size={15} aria-hidden="true" />
          )}
          {selected.length === 0
            ? "Quadro inteiro"
            : selected.length === 1
              ? "1 peça selecionada"
              : `${selected.length} peças selecionadas`}
        </span>
        <button
          className="ai-send"
          aria-label="Enviar pedido"
          disabled={!text.trim() || sending}
        >
          <ArrowUp size={18} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}

export function AiPanel({ ai }: { ai: Ai }) {
  const { setPanel } = useStudio();
  const list = useRef<HTMLDivElement>(null);
  const last = ai.requests.at(-1);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [last?.id, last?.situacao, last?.passos.length]);
  return (
    <aside
      className="side-panel right ai-panel"
      aria-label="Sua IA"
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") setPanel(null);
      }}
      onKeyUp={(event) => event.stopPropagation()}
      onPaste={(event) => event.stopPropagation()}
      onCopy={(event) => event.stopPropagation()}
      onCut={(event) => event.stopPropagation()}
    >
      <header>
        <div className="ai-who">
          <AgentLogo agent={ai.who.agent} size={22} />
          <div>
            <h2>{agentNames[ai.who.agent]}</h2>
            <p>
              {ai.who.agent === "chave"
                ? "neste navegador"
                : ai.who.online
                  ? "no seu computador"
                  : "desligado"}
            </p>
          </div>
        </div>
        <button
          className="icon-button"
          aria-label="Fechar"
          onClick={() => setPanel(null)}
        >
          <X size={18} />
        </button>
      </header>
      <div className="ai-talk" ref={list}>
        {!ai.requests.length && (
          <p className="panel-hint">
            Peça do seu jeito: “põe um cache aí”, “vira tarefa”, “resume no
            documento”. Com peças selecionadas, o pedido vale só para elas.
          </p>
        )}
        {ai.requests.map((request) => (
          <Answer key={request.id} request={request} ai={ai} />
        ))}
      </div>
      <footer>
        {!ai.who.online && (
          <div className="ai-offline">
            <strong>Ligue a sua IA</strong>
            <p>No computador, rode e deixe a janela aberta:</p>
            <code>npx drawly-mcp conectar</code>
            <p>
              Você já pode pedir. O pedido espera na fila. Outra opção é usar
              uma chave própria, em Sua IA.
            </p>
          </div>
        )}
        {ai.problem && (
          <p className="ai-note error" role="alert">
            {ai.problem}
          </p>
        )}
        <AiComposer ai={ai} autoFocus />
      </footer>
    </aside>
  );
}
