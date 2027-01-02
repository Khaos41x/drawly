import { AiFace } from "./Art";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  ArrowDown,
  ArrowLeft,
  Check,
  ChevronRight,
  CircuitBoard,
  Copy,
  FilePlus2,
  FileText,
  Globe,
  History,
  ImagePlus,
  Maximize2,
  Minimize2,
  Palette,
  PencilLine,
  Eye,
  GitBranch,
  RotateCcw,
  Ruler,
  Search,
  Shapes,
  SquareDashedMousePointer,
  SquareKanban,
  SquarePen,
  Table2,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { AiConnect } from "./AiConnect";
import { AiField, type FieldHandle } from "./AiField";
import { AiHistory } from "./AiHistory";
import { AiIdeas } from "./AiIdeas";
import { ideasFor } from "./lib/ideas";
import { AiModel } from "./AiModel";
import { Markdown } from "./Markdown";
import {
  AI_NAME,
  describe,
  leaveChat,
  modelOf,
  moodOf,
  sentPhotos,
  type AiRequest,
} from "./lib/ai";
import { pictureOf, toJpeg, useDraft } from "./lib/draft";
import { showElements } from "./lib/diagramScene";
import type { Ai } from "./useAi";
import { takeStart } from "./lib/phone";
import { useFlow } from "./useFlow";
import { useStudio } from "./studioContext";
import "./ai.css";

const iconOf = (step: string): LucideIcon =>
  /ícone/.test(step)
    ? Shapes
    : /tabela/.test(step)
      ? Table2
      : /esquema/.test(step)
        ? CircuitBoard
        : /planta|técnico/.test(step)
          ? Ruler
          : /^Pintou|design system/.test(step)
            ? Palette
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
  onConnect,
}: {
  request: AiRequest;
  ai: Ai;
  last: boolean;
  onConnect: () => void;
}) {
  const [copied, setCopied] = useState(false);
  // The last pieces are still going into place.
  const settling = request.situacao === "proposta" && ai.isLive(request);
  const busy = isBusy(request) || settling;
  const failed = request.situacao === "erro";
  const now = request.passos.at(-1);
  const words = useFlow(request.resposta, isBusy(request));
  const photo = sentPhotos.get(request.id);
  const again = () =>
    void ai.askFor(request.texto, [], {
      rotulo: request.contexto?.rotulo,
      ...(photo && { foto: photo }),
    });
  return (
    <article className="ai-turn">
      {photo && (
        <img
          className="ai-sent"
          src={`data:image/jpeg;base64,${photo}`}
          alt="A imagem que você mandou"
        />
      )}
      <p className="ai-asked" title={request.texto}>
        {request.contexto?.rotulo ?? request.texto}
      </p>
      <Steps request={request} open={busy} />
      {words && !failed && <Markdown text={words} />}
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
        <div className="ai-failed" role="alert">
          <p>{request.resposta}</p>
          {last && (
            <div>
              <button type="button" className="secondary" onClick={again}>
                Tentar de novo
              </button>
              <button type="button" className="text-button" onClick={onConnect}>
                Trocar de IA
              </button>
            </div>
          )}
        </div>
      )}
      {!busy && !failed && (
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
              onClick={again}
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

function AiComposer({
  ai,
  onConnect,
  handle,
}: {
  ai: Ai;
  onConnect: () => void;
  handle: RefObject<FieldHandle | null>;
}) {
  const { setPanel, api, board } = useStudio();
  const selected = useSelection();
  const running = ai.talk.findLast(isBusy);
  useEffect(() => handle.current?.focus(), [ai.chat, handle]);
  return (
    <AiField
      place={board.id}
      handle={handle}
      placeholder={
        ai.talk.length ? "Continue a conversa" : "Pergunte ou peça algo"
      }
      onRecall={() => ai.talk.at(-1)?.texto}
      onStop={running && (() => void ai.cancel(running))}
      onSend={(text, photo) =>
        ai.askFor(text, selected, photo ? { foto: photo } : {})
      }
      context={
        (selected.length > 0 || ai.repo) && (
          <>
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
          </>
        )
      }
      tools={
        <>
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
          </button>
          <button
            type="button"
            className="icon-button ai-fast"
            aria-label="Modo Fast"
            aria-pressed={ai.fast}
            title={
              ai.fast
                ? "Modo Fast ligado: começa na hora, com vários Ottos desenhando"
                : "Modo Fast: começa na hora, com vários Ottos desenhando"
            }
            onClick={() => ai.choose({ fast: !ai.fast })}
          >
            <Zap size={17} />
            {ai.fast && <span>Fast</span>}
          </button>
          <AiModel ai={ai} onConnect={onConnect} />
        </>
      }
    />
  );
}

function Welcome({ ai, onPhoto }: { ai: Ai; onPhoto: () => void }) {
  const { mode } = useStudio();
  const name = ai.who.models.find((item) => item.id === ai.who.model)?.nome;
  return (
    <div className="ai-welcome">
      <AiFace size={84} />
      <h3>Oi, eu sou o {AI_NAME}.</h3>
      <p>
        {ai.who.online
          ? `Estou pensando com o ${ai.who.model && name ? name : ai.who.name}. O que vamos fazer?`
          : "Pode pedir. Eu começo quando o seu computador ligar."}
      </p>
      <AiIdeas
        ideas={ideasFor({ document: mode === "documento", repo: !!ai.repo })}
        onPick={(idea) => void ai.askFor(idea)}
        onPhoto={onPhoto}
      />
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
  const thread = useRef<HTMLDivElement>(null);
  const field = useRef<FieldHandle>(null);
  const back = useRef<HTMLButtonElement>(null);
  const pinned = useRef(true);
  const moved = useRef(0);
  const [away, setAway] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [, writeDraft] = useDraft(board.id);
  const last = ai.talk.at(-1);
  // What was asked on Otto's page arrives with the new board.
  const { api } = useStudio();
  const { askFor } = ai;
  const begun = useRef<ReturnType<typeof takeStart>>(null);
  useEffect(() => {
    begun.current ??= takeStart(board.id);
    if (!api || !begun.current) return;
    // The computer takes a moment to show up.
    const timer = setTimeout(
      () => {
        const { text, photo } = begun.current!;
        begun.current = null;
        void askFor(text, [], photo ? { foto: photo } : {});
      },
      ai.who.online ? 0 : 3000,
    );
    return () => clearTimeout(timer);
  }, [api, board.id, askFor, ai.who.online]);
  useLayoutEffect(() => {
    pinned.current = true;
    list.current?.scrollTo({
      top: shown === "papo" ? list.current.scrollHeight : 0,
    });
  }, [last?.id, ai.chat, shown]);
  const touchTalk = () => {
    moved.current = Date.now();
  };
  // It follows the words as they grow; whoever went up to read stays there.
  useEffect(() => {
    if (shown !== "papo" || !thread.current) return;
    const watch = new ResizeObserver(() => {
      if (pinned.current) list.current!.scrollTop = list.current!.scrollHeight;
    });
    watch.observe(thread.current);
    watch.observe(list.current!);
    return () => watch.disconnect();
  }, [shown]);
  // The button that was pressed is gone: the keyboard goes on from here.
  useEffect(() => {
    if (view === "papo") field.current?.focus();
    else back.current?.focus();
  }, [view]);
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
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
        if (!dropping) setDropping(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDropping(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.stopPropagation();
        setDropping(false);
        const picture = pictureOf(event.dataTransfer.files);
        if (!picture) return;
        setView("papo");
        void toJpeg(picture)
          .then((photo) => writeDraft({ photo }))
          .then(() => field.current?.focus())
          .catch(() => undefined);
      }}
    >
      {dropping && (
        <div className="ai-drop">
          <ImagePlus size={22} strokeWidth={1.7} aria-hidden="true" />
          Solte a imagem aqui
        </div>
      )}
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
              ref={back}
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
        onWheel={touchTalk}
        onTouchMove={touchTalk}
        onPointerDown={touchTalk}
        onKeyDown={touchTalk}
        onScroll={(event) => {
          const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
          const low = scrollHeight - scrollTop - clientHeight < 60;
          // Only a person stops it from following: the talk also moves by itself.
          if (low || Date.now() - moved.current < 1200) pinned.current = low;
          setAway(shown === "papo" && !pinned.current);
        }}
      >
        <div className="ai-thread" ref={thread} key={shown}>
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
                onConnect={() => setView("ia")}
              />
            ))
          ) : (
            <Welcome ai={ai} onPhoto={() => field.current?.pickPhoto()} />
          )}
        </div>
      </div>
      {shown === "papo" && (
        <footer>
          {away && (
            <button
              type="button"
              className="ai-latest"
              aria-label="Ir para o fim da conversa"
              title="Ir para o fim"
              onClick={() =>
                list.current?.scrollTo({
                  top: list.current.scrollHeight,
                  behavior: "smooth",
                })
              }
            >
              <ArrowDown size={16} aria-hidden="true" />
            </button>
          )}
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
          <AiComposer ai={ai} handle={field} onConnect={() => setView("ia")} />
        </footer>
      )}
    </aside>
  );
}
