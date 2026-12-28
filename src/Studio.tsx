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
import {
  ArrowLeft,
  GitBranch,
  History,
  LoaderCircle,
  MessageCircle,
} from "lucide-react";
import { IconCommand } from "./IconCommand";
import { AiMark } from "./AiMark";
import { AiPanel } from "./AiPanel";
import { CommentLayer } from "./CommentLayer";
import { CommentsPanel } from "./CommentsPanel";
import { CloudIndicator } from "./EditorChrome";
import { GitHubPanel } from "./GitHubPanel";
import { HistoryPanel } from "./HistoryPanel";
import { LayersPanel, PhotoAction } from "./LayersPanel";
import { PhoneSheet } from "./PhoneSheet";
import { PhoneStudio } from "./PhoneStudio";
import { ProposalBar, ProposalLayer } from "./ProposalLayer";
import { ShareControls, ThemeToggle } from "./Sharing";
import { ModeSwitch, ToolbarExtras } from "./ToolbarExtras";
import type { Collaboration } from "./lib/collaboration";
import {
  readThread,
  threadsOf,
  useComments,
  type Thread,
} from "./lib/comments";
import { showElements } from "./lib/diagramScene";
import type { Blocks } from "./lib/document";
import type { Board } from "./lib/model";
import { usePhone } from "./lib/phone";
import { fold, type Target } from "./lib/search";
import {
  StudioContext,
  useStudio,
  type Mode,
  type PanelName,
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
  onRename?: () => void;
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
    target?.kind === "document" ? "dividido" : savedMode(board),
  );
  // There is no side by side on a phone.
  const mode =
    phone && chosen === "dividido"
      ? "documento"
      : phone === "deitado"
        ? "quadro"
        : chosen;
  const [panel, setPanel] = useState<PanelName | null>(
    target?.kind === "comment" ? "comentarios" : null,
  );
  const [commenting, setCommenting] = useState(false);
  const [openThread, setOpenThread] = useState<string | null>(
    target?.kind === "comment" ? target.id : null,
  );
  const [restoring, setRestoring] = useState<Blocks | null>(null);
  const [adding, setAdding] = useState("");
  const [canvas, setCanvas] = useState<HTMLElement | null>(null);
  const [peopleSlot, setPeopleSlot] = useState<HTMLElement | null>(null);
  const [preview, setPreview] = useState<AiRequest | null>(null);
  const [news, setNews] = useState(0);
  const { comments, error, reload } = useComments(board.id, news);
  const threads = useMemo(() => threadsOf(comments), [comments]);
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
  const changed = useCallback(() => {
    void reload();
  }, [reload]);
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
    [api, phone],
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

  // With less room the corner keeps only what matters most.
  useEffect(() => {
    if (!canvas) return;
    const size = new ResizeObserver(() => {
      const { width, right } = canvas.getBoundingClientRect();
      canvas
        .closest<HTMLElement>(".editor-page")
        ?.style.setProperty("--beside", `${innerWidth - right}px`);
      canvas.dataset.room =
        width < 1200 ? "tight small" : width < 1420 ? "tight" : "";
    });
    size.observe(canvas);
    return () => size.disconnect();
  }, [canvas]);
  // The board opened, or got narrower or wider: show the drawing again.
  const before = useRef<Mode | null>(target ? mode : null);
  useEffect(() => {
    if (before.current === mode || !api || phone) return;
    before.current = mode;
    if (mode === "documento") return;
    const timer = setTimeout(() => {
      const elements = api.getSceneElements();
      if (elements.length) showElements(api, elements);
    }, 80);
    return () => clearTimeout(timer);
  }, [mode, api, phone]);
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
          ".comment-pin, .doc-comment, .side-panel, .action-menu, dialog, .toolbar-extras",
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

  const addToDocument = useCallback(
    (markdown: string) => {
      setAdding(markdown);
      if (mode === "quadro") setMode("dividido");
    },
    [mode, setMode],
  );
  const added = useCallback(() => setAdding(""), []);
  const ai = useAi({ board, userId, api, addToDocument });

  const github = useGitHub(board, api);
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
    setCommenting: (on) => {
      if (on && mode === "documento") setMode("dividido");
      setCommenting(on);
    },
    openThread,
    setOpenThread,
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
      {mode !== "quadro" && !phone && (
        <DocumentBar
          onBack={onBack}
          openCount={openCount}
          peopleRef={setPeopleSlot}
        />
      )}
      <div className={`studio ${mode} ${phone ? `phone ${phone}` : ""}`}>
        {panel === "diagrama" && (
          <Suspense fallback={null}>
            <DiagramPanel />
          </Suspense>
        )}
        {mode !== "quadro" && (
          <Suspense fallback={wait}>
            <DocumentPane
              threads={threads}
              onCommentsChanged={changed}
              target={target}
              restoring={restoring}
              onRestored={restored}
              adding={adding}
              onAdded={added}
              onRename={onRename}
              peopleSlot={peopleSlot}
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
          <ProposalLayer waiting={ai.waiting ?? preview} still={!!phone} />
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
          <ProposalBar ai={ai} />
        )}
        {phone === "deitado" && <PhoneSheet />}
        {hold && tools && (
          <button className="phone-simple" onClick={() => setTools(false)}>
            Modo simples
          </button>
        )}
        {panel === "ia" && <AiPanel ai={ai} />}
        {panel === "github" && (
          <GitHubPanel github={github} onPreview={showIdea} />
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
  children,
}: {
  name: PanelName;
  label: string;
  children: React.ReactNode;
}) {
  const { panel, setPanel } = useStudio();
  return (
    <button
      className="chrome-button"
      aria-label={label}
      title={label}
      aria-pressed={panel === name}
      onClick={() => setPanel(panel === name ? null : name)}
    >
      {children}
    </button>
  );
}
/** The one dark button: it asks the AI of the person. */
export function AskButton() {
  const { panel, setPanel, readOnly } = useStudio();
  if (readOnly) return null;
  return (
    <button
      className="ask-button"
      aria-label="Pedir à IA"
      aria-pressed={panel === "ia"}
      onClick={() => setPanel(panel === "ia" ? null : "ia")}
    >
      <AiMark />
      <span>Pedir à IA</span>
    </button>
  );
}
/** What the corner of the board and the bar of the document have in common. */
export function StudioButtons() {
  const { codeNews } = useStudio();
  return (
    <>
      {codeNews !== null && (
        <span className="code-button">
          <PanelButton
            name="github"
            label={codeNews ? "GitHub: o código mudou" : "GitHub"}
          >
            <GitBranch size={16} />
          </PanelButton>
          {codeNews > 0 && <i className="new-dot" />}
        </span>
      )}
      <PanelButton name="historico" label="Histórico">
        <History size={16} />
      </PanelButton>
      <PanelButton name="comentarios" label="Comentários">
        <MessageCircle size={16} />
      </PanelButton>
    </>
  );
}

function DocumentBar({
  onBack,
  openCount,
  peopleRef,
}: {
  onBack: () => void;
  openCount: number;
  /** The document fills this place: it knows where each person is writing. */
  peopleRef: React.Ref<HTMLSpanElement>;
}) {
  const { board, mode } = useStudio();
  return (
    <header className="document-bar">
      <button className="icon-button" aria-label="Voltar" onClick={onBack}>
        <ArrowLeft size={18} />
      </button>
      <strong className="truncate">{board.titulo}</strong>
      <ModeSwitch />
      <div className="board-controls">
        <span className="doc-people-slot" ref={peopleRef} />
        {mode === "documento" && <CloudIndicator />}
        <ThemeToggle />
        <StudioButtons />
        {openCount > 0 && (
          <span className="sr-only">{openCount} conversas</span>
        )}
        <ShareControls onPrint={() => print()} />
        <AskButton />
      </div>
    </header>
  );
}
