import { AiFace } from "./Art";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  FilePlus2,
  FileText,
  Globe,
  History,
  ImagePlus,
  Maximize2,
  Minimize2,
  PencilLine,
  Eye,
  GitBranch,
  RotateCcw,
  Search,
  Shapes,
  Square,
  SquareDashedMousePointer,
  SquareKanban,
  SquarePen,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { AiConnect } from "./AiConnect";
import { AiHistory } from "./AiHistory";
import { AiModel } from "./AiModel";
import { Markdown } from "./Markdown";
import {
  AI_NAME,
  describe,
  leaveChat,
  modelOf,
  moodOf,
  type AiRequest,
} from "./lib/ai";
import { showElements } from "./lib/diagramScene";
import type { Ai } from "./useAi";
import { useStudio } from "./studioContext";
import "./ai.css";

const iconOf = (step: string): LucideIcon =>
  /ícone/.test(step)
    ? Shapes
    : /^(Pesquisou|Procurou)/.test(step)
      ? Search
      : /^Abriu/.test(step)
        ? Globe
        : /código|repositório|dependências/.test(step)
          ? GitBranch
          : /Kanban|cart/.test(step)
            ? SquareKanban
            : /documento/i.test(step)
              ? FileText
              : /^(Leu|Olhou)/.test(step)
                ? Eye
                : PencilLine;
const isBusy = (request?: AiRequest) =>
  request?.situacao === "fila" || request?.situacao === "fazendo";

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

const lasted = (ms: number) => {
  const seconds = Math.max(1, Math.round(ms / 1000));
  return seconds < 60
    ? `${seconds} s`
    : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
};
/** "Trabalhou por 48 s, 9 passos, 5 sites" */
function traceOf({ passos, criado_em, atualizado_em }: AiRequest) {
  const time = Date.parse(atualizado_em ?? "") - Date.parse(criado_em);
  const sites = new Set(passos.filter((step) => /^Abriu .+\./.test(step))).size;
  return [
    // Longer than that, it was waiting for the computer.
    time > 0 && time < 13 * 60_000 && `Trabalhou por ${lasted(time)}`,
    passos.length === 1 ? "1 passo" : `${passos.length} passos`,
    sites && (sites === 1 ? "1 site" : `${sites} sites`),
  ]
    .filter(Boolean)
    .join(", ");
}

function Steps({ request, open }: { request: AiRequest; open: boolean }) {
  const [shown, setShown] = useState(false);
  const steps = request.passos;
  if (!steps.length) return null;
  // While it works, the last ones tell enough.
  const first = open ? Math.max(0, steps.length - 5) : 0;
  const list = (
    <ul className={`ai-steps${open ? " live" : ""}`}>
      {first > 0 && (
        <li key="before">
          {first === 1 ? "Mais 1 passo antes" : `Mais ${first} passos antes`}
        </li>
      )}
      {steps.map((step, index) => {
        if (index < first) return null;
        const Icon = iconOf(step);
        return (
          <li key={index}>
            <Icon size={14} strokeWidth={1.7} aria-hidden="true" />
            <span className="truncate" title={step}>
              {step}
            </span>
          </li>
        );
      })}
    </ul>
  );
  if (open) return list;
  return (
    <div className="ai-trace">
      <button
        type="button"
        aria-expanded={shown}
        onClick={() => setShown(!shown)}
      >
        <ChevronRight size={14} aria-hidden="true" />
        {traceOf(request)}
      </button>
      {shown && list}
    </div>
  );
}

/** Seconds since the request, for whoever is waiting. */
function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <time>{lasted(now - Date.parse(since))}</time>;
}

/** What Otto wants to change, to be read before it stays. */
function Offer({ request, ai }: { request: AiRequest; ai: Ai }) {
  const { api, mode, setMode, setPanel } = useStudio();
  const proposal = request.proposta!;
  const words = useMemo(
    () =>
      describe(
        proposal,
        new Map(
          (api?.getSceneElements() ?? []).map((element) => [
            element.id,
            element,
          ]),
        ),
      ),
    [proposal, api],
  );
  const fresh = [
    proposal.titulo && `# ${proposal.titulo}`,
    proposal.documento,
    ...(proposal.blocos ?? []).map((edit) => "texto" in edit && edit.texto),
  ]
    .filter(Boolean)
    .join("\n\n");
  const drawn =
    proposal.adicionar.length + proposal.mudar.length + proposal.apagar.length;
  return (
    <div className="ai-offer">
      <p>
        <strong>{AI_NAME}</strong> {words}
      </p>
      {fresh && (
        <div className="ai-paper" tabIndex={0} aria-label="Texto novo">
          <Markdown text={fresh} />
        </div>
      )}
      <div>
        {drawn > 0 && mode === "documento" && (
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setMode("dividido");
              if (innerWidth < 1100) setPanel(null);
            }}
          >
            Ver no quadro
          </button>
        )}
        <button
          type="button"
          className="secondary"
          disabled={ai.deciding}
          onClick={() => void ai.decide(request, false)}
        >
          Desfazer
        </button>
        <button
          type="button"
          disabled={ai.deciding}
          onClick={() => void ai.decide(request, true)}
        >
          Manter
        </button>
      </div>
    </div>
  );
}

/** What Otto already did, and the way back. */
function Change({ request, ai }: { request: AiRequest; ai: Ai }) {
  const { api, mode, setMode } = useStudio();
  const [going, setGoing] = useState(false);
  const done = ai.done.find((item) => item.id === request.id);
  if (!done) return null;
  const pieces = done.drawings.flatMap((drawing) => [
    ...drawing.adicionar,
    ...drawing.mudar.map((change) => change.elemento),
  ]);
  return (
    <div className="ai-change">
      <p>
        {done.undone ? (
          "Desfeito"
        ) : (
          <>
            <strong>{AI_NAME}</strong> {done.words}
          </>
        )}
      </p>
      {!done.undone && (
        <>
          {pieces.length > 0 && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                if (mode === "documento") setMode("dividido");
                if (api) showElements(api, pieces);
              }}
            >
              Ver
            </button>
          )}
          <button
            type="button"
            className="text-button"
            disabled={going}
            onClick={() => {
              setGoing(true);
              void ai.undo(done.id).then(() => setGoing(false));
            }}
          >
            Desfazer
          </button>
        </>
      )}
    </div>
  );
}

function Answer({
  request,
  ai,
  last,
}: {
  request: AiRequest;
  ai: Ai;
  last: boolean;
}) {
  const [copied, setCopied] = useState(false);
  // The last pieces are still going into place.
  const settling = request.situacao === "proposta" && ai.isLive(request);
  const busy = isBusy(request) || settling;
  const failed = request.situacao === "erro";
  const now = request.passos.at(-1);
  return (
    <article className="ai-turn">
      <p className="ai-asked" title={request.texto}>
        {request.contexto?.rotulo ?? request.texto}
      </p>
      <Steps request={request} open={busy} />
      {request.resposta && !failed && <Markdown text={request.resposta} />}
      {busy && (
        <p className="ai-now" role="status">
          <AiFace
            mood={
              request.situacao === "fila" || !now ? "pensando" : "desenhando"
            }
            size={26}
          />
          <span>
            {request.situacao === "fila"
              ? ai.who.online
                ? "Na fila"
                : "Guardado. Começa quando o seu computador ligar."
              : settling
                ? ai.writer
                  ? "Escrevendo no documento"
                  : "Desenhando"
                : ai.writer && request.situacao === "fazendo"
                  ? "Escrevendo no documento"
                  : ai.sketch && request.situacao === "fazendo"
                    ? "Desenhando"
                    : request.resposta
                      ? "Escrevendo"
                      : now
                        ? "Trabalhando"
                        : "Pensando"}
          </span>
          {request.situacao === "fazendo" && (
            <Elapsed since={request.criado_em} />
          )}
        </p>
      )}
      {request.situacao === "proposta" && request.proposta && !settling && (
        <Offer request={request} ai={ai} />
      )}
      {!busy && <Change request={request} ai={ai} />}
      {request.situacao === "cancelado" && (
        <p className="ai-note">
          {request.resposta ? "Você desfez." : "Você parou."}
        </p>
      )}
      {failed && (
        <p className="ai-note error" role="alert">
          {request.resposta}
        </p>
      )}
      {!busy && (
        <footer className="ai-after">
          {request.resposta && !failed && (
            <>
              <button
                type="button"
                className="icon-button"
                aria-label="Copiar resposta"
                title="Copiar"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(request.resposta)
                    .then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    })
                    .catch(() => undefined)
                }
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Pôr no documento"
                title="Pôr no documento"
                onClick={() => ai.toDocument(request.resposta)}
              >
                <FilePlus2 size={15} />
              </button>
            </>
          )}
          {last && request.situacao !== "proposta" && (
            <button
              type="button"
              className="icon-button"
              aria-label="Pedir de novo"
              title="Pedir de novo"
              onClick={() =>
                void ai.askFor(request.texto, [], {
                  rotulo: request.contexto?.rotulo,
                })
              }
            >
              <RotateCcw size={15} />
            </button>
          )}
          <small>{modelOf(request)}</small>
        </footer>
      )}
    </article>
  );
}

/** The biggest side goes down to what every service accepts. */
async function toJpeg(file: File) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1568 / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
}

function AiComposer({ ai, onConnect }: { ai: Ai; onConnect: () => void }) {
  const { setPanel, api } = useStudio();
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  const selected = useSelection();
  const field = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const running = ai.talk.findLast(isBusy);
  useLayoutEffect(() => {
    if (!field.current) return;
    field.current.style.height = "auto";
    field.current.style.height = `${Math.min(220, field.current.scrollHeight)}px`;
  }, [text]);
  useEffect(() => field.current?.focus(), [ai.chat]);
  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    if (
      await ai.askFor(
        text.trim().slice(0, 8000),
        selected,
        photo ? { foto: photo } : {},
      )
    ) {
      setText("");
      setPhoto("");
    }
    setSending(false);
    field.current?.focus();
  };
  const attach = (picture?: File | null) => {
    if (!picture) return;
    setProblem("");
    toJpeg(picture)
      .then(setPhoto)
      .catch(() => setProblem("Não consegui abrir essa imagem."));
  };
  return (
    <form
      className="ai-composer"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
      onPaste={(event) => {
        const picture = [...event.clipboardData.files].find((item) =>
          item.type.startsWith("image/"),
        );
        if (!picture) return;
        event.preventDefault();
        attach(picture);
      }}
    >
      {(selected.length > 0 || ai.repo || photo) && (
        <div className="ai-context">
          {photo && (
            <span className="ai-photo">
              <img src={`data:image/jpeg;base64,${photo}`} alt="Sua imagem" />
              <button
                type="button"
                aria-label="Tirar imagem"
                onClick={() => setPhoto("")}
              >
                <X size={12} />
              </button>
            </span>
          )}
          {selected.length > 0 && (
            <button
              type="button"
              title="Falar do quadro inteiro"
              onClick={() => api?.selection.clear()}
            >
              <SquareDashedMousePointer size={14} aria-hidden="true" />
              {selected.length === 1 ? "1 peça" : `${selected.length} peças`}
              <X size={12} aria-hidden="true" />
            </button>
          )}
          {ai.repo && (
            <button
              type="button"
              title="Ver o repositório"
              onClick={() => setPanel("github")}
            >
              <GitBranch size={14} aria-hidden="true" />
              <span className="truncate">{ai.repo}</span>
            </button>
          )}
        </div>
      )}
      <textarea
        ref={field}
        rows={1}
        maxLength={8000}
        aria-label={`Mensagem para o ${AI_NAME}`}
        placeholder={
          ai.talk.length ? "Continue a conversa" : "Pergunte ou peça algo"
        }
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
      {problem && (
        <p className="ai-note error" role="alert">
          {problem}
        </p>
      )}
      <div className="ai-bar">
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            attach(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          className="icon-button"
          aria-label="Mandar uma imagem"
          title="Mandar uma imagem"
          onClick={() => file.current?.click()}
        >
          <ImagePlus size={17} />
        </button>
        <button
          type="button"
          className="icon-button ai-web"
          aria-label="Pesquisar na web"
          aria-pressed={ai.web}
          disabled={!ai.who.web}
          title={
            ai.who.web
              ? ai.web
                ? "Pesquisa na web ligada"
                : "Pesquisa na web desligada nesta conversa"
              : ai.who.outdated
                ? "Rode o comando de novo no computador para pesquisar na web"
                : `${ai.who.name} não pesquisa na web por aqui`
          }
          onClick={() => ai.setWeb(!ai.web)}
        >
          <Globe size={17} />
          {ai.who.web && !ai.web && <span>Sem web</span>}
        </button>
        <button
          type="button"
          className="icon-button ai-fast"
          aria-label="Modo Fast"
          aria-pressed={ai.fast}
          title={
            ai.fast
              ? "Modo Fast ligado: vários Ottos desenham ao mesmo tempo"
              : "Modo Fast: vários Ottos desenham ao mesmo tempo"
          }
          onClick={() => ai.choose({ fast: !ai.fast })}
        >
          <Zap size={17} />
          {ai.fast && <span>Fast</span>}
        </button>
        <AiModel ai={ai} onConnect={onConnect} />
        {running && !text.trim() ? (
          <button
            type="button"
            className="ai-send"
            aria-label="Parar"
            title="Parar"
            onClick={() => void ai.cancel(running)}
          >
            <Square size={13} fill="currentColor" aria-hidden="true" />
          </button>
        ) : (
          <button
            className="ai-send"
            aria-label="Enviar"
            disabled={!text.trim() || sending}
          >
            <ArrowUp size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </form>
  );
}

function Welcome({ ai }: { ai: Ai }) {
  const { mode } = useStudio();
  const name = ai.who.models.find((item) => item.id === ai.who.model)?.nome;
  const ideas: [LucideIcon, string][] = [
    ...(ai.repo
      ? ([
          [GitBranch, "Desenhe a arquitetura deste repositório"],
          [Search, "Procure vulnerabilidades no código e diga como corrigir"],
        ] as [LucideIcon, string][])
      : []),
    ...(ai.web
      ? ([
          [
            Globe,
            "Pesquise as notícias de tecnologia das últimas 48 horas e escreva um relatório no documento",
          ],
        ] as [LucideIcon, string][])
      : []),
    ...((mode === "documento"
      ? [
          [FileText, "Resuma este documento em cinco linhas"],
          [SquareKanban, "Transforme este documento em tarefas"],
        ]
      : [
          [Eye, "Explique este quadro para quem nunca viu"],
          [Shapes, "Desenhe a arquitetura de um app de entregas"],
        ]) as [LucideIcon, string][]),
  ];
  return (
    <div className="ai-welcome">
      <AiFace size={84} />
      <h3>Oi, eu sou o {AI_NAME}.</h3>
      <p>
        {ai.who.online
          ? `Estou pensando com o ${name ?? ai.who.name}, ${ai.who.agent === "chave" ? "com a sua chave" : "pela sua assinatura"}.`
          : "Pode pedir. Eu começo quando o seu computador ligar."}
      </p>
      <ul>
        {ideas.slice(0, 4).map(([Icon, idea]) => (
          <li key={idea}>
            <button type="button" onClick={() => void ai.askFor(idea)}>
              <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
              <span>{idea}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AiPanel({ ai }: { ai: Ai }) {
  const { board, setPanel, onOpenBoard } = useStudio();
  // The first thing to do is to connect. Whoever already chose can ask, and it waits.
  const never = !ai.who.online && !ai.requests.length && !ai.choice.agent;
  const [view, setView] = useState<"papo" | "conversas" | "ia">("papo");
  const [wide, setWide] = useState(false);
  const shown = view === "papo" && never ? "ia" : view;
  const list = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const last = ai.talk.at(-1);
  useLayoutEffect(() => {
    // Whoever went up to read stays where they are.
    if (pinned.current && shown === "papo")
      list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [last?.situacao, last?.passos.length, last?.resposta, ai.chat, shown]);
  useEffect(() => {
    pinned.current = true;
  }, [last?.id, ai.chat]);
  // On a narrow screen it leaves room to see what he is making.
  const making =
    !!ai.sketch ||
    !!ai.writer ||
    last?.situacao === "fila" ||
    last?.situacao === "fazendo" ||
    ai.done.some((item) => item.id === last?.id);
  return (
    <aside
      className={`side-panel right ai-panel${wide ? " wide" : ""}${making ? " making" : ""}`}
      aria-label={AI_NAME}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key !== "Escape" || event.defaultPrevented) return;
        if (view === "papo") setPanel(null);
        else setView("papo");
      }}
      onKeyUp={(event) => event.stopPropagation()}
      onPaste={(event) => event.stopPropagation()}
      onCopy={(event) => event.stopPropagation()}
      onCut={(event) => event.stopPropagation()}
    >
      <header>
        {view === "papo" ? (
          <div className="ai-who">
            <AiFace mood={moodOf(ai.talk)} size={34} />
            <div>
              <h2>{AI_NAME}</h2>
              <button
                type="button"
                title="Ver como o Otto está ligado"
                onClick={() => setView("ia")}
              >
                <i className={ai.who.online ? "online-dot" : "offline-dot"} />
                <span className="truncate">
                  {ai.who.online
                    ? `${ai.who.name}, ${ai.who.where}`
                    : "Ligar a uma IA"}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="ai-who">
            <button
              type="button"
              className="icon-button"
              aria-label="Voltar para a conversa"
              onClick={() => setView("papo")}
            >
              <ArrowLeft size={17} />
            </button>
            <h2>{view === "ia" ? "Como o Otto pensa" : "Conversas"}</h2>
          </div>
        )}
        <div className="ai-tools">
          {view === "papo" && (
            <>
              <button
                type="button"
                className="icon-button"
                aria-label="Conversa nova"
                title="Conversa nova"
                disabled={!ai.talk.length}
                onClick={ai.newChat}
              >
                <SquarePen size={17} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Conversas"
                title="Conversas"
                onClick={() => setView("conversas")}
              >
                <History size={17} />
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-button ai-size"
            aria-label={wide ? "Diminuir" : "Aumentar"}
            title={wide ? "Diminuir" : "Aumentar"}
            onClick={() => setWide(!wide)}
          >
            {wide ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Fechar"
            title="Fechar"
            onClick={() => setPanel(null)}
          >
            <X size={18} />
          </button>
        </div>
      </header>
      <div
        className="ai-talk"
        ref={list}
        onScroll={(event) => {
          const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
          pinned.current = scrollHeight - scrollTop - clientHeight < 60;
        }}
      >
        {shown === "ia" ? (
          <>
            {never && view === "papo" && (
              <div className="ai-welcome">
                <AiFace size={84} />
                <h3>Oi, eu sou o {AI_NAME}.</h3>
                <p>Escolha com que IA eu penso. Leva um minuto.</p>
              </div>
            )}
            <AiConnect
              settings={ai}
              computers={ai.computers}
              onReady={() => setView("papo")}
            />
          </>
        ) : shown === "conversas" ? (
          <AiHistory
            board={board.id}
            current={ai.chat}
            onOpen={(chat) => {
              if (chat.quadro === board.id) {
                ai.openChat(chat.papo);
                setView("papo");
              } else {
                leaveChat(chat.papo);
                onOpenBoard(chat.quadro);
              }
            }}
            onRemoved={(chat) => {
              void ai.reload();
              if (chat.papo === ai.chat) ai.newChat();
            }}
          />
        ) : ai.talk.length ? (
          ai.talk.map((request) => (
            <Answer
              key={request.id}
              request={request}
              ai={ai}
              last={request === last}
            />
          ))
        ) : (
          <Welcome ai={ai} />
        )}
      </div>
      {shown === "papo" && (
        <footer>
          {!ai.who.online && (
            <div className="ai-offline" role="status">
              <span>Seu computador está desligado. O pedido espera.</span>
              <button
                type="button"
                className="inline-link"
                onClick={() => setView("ia")}
              >
                Ligar agora
              </button>
            </div>
          )}
          {ai.problem && (
            <p className="ai-note error" role="alert">
              {ai.problem}
            </p>
          )}
          <AiComposer ai={ai} onConnect={() => setView("ia")} />
        </footer>
      )}
    </aside>
  );
}
