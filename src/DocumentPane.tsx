import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import "@blocknote/mantine/style.css";
import { filterSuggestionItems } from "@blocknote/core/extensions";
import { pt } from "@blocknote/core/locales";
import { withCollaboration } from "@blocknote/core/yjs";
import { BlockNoteView } from "@blocknote/mantine";
import {
  FormattingToolbar,
  FormattingToolbarController,
  getDefaultReactSlashMenuItems,
  getFormattingToolbarItems,
  SuggestionMenuController,
  useComponentsContext,
  useCreateBlockNote,
} from "@blocknote/react";
import {
  Frame,
  LoaderCircle,
  MessageCircle,
  SquareKanban,
  Workflow,
} from "lucide-react";
import {
  applyAwarenessUpdate,
  Awareness,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from "y-protocols/awareness";
import { Avatar } from "./Avatar";
import { CommentCard, NewComment } from "./CommentCard";
import { documentSchema, type DocumentEditor } from "./documentBlocks";
import { documentImageUrl, storeDocumentImage } from "./lib/cloud";
import type { Anchor, Thread } from "./lib/comments";
import { diagramFromText } from "./lib/diagram";
import { putDiagram, showElements } from "./lib/diagramScene";
import {
  DocumentSync,
  fromBase64,
  toBase64,
  type Blocks,
} from "./lib/document";
import { colorOf } from "./lib/people";
import { fold, type Target } from "./lib/search";
import { when } from "./lib/when";
import { useStudio } from "./studioContext";

type TextAnchor = Extract<Anchor, { bloco: string }>;
const paint = (name: string, ranges: Range[]) => {
  // Marks text without touching the document. Older browsers go without.
  if (typeof Highlight === "undefined") return;
  if (ranges.length) CSS.highlights.set(name, new Highlight(...ranges));
  else CSS.highlights.delete(name);
};
function rangesOf(root: Element, text: string, first = false): Range[] {
  const wanted = fold(text);
  if (!wanted) return [];
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let flat = "";
  const starts: number[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    nodes.push(node);
    starts.push(flat.length);
    flat += [...node.data]
      .map((char) => fold(char).padEnd(char.length).slice(0, char.length))
      .join("");
  }
  const at = (offset: number, end: boolean): [Text, number] => {
    let index = starts.length - 1;
    while (
      index > 0 &&
      (end ? starts[index] >= offset : starts[index] > offset)
    )
      index--;
    return [nodes[index], offset - starts[index]];
  };
  for (
    let from = flat.indexOf(wanted);
    from >= 0 && ranges.length < 200;
    from = flat.indexOf(wanted, from + wanted.length)
  ) {
    const range = document.createRange();
    range.setStart(...at(from, false));
    range.setEnd(...at(from + wanted.length, true));
    ranges.push(range);
    if (first) break;
  }
  return ranges;
}

function useAwareness(sync: DocumentSync) {
  const { room } = useStudio();
  const awareness = useMemo(() => new Awareness(sync.doc), [sync]);
  useEffect(() => {
    if (!room) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const announce = () => {
      timer ??= setTimeout(() => {
        timer = undefined;
        void room
          .send("doc-cursor", {
            cursor: toBase64(
              encodeAwarenessUpdate(awareness, [awareness.clientID]),
            ),
          })
          .catch(() => undefined);
      }, 150);
    };
    const changed = (_: unknown, origin: unknown) => {
      if (origin !== "remote") announce();
    };
    awareness.on("update", changed);
    const leave = room.listen("doc-cursor", (payload) => {
      if (typeof payload?.cursor !== "string") return;
      try {
        applyAwarenessUpdate(awareness, fromBase64(payload.cursor), "remote");
      } catch {
        /* A broken cursor is not worth interrupting the text. */
      }
    });
    return () => {
      clearTimeout(timer);
      awareness.off("update", changed);
      leave();
      removeAwarenessStates(
        awareness,
        [...awareness.getStates().keys()].filter(
          (id) => id !== awareness.clientID,
        ),
        "remote",
      );
    };
  }, [room, awareness]);
  useEffect(() => () => awareness.destroy(), [awareness]);
  return awareness;
}

export interface DocumentPaneProps {
  threads: Thread[];
  onCommentsChanged: () => void;
  target: Target | null;
  restoring: Blocks | null;
  onRestored: () => void;
  /** Markdown that goes after everything already written. */
  adding: string;
  onAdded: () => void;
  onRename?: () => void;
}

export default function DocumentPane(props: DocumentPaneProps) {
  const { board, userId, room } = useStudio();
  const [sync, setSync] = useState<DocumentSync | null>(null);
  useEffect(() => {
    const next = new DocumentSync(board.id, userId);
    let alive = true;
    void next.load().then(() => {
      if (alive) setSync(next);
    });
    return () => {
      alive = false;
      setSync(null);
      void next.stop();
    };
  }, [board.id, userId]);
  useEffect(() => sync?.connect(room), [sync, room]);
  if (!sync)
    return (
      <div className="doc-wait">
        <LoaderCircle className="spin" aria-label="Abrindo documento" />
      </div>
    );
  return <DocumentText sync={sync} {...props} />;
}

function DocumentText({
  sync,
  threads,
  onCommentsChanged,
  target,
  restoring,
  onRestored,
  adding,
  onAdded,
  onRename,
}: DocumentPaneProps & { sync: DocumentSync }) {
  const studio = useStudio();
  const { board, userId, people, readOnly, api, theme, mode, openThread } =
    studio;
  const state = useSyncExternalStore(sync.subscribe, sync.getState);
  const awareness = useAwareness(sync);
  const room = people.map((person) => person.id);
  const scroller = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [outline, setOutline] = useState<
    { id: string; text: string; level: number }[]
  >([]);
  const [layout, setLayout] = useState(0);
  const [draft, setDraft] = useState<TextAnchor | null>(null);
  const failed = state.status === "error" && !sync.ready;
  const editor: DocumentEditor = useCreateBlockNote(
    withCollaboration({
      schema: documentSchema,
      dictionary: {
        ...pt,
        placeholders: {
          ...pt.placeholders,
          default: "Escreva, ou digite / para escolher",
          emptyDocument: "Escreva, ou digite / para escolher",
        },
      },
      tables: { headers: true, cellBackgroundColor: true },
      uploadFile: (file: File) => storeDocumentImage(board, file),
      resolveFileUrl: (url: string) => documentImageUrl(board, url),
      collaboration: {
        fragment: sync.fragment,
        provider: { awareness },
        user: {
          name: people.find((person) => person.id === userId)?.nome ?? "Alguém",
          color: colorOf(userId, room),
        },
        showCursorLabels: "activity" as const,
      },
    }),
    [sync],
  );
  useEffect(() => {
    sync.readWith(() => editor.document as unknown as Blocks);
  }, [sync, editor]);
  // Headings on the left, and where each conversation goes.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const read = () => {
      const found: typeof outline = [];
      editor.forEachBlock((block) => {
        if (block.type === "heading") {
          const text = (block.content as { text?: string }[])
            .map((part) => part.text ?? "")
            .join("");
          if (text)
            found.push({ id: block.id, text, level: block.props.level });
        }
        return true;
      });
      setOutline(found);
      setLayout((value) => value + 1);
    };
    read();
    const stop = editor.onChange(() => {
      clearTimeout(timer);
      timer = setTimeout(read, 250);
    });
    const size = new ResizeObserver(() => setLayout((value) => value + 1));
    if (page.current) size.observe(page.current);
    return () => {
      clearTimeout(timer);
      stop?.();
      size.disconnect();
    };
  }, [editor]);
  useEffect(() => {
    if (!restoring || readOnly) return;
    editor.replaceBlocks(
      editor.document,
      restoring as Parameters<typeof editor.insertBlocks>[0],
    );
    onRestored();
  }, [restoring, readOnly, editor, onRestored]);
  const lastAdded = useRef("");
  useEffect(() => {
    if (lastAdded.current === adding || readOnly) return;
    lastAdded.current = adding;
    if (!adding) return;
    const blocks = editor.tryParseMarkdownToBlocks(adding);
    const last = editor.document.at(-1);
    const empty =
      last?.type === "paragraph" && !(last.content as unknown[]).length;
    if (last && blocks.length) {
      if (empty) editor.replaceBlocks([last], blocks);
      else editor.insertBlocks(blocks, last, "after");
    }
    onAdded();
  }, [adding, readOnly, editor, onAdded]);

  const blockNode = (id: string) =>
    page.current?.querySelector<HTMLElement>(
      `[data-node-type="blockContainer"][data-id="${CSS.escape(id)}"]`,
    );
  const goTo = (id: string) =>
    blockNode(id)?.scrollIntoView({ block: "center", behavior: "smooth" });
  useEffect(() => {
    if (target?.kind !== "document" || !page.current) return;
    const root = page.current;
    const timer = setTimeout(() => {
      const ranges = rangesOf(root, target.term);
      paint("doc-busca", ranges);
      ranges[0]?.startContainer.parentElement?.scrollIntoView({
        block: "center",
      });
    }, 250);
    return () => {
      clearTimeout(timer);
      paint("doc-busca", []);
    };
  }, [target]);
  const pinned = threads.filter(
    (thread) =>
      thread.ancora &&
      "bloco" in thread.ancora &&
      (!thread.resolvido_em || thread.id === openThread),
  );
  const [spots, setSpots] = useState(new Map<string, number>());
  useEffect(() => {
    const top = page.current?.getBoundingClientRect().top ?? 0;
    const marks: Range[] = [];
    const next = new Map<string, number>();
    const entries: [string, TextAnchor][] = pinned.map((thread) => [
      thread.id,
      thread.ancora as TextAnchor,
    ]);
    if (draft) entries.push(["", draft]);
    for (const [id, anchor] of entries) {
      const node = blockNode(anchor.bloco);
      if (!node) continue;
      const found = rangesOf(node, anchor.trecho, true);
      marks.push(...found);
      next.set(id, (found[0] ?? node).getBoundingClientRect().top - top);
    }
    paint("doc-comentario", marks);
    const frame = requestAnimationFrame(() => setSpots(next));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- positions change with the text, the size and the conversations
  }, [layout, threads, openThread, draft]);
  useEffect(() => () => paint("doc-comentario", []), []);
  const opened = pinned.find((thread) => thread.id === openThread);
  useEffect(() => {
    if (opened) goTo((opened.ancora as TextAnchor).bloco);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when another conversation opens
  }, [opened?.id]);

  const insert = (block: Parameters<typeof editor.insertBlocks>[0][number]) => {
    const { block: here } = editor.getTextCursorPosition();
    const empty = Array.isArray(here.content) && !here.content.length;
    if (empty) editor.replaceBlocks([here], [block, { type: "paragraph" }]);
    else editor.insertBlocks([block], here, "after");
  };
  const excerpt = () => {
    const elements = api?.getSceneElements() ?? [];
    const selected = api?.getAppState().selectedElementIds ?? {};
    const ids = elements
      .filter((element) => selected[element.id])
      .map((element) => element.id);
    const frame = elements.find(
      (element) => element.type === "frame" && ids.includes(element.id),
    );
    insert({
      type: "trecho",
      props: {
        pecas: ids.join(","),
        titulo:
          (frame?.type === "frame" && frame.name) ||
          (ids.length ? "Trecho do quadro" : board.titulo),
      },
    });
  };
  const ours = [
    {
      title: "Kanban",
      subtext: "O mesmo do quadro, ao vivo",
      aliases: ["kanban", "tarefas", "cartões"],
      group: "Drawly",
      icon: <SquareKanban size={18} strokeWidth={1.6} />,
      onItemClick: () => insert({ type: "kanban" }),
    },
    {
      title: "Diagrama por texto",
      subtext: "Escreva, ele desenha",
      aliases: ["diagrama", "fluxo", "desenho"],
      group: "Drawly",
      icon: <Workflow size={18} strokeWidth={1.6} />,
      onItemClick: () => insert({ type: "diagrama" }),
    },
    {
      title: "Trecho do quadro",
      subtext: "O que está selecionado, ou o quadro todo",
      aliases: ["trecho", "quadro", "desenho"],
      group: "Drawly",
      icon: <Frame size={18} strokeWidth={1.6} />,
      onItemClick: excerpt,
    },
  ];
  const faces = people.filter((person) => person.id !== userId);
  const spotOf = (id: string) => ({ top: spots.get(id) ?? 0 });
  return (
    <div className={`doc-scroll ${mode}`} ref={scroller}>
      {outline.length > 1 && (
        <nav className="doc-outline" aria-label="Neste documento">
          {outline.map((item) => (
            <button
              key={item.id}
              className="truncate"
              data-level={item.level}
              onClick={() => goTo(item.id)}
            >
              {item.text}
            </button>
          ))}
        </nav>
      )}
      <article
        className="doc-page"
        ref={page}
        onKeyDown={(event) => event.stopPropagation()}
        onKeyUp={(event) => event.stopPropagation()}
        onPaste={(event) => event.stopPropagation()}
        onCopy={(event) => event.stopPropagation()}
        onCut={(event) => event.stopPropagation()}
      >
        <h1 onDoubleClick={onRename}>{board.titulo}</h1>
        <p className="doc-by">
          <Avatar
            name={people.find((person) => person.id === userId)?.nome ?? "Você"}
          />
          {faces.slice(0, 4).map((person) => (
            <Avatar
              key={person.id}
              name={person.nome}
              color={colorOf(person.id, room)}
            />
          ))}
          <span role="status">
            {state.status === "saving"
              ? "Salvando"
              : state.status === "offline"
                ? "Sem internet. O texto está guardado neste navegador."
                : state.status === "error"
                  ? state.message
                  : `Editado ${when(sync.savedAt || board.atualizado_em)}`}
          </span>
        </p>
        {failed ? (
          <button onClick={() => location.reload()}>Tentar de novo</button>
        ) : (
          <BlockNoteView
            editor={editor}
            theme={theme}
            editable={!readOnly}
            slashMenu={false}
            formattingToolbar={false}
          >
            <SuggestionMenuController
              triggerCharacter="/"
              getItems={async (query) =>
                filterSuggestionItems(
                  [
                    ...ours,
                    ...getDefaultReactSlashMenuItems(editor).filter(
                      (item) => item.title !== "Emoji",
                    ),
                  ],
                  query,
                )
              }
            />
            <FormattingToolbarController
              formattingToolbar={() => (
                <FormattingToolbar>
                  {getFormattingToolbarItems().filter(
                    (item) => !/align|nest/i.test(String(item.key)),
                  )}
                  <TextActions
                    onComment={() => {
                      const selected = editor.getSelectedText().trim();
                      const block =
                        editor.getSelection()?.blocks[0] ??
                        editor.getTextCursorPosition().block;
                      setDraft({
                        bloco: block.id,
                        trecho: selected.split("\n")[0].slice(0, 300),
                      });
                    }}
                    onDraw={() => {
                      const text = editor.getSelectedText();
                      if (!api || !text.trim()) return;
                      if (mode === "documento") studio.setMode("dividido");
                      void putDiagram(
                        api,
                        diagramFromText(text),
                        `d${crypto.randomUUID().slice(0, 8)}`,
                        { select: true },
                      ).then((elements) => showElements(api, elements));
                    }}
                  />
                </FormattingToolbar>
              )}
            />
          </BlockNoteView>
        )}
        <div className="doc-comments">
          {pinned
            .filter((thread) => spots.has(thread.id))
            .map((thread) =>
              thread.id === openThread ? (
                <div
                  key={thread.id}
                  className="doc-comment open"
                  style={spotOf(thread.id)}
                >
                  <CommentCard thread={thread} onChanged={onCommentsChanged} />
                </div>
              ) : (
                <button
                  key={thread.id}
                  className="doc-comment"
                  style={spotOf(thread.id)}
                  aria-label={`Conversa de ${thread.autor}`}
                  onClick={() => studio.setOpenThread(thread.id)}
                >
                  <Avatar
                    name={thread.autor}
                    color={
                      thread.autor_id === userId
                        ? undefined
                        : colorOf(thread.autor_id, room)
                    }
                  />
                </button>
              ),
            )}
          {draft && spots.has("") && (
            <div className="doc-comment open" style={spotOf("")}>
              <NewComment
                anchor={draft}
                onDone={(id) => {
                  setDraft(null);
                  if (!id) return;
                  studio.setOpenThread(id);
                  onCommentsChanged();
                }}
              />
            </div>
          )}
        </div>
      </article>
    </div>
  );
}

function TextActions({
  onComment,
  onDraw,
}: {
  onComment: () => void;
  onDraw: () => void;
}) {
  const Button = useComponentsContext()!.FormattingToolbar.Button;
  return (
    <>
      <Button
        key="comentar"
        className="bn-button"
        mainTooltip="Comentar"
        label="Comentar"
        icon={<MessageCircle size={16} strokeWidth={1.6} />}
        onClick={onComment}
      >
        Comentar
      </Button>
      <Button
        key="desenho"
        className="bn-button"
        mainTooltip="Virar desenho"
        label="Virar desenho"
        icon={<Workflow size={16} strokeWidth={1.6} />}
        onClick={onDraw}
      >
        Virar desenho
      </Button>
    </>
  );
}
