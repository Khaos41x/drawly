import { useEffect, useRef, useState } from "react";
import type { DocumentEditor } from "./documentBlocks";
import { copyOf } from "./lib/shortcuts";

type Block = DocumentEditor["document"][number];
/** What is page, and not text, button or drawing. */
const paper =
  ".doc-scroll, .doc-page, .doc-by, .doc-stroke, .bn-root, .bn-editor, .bn-block-group, .bn-block-outer, .bn-block";

/**
 * Dragging from an empty place of the page draws a blue box and chooses the
 * blocks it touches; copy, cut, duplicate and delete then act on all of them.
 */
export function useBlockSelection({
  editor,
  scroller,
  readOnly,
  onTap,
}: {
  editor: DocumentEditor;
  scroller: React.RefObject<HTMLDivElement | null>;
  readOnly: boolean;
  /** A click that did not become a drag. */
  onTap: (event: PointerEvent) => void;
}) {
  const [ids, setIds] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const tap = useRef(onTap);
  useEffect(() => {
    tap.current = onTap;
  });
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const touched = (top: number, bottom: number) => {
      const found: string[] = [];
      const walk = (blocks: Block[]) => {
        for (const block of blocks) {
          // The blocks made with React have a wrapper around their content.
          const node = root.querySelector(
            `[data-node-type="blockContainer"][data-id="${CSS.escape(block.id)}"] .bn-block-content`,
          );
          const bounds = node?.getBoundingClientRect();
          if (bounds && bounds.bottom > top && bounds.top < bottom)
            found.push(block.id);
          else walk(block.children as Block[]);
        }
      };
      walk(editor.document);
      return found;
    };
    const down = (event: PointerEvent) => {
      const target = event.target as Element;
      const bounds = root.getBoundingClientRect();
      if (
        event.button ||
        event.pointerType !== "mouse" ||
        !target.matches(paper) ||
        event.clientX > bounds.left + root.clientWidth
      )
        return;
      event.preventDefault();
      // Without the browser's own click, the title would keep the caret.
      const holder = document.activeElement as HTMLElement | null;
      if (!editor.domElement?.contains(holder)) holder?.blur();
      const from = {
        x: event.clientX - bounds.left,
        y: event.clientY - bounds.top + root.scrollTop,
      };
      let pointer = event;
      let dragging = false;
      let frame = 0;
      const draw = () => {
        const x = pointer.clientX - bounds.left;
        const y = pointer.clientY - bounds.top + root.scrollTop;
        const top = Math.min(from.y, y);
        const bottom = Math.max(from.y, y);
        const left = Math.min(from.x, x);
        const right = Math.max(from.x, x);
        Object.assign(box.current!.style, {
          display: "block",
          left: `${Math.max(0, left)}px`,
          top: `${top}px`,
          width: `${Math.min(right, root.clientWidth) - Math.max(0, left)}px`,
          height: `${bottom - top}px`,
        });
        const text = editor.domElement?.getBoundingClientRect();
        const across =
          text &&
          right + bounds.left > text.left &&
          left + bounds.left < text.right;
        const offset = bounds.top - root.scrollTop;
        setIds(across ? touched(top + offset, bottom + offset) : []);
      };
      // Near the edge the page keeps rolling, even with the hand still.
      const roll = () => {
        const above = bounds.top + 40 - pointer.clientY;
        const below = pointer.clientY - (bounds.bottom - 40);
        const step = above > 0 ? -above / 3 : below > 0 ? below / 3 : 0;
        const last = root.scrollTop;
        const limit = root.scrollHeight - root.clientHeight;
        if (step) root.scrollTop = Math.min(limit, last + step);
        if (root.scrollTop !== last) draw();
        frame = requestAnimationFrame(roll);
      };
      const move = (next: PointerEvent) => {
        pointer = next;
        if (!dragging) {
          const far = Math.hypot(
            next.clientX - event.clientX,
            next.clientY - event.clientY,
          );
          if (far < 5) return;
          dragging = true;
          editor.blur();
          getSelection()?.removeAllRanges();
          frame = requestAnimationFrame(roll);
        }
        draw();
      };
      const up = (last: PointerEvent) => {
        cancelAnimationFrame(frame);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        if (box.current) box.current.style.display = "";
        if (!dragging && last.type === "pointerup") tap.current(event);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    };
    // The browser would start choosing text, or move the caret.
    const press = (event: MouseEvent) => {
      if ((event.target as Element).matches(paper) && !event.button)
        event.preventDefault();
    };
    root.addEventListener("pointerdown", down);
    root.addEventListener("mousedown", press, true);
    return () => {
      root.removeEventListener("pointerdown", down);
      root.removeEventListener("mousedown", press, true);
    };
  }, [editor, scroller]);

  useEffect(() => {
    if (!ids.length) return;
    const blocks = () =>
      ids.flatMap((id) => editor.getBlock(id) ?? []) as Block[];
    const clear = () => setIds([]);
    const remove = () => {
      const found = blocks();
      const only = found.length === editor.document.length;
      if (only) editor.replaceBlocks(found, [{ type: "paragraph" }]);
      else editor.removeBlocks(found);
      clear();
    };
    const key = (event: KeyboardEvent) => {
      const command = event.ctrlKey || event.metaKey;
      if (["Control", "Meta", "Shift", "Alt"].includes(event.key)) return;
      if (command && /^[cx]$/i.test(event.key)) return;
      if (command && event.key.toLowerCase() === "a") {
        event.preventDefault();
        event.stopPropagation();
        return setIds(editor.document.map((block) => block.id));
      }
      const erase = event.key === "Backspace" || event.key === "Delete";
      const double = command && event.key.toLowerCase() === "d";
      if (erase || double || event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
      }
      if (erase && !readOnly) return remove();
      if (double && !readOnly) {
        const found = blocks();
        const copies = editor.insertBlocks(
          found.map(copyOf),
          found.at(-1)!,
          "after",
        );
        return setIds(copies.map((block) => block.id));
      }
      clear();
    };
    const copy = (event: ClipboardEvent) => {
      if (!event.clipboardData) return;
      const found = blocks();
      event.preventDefault();
      event.stopPropagation();
      const html = editor.blocksToFullHTML(found);
      event.clipboardData.setData("blocknote/html", html);
      event.clipboardData.setData("text/html", editor.blocksToHTMLLossy(found));
      event.clipboardData.setData(
        "text/plain",
        editor.blocksToMarkdownLossy(found),
      );
      if (event.type === "cut" && !readOnly) remove();
    };
    const press = () => clear();
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", press, true);
    document.addEventListener("copy", copy, true);
    document.addEventListener("cut", copy, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", press, true);
      document.removeEventListener("copy", copy, true);
      document.removeEventListener("cut", copy, true);
    };
  }, [ids, editor, readOnly]);
  return { ids, box };
}
