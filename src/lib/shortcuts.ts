import { createExtension } from "@blocknote/core";
import type { DocumentEditor } from "../documentBlocks";

type NewBlock = Parameters<DocumentEditor["insertBlocks"]>[0][number];
type AnyBlock = { id?: string; children?: AnyBlock[] };

/** The same block and everything inside it, without the ids. */
export const copyOf = ({ id: _id, children, ...block }: AnyBlock): NewBlock => {
  void _id;
  return { ...block, children: children?.map(copyOf) } as NewBlock;
};

/** Only addresses that open a page or an e-mail; the rest stays as text. */
export function safeHref(address: string): string | undefined {
  if (/^(https?:\/\/|mailto:)\S+$/i.test(address)) return address;
  return /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(address)
    ? `https://${address}`
    : undefined;
}

const styles: Record<string, string> = {
  "**": "bold",
  "~~": "strike",
  "*": "italic",
  _: "italic",
  "`": "code",
};
const word = (mark: string) => `([^${mark}\\s](?:[^${mark}]*[^${mark}\\s])?)`;

const marker = /^\s*([-*+>#|]|\d+[.)]\s|```|\[[ x]?\]\s)/i;
/** In plain text each line is a paragraph; Markdown would join them in one. */
export function separateLines(text: string): string {
  if (text.includes("```")) return text;
  const lines = text.replaceAll("\r", "").split("\n");
  return lines
    .map((line, index) => {
      const next = lines[index + 1];
      const plain = (item?: string) =>
        !!item?.trim() && !marker.test(item) && !/^( {2,}|\t)/.test(item);
      return plain(line) && plain(next) ? `${line}\n` : line;
    })
    .join("\n");
}

/** What people expect from Notion and the library does not bring. */
export const shortcuts = createExtension(({ editor: any }) => {
  const editor = any as unknown as DocumentEditor;
  const chosen = () =>
    editor.getSelection()?.blocks ?? [editor.getTextCursorPosition().block];
  const turnInto = (block: NewBlock) => () => {
    if (!editor.isEditable) return false;
    editor.transact(() => {
      for (const item of chosen())
        if (Array.isArray(item.content)) editor.updateBlock(item, block);
    });
    return true;
  };
  const heading = (level: 1 | 2 | 3) =>
    turnInto({ type: "heading", props: { level } });
  const strike = () => {
    if (editor.isEditable) editor.toggleStyles({ strike: true });
    return editor.isEditable;
  };
  return {
    key: "drawlyShortcuts",
    runsBefore: ["default"],
    keyboardShortcuts: {
      "Mod-Shift-0": turnInto({ type: "paragraph" }),
      "Mod-Shift-1": heading(1),
      "Mod-Shift-2": heading(2),
      "Mod-Shift-3": heading(3),
      "Mod-Shift-4": turnInto({ type: "checkListItem" }),
      "Mod-Shift-5": turnInto({ type: "bulletListItem" }),
      "Mod-Shift-6": turnInto({ type: "numberedListItem" }),
      "Mod-Shift-7": turnInto({ type: "toggleListItem" }),
      "Mod-Shift-8": turnInto({ type: "codeBlock" }),
      "Mod-Shift-x": strike,
      "Mod-Enter": () => {
        const tasks = chosen().filter((item) => item.type === "checkListItem");
        if (!tasks.length || !editor.isEditable) return false;
        const checked = !tasks.every((item) => item.props.checked);
        editor.transact(() =>
          tasks.forEach((item) =>
            editor.updateBlock(item, {
              type: "checkListItem",
              props: { checked },
            }),
          ),
        );
        return true;
      },
      "Mod-d": () => {
        if (!editor.isEditable) return false;
        const blocks = chosen();
        const copies = editor.insertBlocks(
          blocks.map((item) => copyOf(item as AnyBlock)),
          blocks.at(-1)!,
          "after",
        );
        const last = copies.at(-1)!;
        if (last.content) editor.setTextCursorPosition(last, "end");
        return true;
      },
    },
    inputRules: [
      {
        // As in Notion: ">" folds, and a quotation mark quotes.
        find: /^>\s$/,
        replace: () =>
          editor.getTextCursorPosition().block.type === "paragraph"
            ? { type: "toggleListItem", props: {} }
            : undefined,
      },
      {
        find: /^(#{1,3})\s$/,
        replace: ({ match }) =>
          editor.getTextCursorPosition().block.type === "toggleListItem"
            ? {
                type: "heading",
                props: { level: match[1].length, isToggleable: true },
              }
            : undefined,
      },
      {
        find: /^\s?(\d+)\)\s$/,
        replace: ({ match }) => {
          if (editor.getTextCursorPosition().block.type !== "paragraph") return;
          const start = Number(match[1]);
          return {
            type: "numberedListItem",
            props: { start: start === 1 ? undefined : start },
          };
        },
      },
      {
        find: new RegExp(`(?:^|\\s)\\*{3}${word("*")}\\*{3}$`),
        replace: ({ match }) => {
          // With two styles, the library keeps one on for the next letters.
          queueMicrotask(() =>
            editor.transact((change) => change.setStoredMarks([])),
          );
          return { text: match[1], styles: { bold: true, italic: true } };
        },
      },
      {
        find: new RegExp(`(?:^|\\s)~${word("~")}~$`),
        replace: ({ match }) => ({ text: match[1], styles: { strike: true } }),
      },
      {
        // The library asks for a space before; "(**so**)" is common too.
        find: new RegExp(
          `(?<=[(\\[{"'“‘:,])(\\*\\*|~~|\\*|_|\`)${word("*_~`")}\\1$`,
        ),
        replace: ({ match }) => ({
          text: match[2],
          styles: { [styles[match[1]]]: true },
        }),
      },
      {
        find: /\[([^\][\n]*[^\][\s])\]\((\S+)\)$/,
        replace: ({ match }) => {
          const href = safeHref(match[2]);
          return href
            ? [{ type: "link", href, content: match[1] }, ""]
            : undefined;
        },
      },
      { find: /(?<![-<=])->$/, replace: () => "→" },
    ],
  };
});
