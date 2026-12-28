import { useCallback, useMemo } from "react";
import type { SuggestionMenuOptions } from "@blocknote/core/extensions";
import { LinkToolbar, type LinkToolbarProps } from "@blocknote/react";
import { CalendarDays, FileText } from "lucide-react";
import { Avatar } from "./Avatar";
import type { DocumentEditor } from "./documentBlocks";
import type { SlashItem } from "./DocumentMenus";
import { listTitles } from "./lib/cloud";
import { addComment, mention } from "./lib/comments";
import { matchItems, textOf } from "./lib/document";
import { boardHref, dateItems, personHref, readHref } from "./lib/mentions";
import { colorOf } from "./lib/people";
import { useStudio } from "./studioContext";

/** An e-mail has letters before the @; a mention has a space. */
export const mentionOpens: SuggestionMenuOptions["shouldOpen"] = ({
  selection: { $from },
}) =>
  $from.parent.type.name !== "codeBlock" &&
  /(^|[\s(])$/.test($from.parent.textBetween(0, $from.parentOffset, "", "x"));

let titles: ReturnType<typeof listTitles> | null = null;
let readAt = 0;
function boardTitles() {
  if (!titles || Date.now() - readAt > 60_000) {
    readAt = Date.now();
    titles = listTitles();
    titles.catch(() => (titles = null));
  }
  return titles;
}

const putLink = (editor: DocumentEditor, href: string, content: string) =>
  editor.insertInlineContent([{ type: "link", href, content }, " "], {
    updateSelection: true,
  });

const warned = new Set<string>();
/** Waits for the rest of the sentence; an @ taken back warns nobody. */
function warn(
  editor: DocumentEditor,
  board: string,
  person: { id: string; nome: string },
) {
  const { id } = editor.getTextCursorPosition().block;
  const key = `${id}:${person.id}`;
  if (warned.has(key)) return;
  warned.add(key);
  setTimeout(() => {
    const block = editor.getBlock(id);
    if (!JSON.stringify(block ?? "").includes(`pessoa=${person.id}`))
      return warned.delete(key);
    const text = textOf(block).trim().slice(0, 1500);
    addComment(board, text.replace(`@${person.nome}`, mention(person)), {
      anchor: { bloco: id, trecho: text.slice(0, 140), citacao: true },
    }).catch(() => warned.delete(key));
  }, 6000);
}

/** The address of a board becomes its name. */
export function pasteBoardLink(event: ClipboardEvent, editor: DocumentEditor) {
  const text = event.clipboardData?.getData("text/plain").trim() ?? "";
  const found = readHref(text);
  if (!found || found.person || editor.getSelectedText()) return false;
  void boardTitles()
    .then((boards) => boards.find((board) => board.id === found.board)?.titulo)
    .catch(() => undefined)
    .then((title) => putLink(editor, boardHref(found.board), title ?? text));
  return true;
}

/** A person is not an address to edit. */
export const PlainLinkToolbar = (props: LinkToolbarProps) =>
  readHref(props.url)?.person ? null : <LinkToolbar {...props} />;

export function useMentions(editor: DocumentEditor) {
  const { board, people, userId, onOpenBoard } = useStudio();
  const items = useCallback(
    async (query: string): Promise<SlashItem[]> => {
      const persons = people.map((person) => ({
        id: person.id,
        title: person.nome,
        aliases: person.id === userId ? ["eu", "mim"] : [],
        hint: person.id === userId ? "Você" : undefined,
        lead: <Avatar id={person.id} name={person.nome} />,
        group: "Pessoas",
        onItemClick: () => {
          putLink(editor, personHref(board.id, person.id), `@${person.nome}`);
          if (person.id !== userId) warn(editor, board.id, person);
        },
      }));
      const dates = dateItems(query)
        .filter((item) => query || !item.rare)
        .map(({ title, text }) => ({
          title,
          hint: title === text ? undefined : text,
          icon: CalendarDays,
          group: "Datas",
          onItemClick: () => editor.insertInlineContent(`${text} `),
        }));
      const boards = (await boardTitles().catch(() => []))
        .filter((item) => item.id !== board.id)
        .map((item) => ({
          id: item.id,
          title: item.titulo,
          icon: FileText,
          group: "Quadros",
          onItemClick: () => putLink(editor, boardHref(item.id), item.titulo),
        }));
      // Each group on its own: a close name never hides an exact board.
      return [
        ...(query ? matchItems(persons, query) : persons),
        ...dates,
        ...(query ? matchItems(boards, query) : boards).slice(0, 5),
      ];
    },
    [editor, board.id, people, userId],
  );
  const follow = useCallback(
    (event: MouseEvent, toPerson: (person: string) => void) => {
      const link = (event.target as Element).closest?.("a");
      if (!link) return;
      const place = readHref(link.href);
      if (place?.person) toPerson(place.person);
      else if (place && !event.ctrlKey && !event.metaKey) {
        if (place.board !== board.id) onOpenBoard(place.board);
      } else window.open(link.href, "_blank", "noopener,noreferrer");
    },
    [board.id, onOpenBoard],
  );
  const colors = useMemo(() => {
    const together = people.map((person) => person.id);
    return people
      .filter((person) => person.id !== userId)
      .map(
        (person) =>
          `.doc-page a[href$="pessoa=${CSS.escape(person.id)}"]{--peer:${colorOf(person.id, together)}}`,
      )
      .join("");
  }, [people, userId]);
  return { items, follow, colors };
}
