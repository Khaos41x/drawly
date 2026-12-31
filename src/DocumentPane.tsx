import { Scene } from "./Art";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import "@blocknote/mantine/style.css";
import "./document.css";
import {
  insertOrUpdateBlockForSlashMenu,
  type SuggestionMenuOptions,
} from "@blocknote/core/extensions";
import { pt } from "@blocknote/core/locales";
import { withCollaboration } from "@blocknote/core/yjs";
import { BlockNoteView } from "@blocknote/mantine";
import {
  FormattingToolbarController,
  LinkToolbarController,
  SideMenuController,
  SuggestionMenuController,
  useCreateBlockNote,
} from "@blocknote/react";
import { Frame, LoaderCircle, SquareKanban, Workflow } from "lucide-react";
import { DocumentLaser } from "./DocumentLaser";
import { DocumentOutline, type OutlineItem } from "./DocumentOutline";
import { AI_NAME } from "./lib/ai";
import { createPortal } from "react-dom";
import { Avatar } from "./Avatar";
import { CommentCard, NewComment } from "./CommentCard";
import {
  documentSchema,
  ExcerptContext,
  type DocumentEditor,
  type ExcerptBlock,
} from "./documentBlocks";
import {
  BlockHandle,
  CommentContext,
  handlePosition,
  SlashMenu,
  TextToolbar,
  textItems,
  type NewBlock,
  type SlashItem,
} from "./DocumentMenus";
import {
  mentionOpens,
  pasteBoardLink,
  PlainLinkToolbar,
  useMentions,
} from "./DocumentMentions";
import {
  AuthorMarks,
  AuthorNames,
  goToPerson,
  PeopleMenu,
  SyncContext,
} from "./DocumentPeople";
import { Stroke } from "./Stroke";
import { documentImageUrl, storeDocumentImage } from "./lib/cloud";
import type { Thread } from "./lib/comments";
import type { DocWriter } from "./lib/docWriter";
import { DocumentSync, matchItems, textOf, type Blocks } from "./lib/document";
import { colorOf } from "./lib/people";
import { peerCursors, peerSelections } from "./lib/peers";
import { separateLines, shortcuts } from "./lib/shortcuts";
import { fold, type Target } from "./lib/search";
import {
  anchoredRange,
  blockAnchor,
  selectedAnchor,
  type TextAnchor,
} from "./lib/textAnchor";
import { when } from "./lib/when";
import { useStudio } from "./studioContext";
import { useBlockSelection } from "./useBlockSelection";

const ExcerptPicker = lazy(() => import("./ExcerptPicker"));

/** Plain text from another program: each line becomes a paragraph. */
const pastedLines = (event: ClipboardEvent) => {
  const data = event.clipboardData;
  if (!data || data.types.some((type) => type !== "text/plain")) return "";
  const text = data.getData("text/plain");
  const separated = separateLines(text);
  return separated === text ? "" : separated;
};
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

const words = {
  ...pt,
  placeholders: {
    ...pt.placeholders,
    emptyDocument: "Comece a escrever, ou digite / para escolher um bloco",
    default: "Escreva, ou digite / para escolher",
    heading: "Título",
    bulletListItem: "Item",
    numberedListItem: "Item",
    checkListItem: "Tarefa",
    toggleListItem: "Título do dobrável",
    quote: "Citação",
  },
  side_menu: {
    add_block_label: "Adicionar bloco",
    drag_handle_label: "Arraste para mover, clique para abrir o menu",
  },
  link_toolbar: {
    ...pt.link_toolbar,
    edit: { text: "Editar", tooltip: "Editar link" },
    form: { title_placeholder: "Texto", url_placeholder: "Cole o endereço" },
  },
  file_panel: {
    ...pt.file_panel,
    upload: {
      ...pt.file_panel.upload,
      title: "Do computador",
      file_placeholder: {
        ...pt.file_panel.upload.file_placeholder,
        image: "Escolher imagem",
      },
      upload_error: "A imagem não foi enviada. Tente de novo.",
    },
    embed: {
      ...pt.file_panel.embed,
      title: "Da internet",
      embed_button: {
        ...pt.file_panel.embed.embed_button,
        image: "Usar esta imagem",
      },
      url_placeholder: "Cole o endereço da imagem",
    },
  },
  toggle_blocks: {
    ...pt.toggle_blocks,
    add_block_button: "Vazio. Clique para escrever aqui dentro.",
  },
};
/** "e/ou", "km/h" and 24/12 are text: the menu needs a space before it. */
const slashOpens: SuggestionMenuOptions["shouldOpen"] = ({
  selection: { $from },
}) =>
  !$from.parent.type.isInGroup("tableContent") &&
  /(^|\s)$/.test($from.parent.textBetween(0, $from.parentOffset, "", "x"));

export interface DocumentPaneProps {
  threads: Thread[];
  onCommentsChanged: () => Promise<void>;
  target: Target | null;
  restoring: Blocks | null;
  onRestored: () => void;
  /** Otto writing right now. */
  writer: DocWriter | null;
  /** Markdown that goes after everything already written. */
  adding: string;
  onAdded: () => void;
  onRename?: (title: string) => void;
  /** Where the people appear, in the bar above; on the phone there is none. */
  peopleSlot: HTMLElement | null;
  /** The button of the bar asks here first: true when it became a comment. */
  commentRef: React.RefObject<(() => boolean) | null>;
  /** The open conversation, when its block is no longer on the page. */
  onLost: (id: string | null) => void;
}

/** The title is written right on the page, like the rest of it. */
function Title({
  text,
  onSave,
  onLeave,
}: {
  text: string;
  onSave?: (title: string) => void;
  /** Enter goes on to the text. */
  onLeave: () => void;
}) {
  const field = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const title = field.current!;
    if (document.activeElement !== title) title.textContent = text;
  }, [text]);
  if (!onSave) return <h1 ref={field} />;
  return (
    <h1
      ref={field}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      aria-label="Título"
      spellCheck={false}
      onFocus={() => {
        // A name nobody chose goes away with the first letter.
        if (text === "Sem título")
          setTimeout(() => getSelection()?.selectAllChildren(field.current!));
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") {
          event.currentTarget.textContent = text;
          event.currentTarget.blur();
        }
        if (event.key !== "Enter") return;
        event.preventDefault();
        event.currentTarget.blur();
        onLeave();
      }}
      onBlur={(event) => {
        const typed = event.currentTarget
          .textContent!.replace(/\s+/g, " ")
          .trim()
          .slice(0, 200);
        event.currentTarget.textContent = typed || text;
        if (typed && typed !== text) onSave(typed);
      }}
    />
  );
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
        <LoaderCircle
          className="spin"
          size={20}
          aria-label="Abrindo documento"
        />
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
  writer,
  adding,
  onAdded,
  onRename,
  peopleSlot,
  commentRef,
  onLost,
}: DocumentPaneProps & { sync: DocumentSync }) {
  const studio = useStudio();
  const { board, userId, people, readOnly, theme, mode, openThread } = studio;
  const state = useSyncExternalStore(sync.subscribe, sync.getState);
  const { room } = studio;
  const studioRef = useRef(studio);
  useEffect(() => {
    studioRef.current = studio;
  });
  const scroller = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [layout, setLayout] = useState(0);
  const [draft, setDraft] = useState<TextAnchor | null>(null);
  const [blank, setBlank] = useState(false);
  const [showAuthors, setShowAuthors] = useState(false);
  const [peeked, setPeeked] = useState<string | null>(null);
  // The excerpt being chosen: a new one, or a block that changes its own.
  const [picking, setPicking] = useState<ExcerptBlock | "new" | null>(null);
  const failed = !sync.ready;
  // The bar only repeats the title once it scrolled out of the page.
  useEffect(() => {
    const title = page.current?.querySelector("h1");
    const whole = page.current?.closest<HTMLElement>(".editor-page");
    if (!title || !whole) return;
    const seen = new IntersectionObserver(([entry]) =>
      whole.classList.toggle("title-away", !entry.isIntersecting),
    );
    seen.observe(title);
    return () => {
      seen.disconnect();
      whole.classList.remove("title-away");
    };
  }, []);
  const me = useMemo(
    () => ({
      id: userId,
      name: people.find((person) => person.id === userId)?.nome ?? "Alguém",
      color: colorOf(
        userId,
        people.map((person) => person.id),
      ),
    }),
    [people, userId],
  );
  const openLink = useRef<(event: MouseEvent) => void>(() => {});
  const cursors = useMemo(() => peerCursors(sync.awareness), [sync]);
  useEffect(() => cursors.listen(), [cursors]);
  const editor: DocumentEditor = useCreateBlockNote(
    // eslint-disable-next-line react-hooks/refs -- only read on a click
    withCollaboration({
      schema: documentSchema,
      dictionary: words,
      // It animates every change of block, and the caret slides along.
      disableExtensions: ["previousBlockType"],
      extensions: [shortcuts(), peerSelections(sync.awareness)],
      pasteHandler: ({ event, editor, defaultPasteHandler }) => {
        const code = editor.getTextCursorPosition().block.type === "codeBlock";
        if (!code && pasteBoardLink(event, editor as DocumentEditor))
          return true;
        const text = !code && pastedLines(event);
        if (!text) return defaultPasteHandler();
        editor.pasteMarkdown(text);
        return true;
      },
      links: { onClick: (event) => openLink.current(event) },
      dropCursor: { width: 3, color: false },
      tables: { headers: true, cellBackgroundColor: true },
      uploadFile: (file: File) => storeDocumentImage(board, file),
      resolveFileUrl: (url: string) => documentImageUrl(board, url),
      collaboration: {
        fragment: sync.fragment,
        provider: { awareness: sync.awareness },
        user: me,
        showCursorLabels: "activity" as const,
        renderCursor: cursors.render,
      },
    }),
    [sync],
  );
  useEffect(() => {
    sync.readWith(() => editor.document as unknown as Blocks);
  }, [sync, editor]);
  // The names arrive after the page opens.
  useEffect(() => {
    sync.awareness.setLocalStateField("user", me);
  }, [sync, me]);
  const mentions = useMentions(editor);
  const follow = mentions.follow;
  useEffect(() => {
    openLink.current = (event) =>
      follow(event, (person) => goToPerson(sync, editor, person));
  }, [follow, sync, editor]);
  // Headings on the left, and where each conversation goes.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const read = () => {
      const found: typeof outline = [];
      editor.forEachBlock((block) => {
        if (block.type === "heading") {
          const text = textOf({ content: block.content }).trim();
          if (text)
            found.push({ id: block.id, text, level: block.props.level });
        }
        return true;
      });
      // Most letters typed change no heading: the outline then rests.
      setOutline((last) =>
        JSON.stringify(last) === JSON.stringify(found) ? last : found,
      );
      setBlank(editor.isEmpty);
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
    // "> [!nota]" is a quote with a gray ground here.
    const blocks = editor
      .tryParseMarkdownToBlocks(
        adding.replace(/^>\s*\[!\w+\]\s*/gm, "> \u2063"),
      )
      .map((block) => {
        const start =
          block.type === "quote" && (block.content as { text?: string }[])[0];
        if (!start || !start.text?.startsWith("\u2063")) return block;
        start.text = start.text.slice(1);
        return {
          ...block,
          props: { ...block.props, backgroundColor: "gray" as const },
        } as typeof block;
      });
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
  const caret = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!writer || readOnly) return;
    const root = scroller.current!;
    // Whoever goes up to read is left alone until the end is in sight again.
    let following = true;
    const stop = (event: WheelEvent) => {
      if (event.deltaY < 0) following = false;
    };
    root.addEventListener("wheel", stop, { passive: true });
    const detach = writer.attach(editor, (id) => {
      const mark = caret.current!;
      const text =
        id && blockNode(id)?.querySelector<HTMLElement>(".bn-block-content");
      mark.hidden = !text;
      if (!text) return;
      const range = document.createRange();
      range.selectNodeContents(
        text.querySelector(".bn-inline-content") ?? text,
      );
      const end = [...range.getClientRects()].at(-1);
      const box = text.getBoundingClientRect();
      const { left, top } = page.current!.getBoundingClientRect();
      const at = end?.height
        ? end
        : { right: box.left, top: box.top + 4, height: 24 };
      mark.style.height = `${at.height}px`;
      mark.style.transform = `translate(${at.right - left}px, ${at.top - top}px)`;
      const view = root.getBoundingClientRect();
      const below = at.top + at.height - (view.bottom - 140);
      if (below < 0 && at.top > view.top) following = true;
      if (following && below > 0) root.scrollTop += Math.ceil(below / 5);
    });
    return () => {
      root.removeEventListener("wheel", stop);
      detach();
    };
  }, [writer, editor, readOnly]);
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
  const marked = useRef(new Map<string, Range>());
  const comment = useCallback(
    (block?: string) => {
      const anchor = block
        ? blockAnchor(editor, block)
        : selectedAnchor(editor);
      if (!anchor || !sync.ready) return false;
      studioRef.current.setOpenThread(null);
      setDraft(anchor);
      return true;
    },
    [editor, sync],
  );
  useEffect(() => {
    commentRef.current = comment;
    const key = (event: KeyboardEvent) => {
      if (
        !(event.ctrlKey || event.metaKey) ||
        !event.shiftKey ||
        event.key.toLowerCase() !== "m" ||
        !editor.domElement?.contains(document.activeElement)
      )
        return;
      event.preventDefault();
      if (!comment()) comment(editor.getTextCursorPosition().block.id);
    };
    window.addEventListener("keydown", key, true);
    return () => {
      commentRef.current = null;
      window.removeEventListener("keydown", key, true);
    };
  }, [comment, commentRef, editor]);
  /** The words of a conversation open it. */
  const openMarked = ({ clientX, clientY, target }: React.MouseEvent) => {
    if (
      !getSelection()?.isCollapsed ||
      (target as Element).closest("a, button")
    )
      return;
    for (const [id, range] of marked.current)
      for (const box of range.getClientRects())
        if (
          clientX >= box.left &&
          clientX <= box.right &&
          clientY >= box.top &&
          clientY <= box.bottom
        )
          return studio.setOpenThread(id);
  };
  // How far an open conversation may go over the empty side of the page.
  const [side, setSide] = useState(0);
  useEffect(() => {
    const root = scroller.current!;
    const size = new ResizeObserver(() =>
      setSide(
        Math.max(
          0,
          Math.min(
            282,
            (root.clientWidth - (page.current?.offsetWidth ?? 0)) / 2 - 52,
          ),
        ),
      ),
    );
    size.observe(root);
    return () => size.disconnect();
  }, []);
  useEffect(() => {
    const top = page.current?.getBoundingClientRect().top ?? 0;
    const marks: Range[] = [];
    const next = new Map<string, number>();
    const open: Range[] = [];
    const entries: [string, TextAnchor][] = pinned.map((thread) => [
      thread.id,
      thread.ancora as TextAnchor,
    ]);
    if (draft) entries.push(["", draft]);
    marked.current = new Map();
    for (const [id, anchor] of entries) {
      const node = blockNode(anchor.bloco);
      const found =
        anchoredRange(editor, anchor) ??
        (node && rangesOf(node, anchor.trecho, true)[0]);
      const place = found ?? node;
      if (!place) continue;
      const active = !id || id === openThread;
      if (found) {
        (active ? open : marks).push(found);
        if (id) marked.current.set(id, found);
      }
      next.set(id, place.getBoundingClientRect().top - top);
    }
    paint("doc-comentario", marks);
    paint("doc-comentario-aberto", open);
    if (openThread && sync.ready && pinned.some(({ id }) => id === openThread))
      onLost(next.has(openThread) ? null : openThread);
    // Two conversations on the same line stand one below the other.
    let free = -Infinity;
    for (const [id, at] of [...next].sort((a, b) => a[1] - b[1])) {
      if (!id || id === openThread) continue;
      next.set(id, Math.max(at, free));
      free = Math.max(at, free) + 34;
    }
    const frame = requestAnimationFrame(() => setSpots(next));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- positions change with the text, the size and the conversations
  }, [layout, threads, openThread, draft]);
  useEffect(
    () => () => {
      paint("doc-comentario", []);
      paint("doc-comentario-aberto", []);
    },
    [],
  );
  const opened = pinned.find((thread) => thread.id === openThread);
  useEffect(() => {
    if (!opened) return;
    const { bloco } = opened.ancora as TextAnchor;
    const box = (
      marked.current.get(opened.id) ?? blockNode(bloco)
    )?.getBoundingClientRect();
    const view = scroller.current!.getBoundingClientRect();
    // Already in sight, the page stays where it is.
    if (box && (box.top < view.top || box.top > view.bottom - 160)) goTo(bloco);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when another conversation opens
  }, [opened?.id]);

  const slashItems = useMemo(() => {
    const drawly = (
      title: string,
      hint: string,
      icon: SlashItem["icon"],
      aliases: string[],
      block: () => NewBlock,
    ): SlashItem => ({
      title,
      hint,
      icon,
      aliases,
      group: "Drawly",
      onItemClick: () => {
        insertOrUpdateBlockForSlashMenu(editor, block());
      },
    });
    const items = [
      drawly(
        "Kanban",
        "Ao vivo com o quadro",
        SquareKanban,
        ["tarefas", "cartões"],
        () => ({ type: "kanban" }),
      ),
      drawly(
        "Diagrama por texto",
        "Escreva, ele desenha",
        Workflow,
        ["fluxo", "desenho"],
        () => ({ type: "diagrama" }),
      ),
      {
        title: "Trecho do quadro",
        hint: "Deste ou de outro",
        icon: Frame,
        aliases: ["desenho", "quadro"],
        group: "Drawly",
        onItemClick: () => setPicking("new"),
      },
      ...textItems(editor),
    ];
    return async (query: string) =>
      query.trim()
        ? matchItems(items, query).map((item) => ({ ...item, group: "" }))
        : items.filter((item) => !item.rare);
  }, [editor]);
  // An empty page opens ready to write.
  useEffect(() => {
    if (
      mode !== "documento" ||
      readOnly ||
      !editor.isEmpty ||
      !matchMedia("(pointer: fine)").matches
    )
      return;
    const timer = setTimeout(() => editor.focus());
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the document opens
  }, [editor]);
  /** The empty space under the text is also a place to write. */
  const writeBelow = (event: PointerEvent) => {
    const text = editor.domElement;
    if (
      readOnly ||
      !text ||
      event.clientY < text.getBoundingClientRect().bottom
    )
      return;
    const last = editor.document.at(-1)!;
    const written =
      last.type !== "paragraph" || (last.content as unknown[]).length;
    const here = written
      ? editor.insertBlocks([{ type: "paragraph" }], last, "after")[0]
      : last;
    editor.setTextCursorPosition(here, "end");
    editor.focus();
  };
  const { ids: chosen, box: marquee } = useBlockSelection({
    editor,
    scroller,
    readOnly,
    onTap: writeBelow,
  });
  const peopleMenu = room && (
    <PeopleMenu
      sync={sync}
      editor={editor}
      showing={showAuthors}
      onShow={setShowAuthors}
      onPeek={setPeeked}
    />
  );
  const spotOf = (id: string) => ({ top: spots.get(id) ?? 0 });
  return (
    <div
      className={`doc-scroll ${mode} ${showAuthors ? "authors" : ""} ${peeked ? "peeked" : ""} ${side < 258 ? "tight" : ""}`}
      ref={scroller}
    >
      <DocumentLaser
        on={studio.laser}
        scroller={scroller}
        page={page}
        room={room}
        userId={userId}
        people={people}
      />
      <DocumentOutline
        items={outline}
        scroller={scroller}
        nodeOf={blockNode}
        layout={layout}
      />
      {peopleSlot && createPortal(peopleMenu, peopleSlot)}
      <article
        className="doc-page"
        ref={page}
        style={{ "--side": `${side}px` } as React.CSSProperties}
        onClick={openMarked}
        onKeyDown={(event) => event.stopPropagation()}
        onKeyUp={(event) => event.stopPropagation()}
        onPaste={(event) => event.stopPropagation()}
        onCopy={(event) => event.stopPropagation()}
        onCut={(event) => event.stopPropagation()}
      >
        <Title
          text={board.titulo}
          onSave={onRename}
          onLeave={() => editor.focus()}
        />
        <Stroke />
        <div className="doc-by">
          {!peopleSlot && peopleMenu}
          <span role="status">
            {state.status === "saving"
              ? "Salvando…"
              : state.status === "offline"
                ? "Sem internet. O texto está guardado neste navegador."
                : state.status === "error"
                  ? state.message
                  : `Editado ${when(sync.savedAt || board.atualizado_em)}`}
          </span>
        </div>
        {!failed && showAuthors && (
          <AuthorNames sync={sync} editor={editor} layout={layout} />
        )}
        {mentions.colors && <style>{mentions.colors}</style>}
        {chosen.length > 0 && (
          <style>{`:is(${chosen
            .map(
              (id) =>
                `[data-node-type="blockContainer"][data-id="${CSS.escape(id)}"]`,
            )
            .join(
              ",",
            )}) { background: var(--doc-selection); & :is(.doc-kanban, .doc-figure) { outline: 2px solid var(--accent); outline-offset: 4px; } }`}</style>
        )}
        {failed ? (
          <button
            className="secondary"
            disabled={state.status === "loading"}
            onClick={() => void sync.load()}
          >
            Tentar de novo
          </button>
        ) : (
          <SyncContext.Provider value={sync}>
            <CommentContext.Provider value={comment}>
              <ExcerptContext.Provider value={setPicking}>
                {readOnly && blank && (
                  <div className="doc-blank">
                    <Scene art="documento" title="Folha em branco">
                      <p>Quem edita ainda não escreveu nada aqui.</p>
                    </Scene>
                  </div>
                )}
                <BlockNoteView
                  editor={editor}
                  theme={theme}
                  editable={!readOnly}
                  slashMenu={false}
                  formattingToolbar={false}
                  sideMenu={false}
                  emojiPicker={false}
                  linkToolbar={false}
                >
                  <SuggestionMenuController
                    triggerCharacter="/"
                    shouldOpen={slashOpens}
                    getItems={slashItems}
                    suggestionMenuComponent={SlashMenu}
                    onItemClick={(item) => item.onItemClick()}
                  />
                  <SuggestionMenuController
                    triggerCharacter="@"
                    shouldOpen={mentionOpens}
                    getItems={mentions.items}
                    suggestionMenuComponent={SlashMenu}
                    onItemClick={(item) => item.onItemClick()}
                  />
                  <LinkToolbarController linkToolbar={PlainLinkToolbar} />
                  <FormattingToolbarController
                    formattingToolbar={TextToolbar}
                  />
                  <SideMenuController
                    sideMenu={BlockHandle}
                    floatingUIOptions={handlePosition}
                  />
                </BlockNoteView>
              </ExcerptContext.Provider>
            </CommentContext.Provider>
          </SyncContext.Provider>
        )}
        {!failed && (showAuthors || peeked) && (
          <AuthorMarks
            sync={sync}
            editor={editor}
            page={page}
            layout={layout}
            showing={showAuthors}
            peeked={peeked}
          />
        )}
        {writer && (
          <span className="doc-otto" ref={caret} hidden aria-hidden="true">
            <b>{AI_NAME}</b>
          </span>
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
                  <CommentCard
                    thread={thread}
                    onChanged={() => void onCommentsChanged()}
                  />
                </div>
              ) : (
                <button
                  key={thread.id}
                  className="doc-comment"
                  style={spotOf(thread.id)}
                  aria-label={`Conversa de ${thread.autor}`}
                  onClick={() => studio.setOpenThread(thread.id)}
                >
                  <Avatar id={thread.autor_id} name={thread.autor} />
                  {(thread.novo ||
                    thread.respostas.some((item) => item.novo)) && (
                    <i className="new-dot" />
                  )}
                </button>
              ),
            )}
          {draft && spots.has("") && (
            <div className="doc-comment open" style={spotOf("")}>
              <NewComment
                anchor={draft}
                onDone={async (id) => {
                  if (!id) return setDraft(null);
                  // One card takes the place of the other, with no gap.
                  await onCommentsChanged();
                  studio.setOpenThread(id);
                  setDraft(null);
                }}
              />
            </div>
          )}
        </div>
        <p className="doc-mark" aria-hidden="true">
          Feito com <strong>Drawly</strong>
          <Stroke />
        </p>
      </article>
      <div className="doc-marquee" ref={marquee} />
      <span className="sr-only" role="status">
        {chosen.length > 0 && `${chosen.length} blocos escolhidos`}
      </span>
      {picking && (
        <Suspense fallback={null}>
          <ExcerptPicker
            initial={picking === "new" ? undefined : picking.props}
            onClose={() => setPicking(null)}
            onChoose={(props) => {
              if (picking === "new")
                insertOrUpdateBlockForSlashMenu(editor, {
                  type: "trecho",
                  props,
                });
              else editor.updateBlock(picking.id, { props });
              setPicking(null);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
