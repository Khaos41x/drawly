import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Columns2,
  FileText,
  Frame,
  MessageCircle,
  Shapes,
  SquareKanban,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { Mode } from "./studioContext";
import { useStudio } from "./studioContext";

const modes: [Mode, string, LucideIcon][] = [
  ["documento", "Documento", FileText],
  ["dividido", "Lado a lado", Columns2],
  ["quadro", "Quadro", Frame],
];
export function ModeSwitch() {
  const { mode, setMode } = useStudio();
  return (
    <span className="mode-switch" role="group" aria-label="Modo">
      {modes.map(([value, label, Icon]) => (
        <button
          key={value}
          type="button"
          className="toolbar-button"
          aria-label={label}
          aria-pressed={mode === value}
          title={label}
          onClick={() => setMode(value)}
        >
          <Icon size={16} strokeWidth={1.6} />
        </button>
      ))}
    </span>
  );
}

/** Our tools live inside the editor's own bar, next to square and arrow. */
export function ToolbarExtras({ canvas }: { canvas: HTMLElement | null }) {
  const studio = useStudio();
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!canvas) return;
    const slot = document.createElement("div");
    slot.className = "toolbar-extras";
    // The editor rebuilds its bar when the size changes; follow it.
    const place = () => {
      const bar = canvas.querySelector(
        ":scope > .excalidraw .App-toolbar .Stack_horizontal",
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
  const { panel, setPanel, commenting, setCommenting, readOnly } = studio;
  const tool = (
    label: string,
    Icon: LucideIcon,
    pressed: boolean,
    onClick: () => void,
  ) => (
    <button
      type="button"
      className="toolbar-button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
    >
      <Icon size={16} strokeWidth={1.6} />
    </button>
  );
  return createPortal(
    <>
      <div className="App-toolbar__divider" />
      {!readOnly && (
        <>
          {tool("Ícones", Shapes, panel === "icones", () =>
            setPanel(panel === "icones" ? null : "icones"),
          )}
          {tool("Kanban", SquareKanban, panel === "kanban", () =>
            setPanel(panel === "kanban" ? null : "kanban"),
          )}
          {tool("Texto vira diagrama", Workflow, panel === "diagrama", () =>
            setPanel(panel === "diagrama" ? null : "diagrama"),
          )}
        </>
      )}
      {tool("Comentar", MessageCircle, commenting, () =>
        setCommenting(!commenting),
      )}
      {studio.mode === "quadro" && (
        <>
          <div className="App-toolbar__divider" />
          <ModeSwitch />
        </>
      )}
    </>,
    host,
  );
}
