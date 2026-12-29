import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Columns2,
  FileText,
  Frame,
  Library,
  Plus,
  Shapes,
  SquareKanban,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import { CommentDrop } from "./CommentDrop";
import type { Mode, PanelName } from "./studioContext";
import { useStudio } from "./studioContext";

const modes: [Mode, string, LucideIcon][] = [
  ["documento", "Documento", FileText],
  ["dividido", "Lado a lado", Columns2],
  ["quadro", "Quadro", Frame],
];
export function ModeSwitch() {
  const { board, api, mode, setMode } = useStudio();
  // Someone asked for a document: the board only shows up once it has a use.
  if (
    mode === "documento" &&
    board.documento?.principal &&
    !api?.getSceneElements().length
  )
    return null;
  return (
    <span className="mode-switch" role="group" aria-label="Modo">
      {modes.map(([value, label, Icon]) => (
        <button
          key={value}
          type="button"
          aria-label={label}
          aria-pressed={mode === value}
          title={label}
          onClick={() => setMode(value)}
        >
          <Icon size={16} strokeWidth={1.7} />
        </button>
      ))}
    </span>
  );
}

const inserts: [PanelName, string, LucideIcon][] = [
  ["icones", "Ícones", Shapes],
  ["kanban", "Kanban", SquareKanban],
  ["diagrama", "Texto vira diagrama", Workflow],
];
/** What we add to the editor's own bar: everything to insert, and comments. */
export function ToolbarExtras({ canvas }: { canvas: HTMLElement | null }) {
  const { api, setPanel, commenting, setCommenting, readOnly } = useStudio();
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!canvas) return;
    const slot = document.createElement("div");
    slot.className = "toolbar-extras";
    // The editor rebuilds its bar when the size changes; follow it.
    const place = () => {
      const bar = canvas.querySelector(
        ":scope > .excalidraw :is(.App-toolbar .Stack_horizontal, .excalidraw-ui-top-right)",
      );
      if (bar && slot.parentElement !== bar) bar.append(slot);
      setHost(bar ? slot : null);
    };
    place();
    const observer = new MutationObserver(place);
    observer.observe(canvas, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      slot.remove();
    };
  }, [canvas]);
  if (!host) return null;
  return createPortal(
    <>
      <button
        type="button"
        className="toolbar-button"
        aria-label="Comentar"
        aria-pressed={commenting}
        title="Comentar"
        onClick={() => setCommenting(!commenting)}
      >
        <CommentDrop size={17} />
      </button>
      {!readOnly && (
        <ActionMenu
          className="toolbar-button"
          label="Inserir"
          items={[
            ...inserts.map(([name, label, icon]) => ({
              icon,
              label,
              onSelect: () => setPanel(name),
            })),
            {
              icon: Library,
              label: "Biblioteca",
              onSelect: () =>
                api?.toggleSidebar({ name: "default", tab: "library" }),
            },
          ]}
        >
          <Plus size={18} strokeWidth={1.6} />
        </ActionMenu>
      )}
    </>,
    host,
  );
}
