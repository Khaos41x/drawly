import {
  absolutePositionToRelativePosition,
  relativePositionToAbsolutePosition,
  ySyncPluginKey,
} from "y-prosemirror";
import * as Y from "yjs";
import type { DocumentEditor } from "../documentBlocks";
import type { Anchor } from "./comments";
import { fromBase64, toBase64 } from "./document";

export type TextAnchor = Extract<Anchor, { bloco: string }>;

/** What links a place of the page to the shared text. */
function linked(editor: DocumentEditor) {
  const view = editor.prosemirrorView;
  const state = view && ySyncPluginKey.getState(view.state);
  const mapping = state?.binding?.mapping;
  return view && mapping
    ? { view, mapping, type: state.type as Y.XmlFragment, doc: state.doc }
    : null;
}

/** The anchor of these positions; null when there are no words in them. */
function between(
  editor: DocumentEditor,
  start: number,
  end: number,
): TextAnchor | null {
  const link = linked(editor);
  if (!link) return null;
  const { view, mapping, type } = link;
  const { doc } = view.state;
  // From the first to the last letter: a selection often ends in the next block.
  let from = -1;
  let to = -1;
  doc.nodesBetween(start, end, (node, pos) => {
    if (!node.isText) return true;
    const text = node.text!.slice(
      Math.max(0, start - pos),
      Math.max(0, end - pos),
    );
    if (!text.trim()) return false;
    const first = Math.max(start, pos);
    if (from < 0) from = first + text.length - text.trimStart().length;
    to = first + text.trimEnd().length;
    return false;
  });
  if (from < 0 || to <= from) return null;
  const place = doc.resolve(from);
  let bloco = "";
  for (let depth = place.depth; depth > 0 && !bloco; depth--)
    if (place.node(depth).type.name === "blockContainer")
      bloco = place.node(depth).attrs.id;
  if (!bloco) return null;
  const mark = (pos: number) =>
    toBase64(
      Y.encodeRelativePosition(
        absolutePositionToRelativePosition(pos, type, mapping),
      ),
    );
  return {
    bloco,
    trecho: doc
      .textBetween(from, to, "\n", " ")
      .trim()
      .split("\n")[0]
      .slice(0, 300),
    de: mark(from),
    // The last letter itself: what is written after it stays out.
    ate: mark(to - 1),
  };
}

/** What the person selected in the text, also when they can only read. */
export function selectedAnchor(editor: DocumentEditor): TextAnchor | null {
  const view = editor.prosemirrorView;
  const chosen = getSelection();
  if (!view || !chosen?.rangeCount || chosen.isCollapsed) return null;
  const range = chosen.getRangeAt(0);
  if (!view.dom.contains(range.commonAncestorContainer)) return null;
  return between(
    editor,
    view.posAtDOM(range.startContainer, range.startOffset),
    view.posAtDOM(range.endContainer, range.endOffset),
  );
}

/** A whole block, with or without words. */
export function blockAnchor(editor: DocumentEditor, id: string): TextAnchor {
  let found: TextAnchor | null = null;
  editor.prosemirrorView?.state.doc.descendants((node, pos) => {
    if (found) return false;
    if (node.type.name !== "blockContainer" || node.attrs.id !== id)
      return true;
    found = between(editor, pos + 1, pos + 1 + node.firstChild!.nodeSize);
    return false;
  });
  return found ?? { bloco: id, trecho: "" };
}

/** Where those words are now; null when they were erased or written again. */
export function anchoredRange(
  editor: DocumentEditor,
  { de, ate }: TextAnchor,
): Range | null {
  const link = de && ate ? linked(editor) : null;
  if (!link) return null;
  const { view, mapping, type, doc } = link;
  try {
    const find = (mark: string) => {
      const place = Y.decodeRelativePosition(fromBase64(mark));
      const gone = !!place.item && Y.getItem(doc.store, place.item).deleted;
      const at = relativePositionToAbsolutePosition(doc, type, place, mapping);
      return at === null ? null : { at, gone };
    };
    const first = find(de!);
    const last = find(ate!);
    if (!first || !last) return null;
    const to = last.gone ? last.at : last.at + 1;
    if (to <= first.at || to > view.state.doc.content.size) return null;
    const start = view.domAtPos(first.at, 1);
    const end = view.domAtPos(to, -1);
    const range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    return range.collapsed ? null : range;
  } catch {
    return null; // The page is still being put together.
  }
}
