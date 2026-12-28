import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { putIcon } from "./lib/diagramScene";
import {
  findIcons,
  iconRequest,
  iconSvg,
  loadIcons,
  type Icon,
} from "./lib/icons";

/** Writing "/icone supabase" on the board brings the icon to that place. */
export function IconCommand({ api }: { api: ExcalidrawImperativeAPI }) {
  const [field, setField] = useState<HTMLTextAreaElement | null>(null);
  const [term, setTerm] = useState("");
  const [active, setActive] = useState(0);
  const [, setReady] = useState(false);
  const found = field ? findIcons(term).slice(0, 6) : [];
  const choose = (icon: Icon) => {
    const id = api.getAppState().editingTextElement?.id;
    field?.blur();
    setField(null);
    // The editor finishes the text first; then the icon takes its place.
    setTimeout(() => {
      const text = api.getSceneElements().find((element) => element.id === id);
      if (!text) return;
      putIcon(
        api,
        icon,
        { x: text.x + text.width / 2, y: text.y + text.height / 2 },
        56,
        text,
      );
    });
  };
  const keys = useRef<(event: KeyboardEvent) => void>(undefined);
  useEffect(() => {
    keys.current = (event) => {
      if (!field || event.target !== field || !found.length) return;
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) setActive((active + step + found.length) % found.length);
      else if (event.key === "Enter" || event.key === "Tab")
        choose(found[active]);
      else return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
  });
  useEffect(() => {
    const type = (event: Event) => {
      const target = event.target as HTMLElement;
      if (!target.matches("textarea.excalidraw-wysiwyg")) return;
      const area = target as HTMLTextAreaElement;
      const wanted = iconRequest(area.value);
      setField(wanted === null ? null : area);
      setTerm(wanted ?? "");
      setActive(0);
      if (wanted !== null)
        loadIcons()
          .then(() => setReady(true))
          .catch(() => undefined); // The most used icons are already here.
    };
    const leave = (event: FocusEvent) =>
      setField((now) => (now === event.target ? null : now));
    const key = (event: KeyboardEvent) => keys.current?.(event);
    window.addEventListener("input", type, true);
    window.addEventListener("focusout", leave);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("input", type, true);
      window.removeEventListener("focusout", leave);
      window.removeEventListener("keydown", key, true);
    };
  }, []);
  if (!field) return null;
  const box = field.getBoundingClientRect();
  return createPortal(
    <div
      className="icon-command"
      role="listbox"
      aria-label="Ícones"
      style={{
        left: Math.max(8, Math.min(box.left, innerWidth - 268)),
        ...(box.bottom + 260 < innerHeight
          ? { top: box.bottom + 10 }
          : { bottom: innerHeight - box.top + 10 }),
      }}
    >
      {found.map((icon, index) => (
        <button
          key={icon.id}
          type="button"
          role="option"
          aria-selected={index === active}
          // Keeps the text open until the choice is made.
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            choose(icon);
          }}
        >
          <img
            src={`data:image/svg+xml;utf8,${encodeURIComponent(iconSvg(icon))}`}
            alt=""
            width={20}
            height={20}
          />
          <span className="truncate">{icon.nome}</span>
          {index === active && <kbd>Enter</kbd>}
        </button>
      ))}
      {!found.length && <p>Nenhum ícone parecido com “{term}”.</p>}
    </div>,
    document.body,
  );
}
