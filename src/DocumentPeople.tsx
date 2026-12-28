import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { SideMenuExtension } from "@blocknote/core/extensions";
import { useBlockNoteEditor, useExtensionState } from "@blocknote/react";
import { PenLine, Users } from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import { Avatar } from "./Avatar";
import { documentSchema, type DocumentEditor } from "./documentBlocks";
import type { Run } from "./lib/authors";
import type { DocumentSync } from "./lib/document";
import { colorOf, palette } from "./lib/people";
import type { Peer } from "./lib/peers";
import { useStudio } from "./studioContext";

export const SyncContext = createContext<DocumentSync | null>(null);

const runsOf = (sync: DocumentSync, editor: DocumentEditor): Run[] =>
  sync.authors.runs((name) => !!editor.pmSchema.nodes[name]?.isLeaf);

/** The part of the page a piece of text occupies. */
function rangeOf(editor: DocumentEditor, { from, to }: Run): Range | null {
  const view = editor.prosemirrorView;
  if (!view || to > view.state.doc.content.size) return null;
  const range = document.createRange();
  const [start, end] = [view.domAtPos(from, 1), view.domAtPos(to, -1)];
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range;
}
const blockOf = (range: Range) =>
  (range.startContainer instanceof Element
    ? range.startContainer
    : range.startContainer.parentElement
  )?.closest<HTMLElement>(".bn-block-content");

/** Where someone is writing, or the first thing they wrote. */
export function goToPerson(
  sync: DocumentSync,
  editor: DocumentEditor,
  person: string,
) {
  const cursor = editor.domElement?.querySelector(
    `[data-peer="${CSS.escape(person)}"]`,
  );
  const run = runsOf(sync, editor).find((item) => item.person === person);
  const range = !cursor && run && rangeOf(editor, run);
  const place = cursor ?? (range && blockOf(range));
  if (place) place.scrollIntoView({ block: "center", behavior: "smooth" });
}

/** Where the margin has no room for names, they go under the title. */
export function AuthorNames({
  sync,
  editor,
  layout,
}: {
  sync: DocumentSync;
  editor: DocumentEditor;
  layout: number;
}) {
  const { people, userId } = useStudio();
  const [authors, setAuthors] = useState<string[]>([]);
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      setAuthors([
        ...new Set(runsOf(sync, editor).flatMap(({ person }) => person || [])),
      ]),
    );
    return () => cancelAnimationFrame(frame);
  }, [layout, sync, editor]);
  const together = people.map((person) => person.id);
  return (
    <p className="doc-names">
      {authors.map((author) => (
        <span
          key={author}
          style={
            {
              "--peer":
                author === userId ? "var(--ink)" : colorOf(author, together),
            } as React.CSSProperties
          }
        >
          {author === userId
            ? "Você"
            : (people.find((person) => person.id === author)?.nome ??
              "Quem já saiu")}
        </span>
      ))}
    </p>
  );
}

/** Everyone who can open the document: who is here, where, and who wrote what. */
export function PeopleMenu({
  sync,
  editor,
  showing,
  onShow,
  onPeek,
}: {
  sync: DocumentSync;
  editor: DocumentEditor;
  showing: boolean;
  onShow: (on: boolean) => void;
  onPeek: (person: string | null) => void;
}) {
  const { room, people, userId } = useStudio();
  const { online } = useSyncExternalStore(room!.subscribe, room!.getState);
  const writing = useSyncExternalStore(
    (changed) => {
      sync.awareness.on("change", changed);
      return () => sync.awareness.off("change", changed);
    },
    () =>
      [...sync.awareness.getStates().values()]
        .filter((state) => state.cursor)
        .map((state) => (state.user as Peer | undefined)?.id)
        .join(),
  ).split(",");
  if (people.length < 2) return null;
  const together = people.map((person) => person.id);
  const others = people
    .filter((person) => person.id !== userId)
    .sort((a, b) => +online.includes(b.id) - +online.includes(a.id));
  const face = (person: { id: string; nome: string }) => (
    <Avatar
      key={person.id}
      id={person.id}
      name={person.nome}
      offline={person.id !== userId && !online.includes(person.id)}
      color={person.id === userId ? undefined : colorOf(person.id, together)}
    />
  );
  const here = others.filter((person) => online.includes(person.id));
  return (
    <ActionMenu
      className="doc-people"
      label={
        here.length
          ? `Pessoas. Aqui agora: ${here.map((person) => person.nome).join(", ")}`
          : "Pessoas"
      }
      items={[
        ...others.map((person) => ({
          lead: face(person),
          label: person.nome,
          hint: !online.includes(person.id)
            ? "Fora agora"
            : writing.includes(person.id)
              ? "No texto"
              : "Online",
          onPeek: (on: boolean) => onPeek(on ? person.id : null),
          onSelect: () => goToPerson(sync, editor, person.id),
        })),
        {
          lead: face(people.find((person) => person.id === userId)!),
          label: "Você",
          onPeek: (on: boolean) => onPeek(on ? userId : null),
          onSelect: () => goToPerson(sync, editor, userId),
        },
        {
          icon: PenLine,
          label: "Mostrar quem escreveu",
          checked: showing,
          onSelect: () => onShow(!showing),
        },
      ]}
    >
      {here.length ? (
        <span className="avatar-stack">{here.slice(0, 4).map(face)}</span>
      ) : (
        <Users size={18} aria-hidden="true" />
      )}
    </ActionMenu>
  );
}

type Bar = { person: string; top: number; bottom: number };

/** Who wrote each part: a thin line in the margin, never a color behind the
 *  words. Inside a block with more than one author, the others are underlined. */
export function AuthorMarks({
  sync,
  editor,
  page,
  layout,
  showing,
  peeked,
}: {
  sync: DocumentSync;
  editor: DocumentEditor;
  page: RefObject<HTMLElement | null>;
  layout: number;
  showing: boolean;
  peeked: string | null;
}) {
  const { people, userId } = useStudio();
  const [bars, setBars] = useState<Bar[]>([]);
  const [undated, setUndated] = useState(false);
  const together = people.map((person) => person.id);
  const colorFor = (person: string) => colorOf(person, together);
  useEffect(() => {
    const top = page.current?.getBoundingClientRect().top ?? 0;
    const blocks = new Map<
      HTMLElement,
      { person?: string; range: Range; size: number }[]
    >();
    const dimmed: Range[] = [];
    const runs = runsOf(sync, editor);
    for (const run of runs) {
      const range = rangeOf(editor, run);
      const block = range && blockOf(range);
      if (!block) continue;
      if (peeked && run.person !== peeked) dimmed.push(range);
      const parts = blocks.get(block) ?? [];
      blocks.set(block, parts);
      parts.push({ person: run.person, range, size: run.to - run.from });
    }
    const lines = new Map<string, Range[]>();
    const next: Bar[] = [];
    let last = "";
    for (const [block, parts] of blocks) {
      const sizes = new Map<string, number>();
      for (const { person = "", size } of parts)
        sizes.set(person, (sizes.get(person) ?? 0) + size);
      const main = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
      for (const { person, range } of parts)
        if (person && person !== main) {
          const text = range.toString();
          if (!text.trim()) continue;
          // A line under the space beside the word looks like a mistake.
          const { startContainer: start, endContainer: end } = range;
          const before = text.length - text.trimStart().length;
          const after = text.length - text.trimEnd().length;
          if (start instanceof Text)
            range.setStart(start, range.startOffset + before);
          if (end instanceof Text) range.setEnd(end, range.endOffset - after);
          const color = person === userId ? "eu" : colorFor(person).slice(1);
          lines.set(color, [...(lines.get(color) ?? []), range]);
        }
      const text = block.querySelector(".bn-inline-content") ?? block;
      const box = text.getBoundingClientRect();
      if (main && main === last) next.at(-1)!.bottom = box.bottom - top;
      else if (main)
        next.push({
          person: main,
          top: box.top - top,
          bottom: box.bottom - top,
        });
      last = main;
    }
    if (typeof Highlight !== "undefined") {
      for (const color of ["eu", ...palette.map((item) => item.slice(1))]) {
        const ranges = showing && lines.get(color);
        if (ranges)
          CSS.highlights.set(`doc-autor-${color}`, new Highlight(...ranges));
        else CSS.highlights.delete(`doc-autor-${color}`);
      }
      const fade = new Highlight(...dimmed);
      fade.priority = 1;
      CSS.highlights.set("doc-outros", fade);
    }
    const frame = requestAnimationFrame(() => {
      setBars(showing ? next : []);
      setUndated(showing && runs.some((run) => !run.person));
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- layout changes with the text and the size
  }, [layout, showing, peeked, people, sync, editor]);
  useEffect(
    () => () => {
      if (typeof Highlight === "undefined") return;
      for (const name of [...CSS.highlights.keys()])
        if (/^doc-(autor-|outros)/.test(name)) CSS.highlights.delete(name);
    },
    [],
  );
  const nameOf = (person: string) =>
    person === userId
      ? "Você"
      : (people.find((item) => item.id === person)?.nome ?? "Quem já saiu");
  return (
    <>
      <style>
        {palette
          .map(
            (color) =>
              `::highlight(doc-autor-${color.slice(1)}){text-decoration:underline 2px ${color}}`,
          )
          .join("")}
      </style>
      <div className="doc-authors">
        {bars.map((bar) => (
          <div
            key={`${bar.person}${bar.top}`}
            className="doc-author"
            data-dim={!!peeked && peeked !== bar.person}
            style={
              {
                top: bar.top,
                height: bar.bottom - bar.top,
                "--peer":
                  bar.person === userId ? "var(--ink)" : colorFor(bar.person),
              } as React.CSSProperties
            }
          >
            <span>{nameOf(bar.person)}</span>
          </div>
        ))}
      </div>
      {undated && (
        <p className="doc-undated" role="note">
          O que não tem linha foi escrito antes de o Drawly guardar os autores.
        </p>
      )}
    </>
  );
}

const day = (at: number) => {
  const date = new Date(at);
  return date.toDateString() === new Date().toDateString()
    ? "hoje"
    : date.toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
};
/** Last line of the block menu, as in Notion. */
export function BlockAuthors() {
  const sync = useContext(SyncContext);
  const { people, userId } = useStudio();
  const editor = useBlockNoteEditor(documentSchema);
  const id = useExtensionState(SideMenuExtension, {
    editor,
    selector: (state) => state?.blockId,
  });
  if (!sync || !id || people.length < 2) return null;
  let from = 0;
  let to = 0;
  editor.prosemirrorState.doc.descendants((node, pos) => {
    if (node.attrs.id !== id) return !to;
    from = pos + 1;
    to = from + (node.firstChild?.nodeSize ?? 0);
    return false;
  });
  const runs = runsOf(sync, editor).filter(
    (run) => run.person && run.from >= from && run.to <= to,
  );
  if (!runs.length) return null;
  const names = [...new Set(runs.map((run) => run.person!))].map((person) =>
    person === userId
      ? "você"
      : (people.find((item) => item.id === person)?.nome ?? "quem já saiu"),
  );
  return (
    <p className="doc-written">
      Escrito por{" "}
      {new Intl.ListFormat("pt-BR", { type: "conjunction" }).format(names)},{" "}
      {day(Math.max(...runs.map((run) => run.at)))}
    </p>
  );
}
