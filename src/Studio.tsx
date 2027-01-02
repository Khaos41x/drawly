import { moodOf } from "./lib/ai";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { ArrowLeft, GitBranch, LoaderCircle } from "lucide-react";
import { IconCommand } from "./IconCommand";
import { AiFace } from "./Art";
import { AiPanel } from "./AiPanel";
import { ActionMenu } from "./ActionMenu";
import { Avatar } from "./Avatar";
import { BoardTools } from "./BoardTools";
import { CommentDrop } from "./CommentDrop";
import { CommentLayer } from "./CommentLayer";
import { LaserIcon } from "./DocumentLaser";
import { CommentsPanel } from "./CommentsPanel";
import { CloudIndicator } from "./EditorChrome";
import { GitHubPanel } from "./GitHubPanel";
import { HistoryPanel } from "./HistoryPanel";
import { LayersPanel, PhotoAction } from "./LayersPanel";
import { LiveLayer } from "./LiveLayer";
import { PhoneSheet } from "./PhoneSheet";
import { PhoneStudio } from "./PhoneStudio";
import { ProposalBar, ProposalLayer } from "./ProposalLayer";
import { ShareControls } from "./Sharing";
import { ModeSwitch, ToolbarExtras } from "./ToolbarExtras";
import type { Collaboration } from "./lib/collaboration";
import {
  readThread,
  isConversation,
  threadsOf,
  useComments,
  type Thread,
} from "./lib/comments";
import { showElements } from "./lib/diagramScene";
import { paperOf } from "./lib/paper";
import type { Blocks } from "./lib/document";
import type { Board } from "./lib/model";
import { colorOf } from "./lib/people";
import { hasStart, usePhone } from "./lib/phone";
import { fold, type Target } from "./lib/search";
import {
  StudioContext,
  useStudio,
  type Mode,
  type PanelName,
  type Person,
  type Studio as StudioValue,
} from "./studioContext";
import type { AiRequest, Proposal } from "./lib/ai";
import { useAi } from "./useAi";
import { useGitHub } from "./useGitHub";

const DocumentPane = lazy(() => import("./DocumentPane"));
const DiagramPanel = lazy(() => import("./DiagramPanel"));
const IconsPanel = lazy(() => import("./IconsPanel"));
const KanbanPicker = lazy(() => import("./BoardKanban"));

const noSubscribe = () => () => {};
const noState = () => null;
const modeKey = (id: string) => `drawly-modo:${id}`;
function savedMode(board: Board): Mode {
  try {
    const mode = localStorage.getItem(modeKey(board.id));
    if (mode === "documento" || mode === "dividido" || mode === "quadro")
      return mode;
  } catch {
    /* The default works without storage. */
  }
  return board.documento?.principal ? "documento" : "quadro";
}

/** Someone asked for a document and never drew: there is no board to show. */
const textOnly = (board: Board, api: ExcalidrawImperativeAPI | null) =>
  !!board.documento?.principal && !api?.getSceneElements().length;

/** The board with everything around it: document, conversations and panels. */
export function Studio({
  board,
  userId,
  theme,
  api: editor,
  room,
  target,
  onBack,
  onRename,
  onOpenBoard,
  children,
}: {
  board: Board;
  userId: string;
  theme: "light" | "dark";
  api: ExcalidrawImperativeAPI | null;
  room: Collaboration | null;
  target: Target | null;
  onBack: () => void;
  onRename?: (title: string) => void;
  onOpenBoard: (id: string) => void;
  children: React.ReactNode;
}) {
  const live = useSyncExternalStore<ReturnType<
    Collaboration["getState"]
  > | null>(room?.subscribe ?? noSubscribe, room?.getState ?? noState);
  // Panels only get the editor after it received the saved drawing.
  const [ready, setReady] = useState<ExcalidrawImperativeAPI | null>(null);
  const api = ready === editor ? ready : null;
  useEffect(
    () => editor?.onEvent("editor:initialize", () => setReady(editor)),
    [editor],
  );
  const hold = usePhone();
  const [tools, setTools] = useState(false);
  const phone = tools ? null : hold;
  const [chosen, setModeState] = useState<Mode>(() =>
    // A result in the text never pulls the board next to a document.
    target?.kind === "document" && savedMode(board) === "quadro"
      ? "dividido"
      : savedMode(board),
  );
  // There is no side by side on a phone.
  const mode =
    phone && chosen === "dividido"
      ? "documento"
      : phone === "deitado"
        ? "quadro"
        : chosen;
  const [panel, setPanel] = useState<PanelName | null>(
    target?.kind === "comment"
      ? "comentarios"
      : hasStart(board.id)
        ? "ia"
        : null,
  );
  const [commenting, setCommenting] = useState(false);
  const [openThread, setOpenThread] = useState<string | null>(
    target?.kind === "comment" ? target.id : null,
  );
  const [lost, setLost] = useState<string | null>(null);
  const [laserOn, setLaser] = useState(false);
  const laser = laserOn && mode !== "quadro" && !phone;
  // The document answers whether there was something selected to talk about.
  const commentRef = useRef<(() => boolean) | null>(null);
  const [restoring, setRestoring] = useState<Blocks | null>(null);
  const [adding, setAdding] = useState("");
  const [canvas, setCanvas] = useState<HTMLElement | null>(null);
  const [peopleSlot, setPeopleSlot] = useState<HTMLElement | null>(null);
  const [preview, setPreview] = useState<AiRequest | null>(null);
  const [news, setNews] = useState(0);
  const { comments, error, reload } = useComments(board.id, news);
  const threads = useMemo(
    () =>
      threadsOf(comments).filter(
        (thread) => isConversation(thread) || thread.id === openThread,
      ),
    [comments, openThread],
  );
  const setMode = useCallback(
    (next: Mode) => {
      setModeState(next);
      try {
        localStorage.setItem(modeKey(board.id), next);
      } catch {
        /* Only the preference is lost. */
      }
    },
    [board.id],
  );
  const members = live?.room?.participantes;
  const people = useMemo(
    () => members ?? [{ id: userId, nome: "Você" }],
    [members, userId],
  );
  const mine = board.proprietario_id === userId;
  const readOnly = !mine && live?.room?.permissao !== "editor";

  useEffect(
    () => room?.listen("comentarios", () => setNews((value) => value + 1)),
    [room],
  );
  const changed = useCallback(() => void reload(), [reload]);
  // Reading a conversation clears its dot.
  const opened = threads.find((thread) => thread.id === openThread);
  const unread =
    !!opened && (opened.novo || opened.respostas.some((item) => item.novo));
  useEffect(() => {
    if (openThread && unread)
      void readThread(openThread)
        .then(reload)
        .catch(() => undefined);
  }, [openThread, unread, reload]);

  // Lands where the search or the comment pointed to.
  const landed = useRef(false);
  const showThread = useCallback(
    (thread: Thread) => {
      setOpenThread(thread.id);
      const anchor = thread.ancora;
      if (!anchor) return;
      if ("bloco" in anchor) {
        setModeState((current) =>
          current === "quadro" ? "dividido" : current,
        );
        return;
      }
      setModeState((current) =>
        current === "quadro" ? current : phone ? "quadro" : "dividido",
      );
      if (textOnly(board, api)) return setLost(thread.id);
      const piece = api
        ?.getSceneElements()
        .find((element) => element.id === anchor.elemento);
      const x = piece ? piece.x + (anchor.dx ?? 0) : anchor.x;
      const y = piece ? piece.y + (anchor.dy ?? 0) : anchor.y;
      api?.setViewport({
        target: { x: x - 40, y: y - 120, width: 420, height: 320 },
        fit: "none",
        animation: true,
      });
    },
    [api, phone, board],
  );
  useEffect(() => {
    if (!target || !api || landed.current) return;
    if (target.kind === "comment") {
      const thread = threads.find((item) => item.id === target.id);
      if (!thread) return;
      landed.current = true;
      const timer = setTimeout(() => showThread(thread), 100);
      return () => clearTimeout(timer);
    }
    if (target.kind !== "text") return;
    landed.current = true;
    const wanted = fold(target.term.trim());
    const found = api
      .getSceneElements()
      .filter(
        (element) =>
          (element.type === "text" &&
            fold(element.text.replace(/\n/g, " ")).includes(wanted)) ||
          (element.type === "frame" &&
            fold(element.name ?? "").includes(wanted)),
      );
    if (!found.length) return;
    showElements(api, [found[0]]);
    api.selection.select([found[0]]);
  }, [target, api, threads, showThread]);

  // The page and the bar take the color of the board: one sheet of paper.
  useEffect(() => {
    const page = canvas?.closest<HTMLElement>(".editor-page");
    if (!api || !page) return;
    const paint = () => {
      const paper = paperOf(api.getAppState().viewBackgroundColor, theme);
      if (paper) page.style.setProperty("--paper", paper);
      else page.style.removeProperty("--paper");
      page.classList.toggle("two-papers", !paper);
    };
    paint();
    return api.onChange(paint);
  }, [api, canvas, theme]);
  // What floats over the board keeps clear of what sits beside it.
  useEffect(() => {
    if (!canvas) return;
    const size = new ResizeObserver(() => {
      const { left, right, width } = canvas.getBoundingClientRect();
      const page = canvas.closest<HTMLElement>(".editor-page");
      page?.style.setProperty("--before", `${left}px`);
      page?.style.setProperty("--beside", `${innerWidth - right}px`);
      canvas.dataset.room = width < 1240 ? "small" : "";
    });
    size.observe(canvas);
    return () => size.disconnect();
  }, [canvas]);
  // The board opened, or got narrower or wider: show the drawing again.
  const before = useRef<Mode | null>(target ? mode : null);
  useEffect(() => {
    if (before.current === mode || !api || !canvas || phone) return;
    before.current = mode;
    if (mode === "documento") return;
    // The document arrives late and takes its share: wait for the last size.
    let timer: ReturnType<typeof setTimeout>;
    const size = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        size.disconnect();
        const elements = api.getSceneElements();
        if (elements.length) showElements(api, elements, false);
      }, 160);
    });
    size.observe(canvas);
    return () => {
      size.disconnect();
      clearTimeout(timer);
    };
  }, [mode, api, phone, canvas]);
  useEffect(() => {
    if (!commenting && !openThread) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setCommenting(false);
      setOpenThread(null);
    };
    // Outside of the conversation it folds back into its drop.
    const click = (event: PointerEvent) => {
      const spot = event.target as Element;
      if (
        !spot.closest(
          ".comment-pin, .doc-comment, .side-panel, .action-menu, dialog, .toolbar-extras, .studio-bar",
        )
      )
        setOpenThread(null);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", click, true);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", click, true);
    };
  }, [commenting, openThread]);

  useEffect(() => {
    if (mode === "quadro" || phone) return;
    const key = (event: KeyboardEvent) => {
      if (laser && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        return setLaser(false);
      }
      // The letter of the board, when nobody is writing.
      if (
        mode === "documento" &&
        event.target === document.body &&
        event.key.toLowerCase() === "k" &&
        !(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) &&
        !document.querySelector("dialog[open]")
      ) {
        event.preventDefault();
        setLaser(!laser);
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [mode, phone, laser]);

  // Nobody holds the keyboard, as when the board opens or a menu closes: the
  // shortcuts of the tools belong to the board.
  useEffect(() => {
    if (!canvas || mode === "documento" || phone) return;
    const key = (event: KeyboardEvent) => {
      if (event.target !== document.body || event.defaultPrevented) return;
      if (document.querySelector("dialog[open]")) return;
      const board = canvas.querySelector<HTMLElement>(".excalidraw-container");
      if (!board) return;
      board.focus();
      if (!board.dispatchEvent(new KeyboardEvent("keydown", event)))
        event.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [canvas, mode, phone]);

  const addToDocument = useCallback(
    (markdown: string) => {
      setAdding(markdown);
      if (mode === "quadro") setMode("dividido");
    },
    [mode, setMode],
  );
  const added = useCallback(() => setAdding(""), []);
  const github = useGitHub(board, api);
  const show = useCallback(
    (part: "documento" | "quadro") => {
      if (phone) setMode(part);
      else if (mode !== part) setMode("dividido");
    },
    [phone, mode, setMode],
  );
  const ai = useAi({
    board,
    userId,
    api,
    mode,
    show,
    rename: onRename,
    asks: phone === "retrato",
    repo: github.link?.repositorio ?? null,
    addToDocument,
  });
  const showIdea = useCallback(
    (proposta: Proposal | null) =>
      setPreview(
        proposta && {
          id: "github",
          quadro_id: board.id,
          texto: "",
          agente: "claude",
          situacao: "proposta",
          passos: [],
          resposta: "",
          proposta,
          criado_em: "",
        },
      ),
    [board.id],
  );
  const value: StudioValue = {
    codeNews: github.link ? (github.findings?.length ?? 0) : null,
    board,
    userId,
    theme,
    api,
    room,
    people,
    readOnly,
    mode,
    setMode,
    panel,
    setPanel,
    commenting,
    setCommenting,
    laser,
    setLaser: (on) => {
      // The caret would keep the keyboard, and Esc and K belong to the laser.
      if (on) (document.activeElement as HTMLElement | null)?.blur();
      setLaser(on);
    },
    openThread,
    setOpenThread,
    lostThread: !!openThread && lost === openThread,
    restoreDocument: (blocks) => {
      setRestoring(blocks);
      if (mode === "quadro") setMode("dividido");
    },
    onOpenBoard,
  };
  const restored = useCallback(() => setRestoring(null), []);
  const openCount = threads.filter((thread) => !thread.resolvido_em).length;
  const wait = <LoaderCircle className="spin doc-wait" aria-label="Abrindo" />;
  return (
    <StudioContext.Provider value={value}>
      {!phone && (
        <StudioBar
          onBack={onBack}
          openCount={openCount}
          peopleRef={setPeopleSlot}
          requests={ai.requests}
          unread={threads.some(
            (thread) =>
              thread.novo || thread.respostas.some((item) => item.novo),
          )}
          commentRef={commentRef}
        />
      )}
      <div
        className={`studio ${mode} ${phone ? `phone ${phone}` : ""} ${laser ? "laser" : ""}`}
      >
        {panel === "diagrama" && (
          <Suspense fallback={null}>
            <DiagramPanel />
          </Suspense>
        )}
        {mode !== "quadro" && (
          <Suspense fallback={wait}>
            <DocumentPane
              threads={threads}
              onCommentsChanged={reload}
              target={target}
              restoring={restoring}
              onRestored={restored}
              writer={ai.writer}
              adding={adding}
              onAdded={added}
              onRename={onRename}
              peopleSlot={peopleSlot}
              commentRef={commentRef}
              onLost={setLost}
            />
          </Suspense>
        )}
        {mode === "dividido" && <Divider />}
        <div
          className="editor-canvas"
          ref={setCanvas}
          inert={mode === "documento"}
        >
          {children}
          <CommentLayer threads={threads} onChanged={changed} />
          <ProposalLayer
            waiting={ai.preview ?? preview}
            still={!!phone}
            fast={ai.fast}
          />
          <LiveLayer stage={ai.stage} sketch={ai.sketch} />
          {!phone && <PhotoAction ai={ai} />}
          <ToolbarExtras canvas={canvas} />
          {api && <IconCommand api={api} />}
          <Suspense fallback={null}>
            {panel === "icones" && <IconsPanel />}
            {panel === "kanban" && <KanbanPicker />}
          </Suspense>
        </div>
        {phone === "retrato" ? (
          <PhoneStudio
            ai={ai}
            onBack={onBack}
            onTools={() => {
              setMode("quadro");
              setTools(true);
            }}
          />
        ) : (
          panel !== "ia" && <ProposalBar ai={ai} />
        )}
        {phone === "deitado" && <PhoneSheet />}
        {hold && tools && (
          <button className="phone-simple" onClick={() => setTools(false)}>
            Modo simples
          </button>
        )}
        {panel === "ia" && <AiPanel ai={ai} />}
        {panel === "github" && (
          <GitHubPanel github={github} ai={ai} onPreview={showIdea} />
        )}
        {panel === "camadas" && <LayersPanel />}
        {panel === "historico" && <HistoryPanel canvas={canvas} />}
        {panel === "comentarios" && (
          <CommentsPanel
            threads={threads}
            error={error}
            onOpen={(thread) => {
              if (phone) setPanel(null);
              showThread(thread);
            }}
            onChanged={changed}
          />
        )}
      </div>
    </StudioContext.Provider>
  );
}

function Divider() {
  return (
    <div
      className="studio-divider"
      role="separator"
      aria-orientation="vertical"
      aria-label="Largura do documento"
      onPointerDown={(event) => {
        event.preventDefault();
        const bar = event.currentTarget;
        const studio = bar.parentElement!;
        const bounds = studio.getBoundingClientRect();
        bar.setPointerCapture(event.pointerId);
        const move = (next: PointerEvent) =>
          studio.style.setProperty(
            "--doc",
            `${Math.min(70, Math.max(26, ((next.clientX - bounds.left) / bounds.width) * 100))}%`,
          );
        bar.addEventListener("pointermove", move);
        bar.addEventListener(
          "lostpointercapture",
          () => bar.removeEventListener("pointermove", move),
          { once: true },
        );
      }}
    />
  );
}

function PanelButton({
  name,
  label,
  instead,
  children,
}: {
  name: PanelName;
  label: string;
  /** Something better to do now than opening the panel. */
  instead?: () => boolean;
  children: React.ReactNode;
}) {
  const { panel, setPanel } = useStudio();
  return (
    <button
      className="chrome-button"
      aria-label={label}
      title={label}
      aria-pressed={panel === name}
      // What is selected in the text stays selected.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        if (!instead?.()) setPanel(panel === name ? null : name);
      }}
    >
      {children}
    </button>
  );
}
/** The one dark button: it opens the chat with Otto. */
function AskButton({ requests }: { requests: AiRequest[] }) {
  const { panel, setPanel, readOnly } = useStudio();
  if (readOnly) return null;
  return (
    <button
      className="ask-button"
      aria-label="Pedir ao Otto"
      aria-pressed={panel === "ia"}
      onClick={() => setPanel(panel === "ia" ? null : "ia")}
    >
      <AiFace mood={moodOf(requests)} size={24} />
      <span>Otto</span>
    </button>
  );
}
function StudioBar({
  onBack,
  openCount,
  peopleRef,
  requests,
  unread,
  commentRef,
}: {
  onBack: () => void;
  openCount: number;
  /** The document fills this place: it knows where each person is writing. */
  peopleRef: React.Ref<HTMLSpanElement>;
  requests: AiRequest[];
  unread: boolean;
  commentRef: React.RefObject<(() => boolean) | null>;
}) {
  const { board, mode, codeNews, laser, setLaser } = useStudio();
  return (
    <header className={`studio-bar ${mode}`}>
      <div className="bar-start">
        <button
          className="chrome-button"
          aria-label="Voltar"
          title="Voltar"
          onClick={onBack}
        >
          <ArrowLeft size={17} />
        </button>
        <ModeSwitch />
        {mode !== "quadro" && (
          <strong className="truncate">{board.titulo}</strong>
        )}
      </div>
      <div className="board-controls">
        {mode === "quadro" ? (
          <BoardPeople />
        ) : (
          <span className="doc-people-slot" ref={peopleRef} />
        )}
        {mode === "documento" && <CloudIndicator />}
        {!!codeNews && (
          <span className="code-button">
            <PanelButton name="github" label="GitHub: o código mudou">
              <GitBranch size={16} />
            </PanelButton>
            <i className="new-dot" />
          </span>
        )}
        {mode !== "quadro" && (
          <button
            className="chrome-button"
            aria-label="Ponteiro de laser"
            title={laser ? "Desligar o laser (Esc)" : "Ponteiro de laser (K)"}
            aria-pressed={laser}
            onClick={() => setLaser(!laser)}
          >
            <LaserIcon size={17} />
          </button>
        )}
        <span className="code-button">
          <PanelButton
            name="comentarios"
            label={mode === "quadro" ? "Comentários" : "Comentar"}
            instead={() => mode !== "quadro" && !!commentRef.current?.()}
          >
            <CommentDrop size={17} />
          </PanelButton>
          {unread && <i className="new-dot" />}
        </span>
        <BoardTools />
        {openCount > 0 && (
          <span className="sr-only">{openCount} conversas</span>
        )}
        <ShareControls
          onPrint={mode === "quadro" ? undefined : () => print()}
        />
        <AskButton requests={requests} />
      </div>
    </header>
  );
}

/** Who else is on the board now; choosing someone goes to where they are. */
function BoardPeople() {
  const { room, api, userId, people } = useStudio();
  const live = useSyncExternalStore<ReturnType<
    Collaboration["getState"]
  > | null>(room?.subscribe ?? noSubscribe, room?.getState ?? noState);
  const together = people.map((person) => person.id);
  const here = people.filter(
    (person) => person.id !== userId && live?.online.includes(person.id),
  );
  if (!here.length) return null;
  const face = (person: Person) => (
    <Avatar
      key={person.id}
      id={person.id}
      name={person.nome}
      color={colorOf(person.id, together)}
    />
  );
  return (
    <ActionMenu
      className="doc-people"
      label={`Aqui agora: ${here.map((person) => person.nome).join(", ")}`}
      items={here.map((person) => ({
        lead: face(person),
        label: person.nome,
        hint: "Ir até lá",
        onSelect: () => {
          const pointer = [
            ...(api?.getAppState().collaborators.values() ?? []),
          ].find((item) => item.id === person.id)?.pointer;
          if (pointer)
            api?.setViewport({
              target: {
                x: pointer.x - 300,
                y: pointer.y - 200,
                width: 600,
                height: 400,
              },
              fit: "none",
              animation: true,
            });
        },
      }))}
    >
      <span className="avatar-stack">{here.slice(0, 4).map(face)}</span>
    </ActionMenu>
  );
}
