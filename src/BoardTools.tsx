import { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calculator as CalculatorIcon,
  CircleHelp,
  Ellipsis,
  GitBranch,
  History,
  Moon,
  Sun,
} from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import { EditorChromeContext } from "./editorChromeContext";
import { useStudio, type PanelName } from "./studioContext";
import { Calculator } from "./Calculator";
import { StudyTimer } from "./StudyTimer";
import { TimerRing } from "./TimerRing";
import { clock, secondsOf } from "./lib/timer";
import { useTimer } from "./lib/timerStore";

type Tool = "calculator" | "timer";

function Panel({
  label,
  open,
  anchor,
  onClose,
  children,
}: {
  label: string;
  open: boolean;
  anchor: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open || !panel.current || !anchor.current) return;
    // The right edge lines up with the last button of the corner.
    const { bottom, right } = (
      anchor.current.closest(".board-controls") ?? anchor.current
    ).getBoundingClientRect();
    panel.current.style.top = `${bottom + 10}px`;
    panel.current.style.right = `${Math.max(8, document.documentElement.clientWidth - right)}px`;
    panel.current.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [open, anchor]);
  // It leaves as any menu does: with a click anywhere else.
  const leave = useRef(onClose);
  useEffect(() => {
    leave.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !panel.current?.contains(target) &&
        !anchor.current?.contains(target) &&
        !(target as Element).closest?.("dialog, .action-menu")
      )
        leave.current();
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  }, [open, anchor]);
  // The canvas listens to the whole document: what happens here stays here.
  const contain = (event: React.SyntheticEvent) => event.stopPropagation();
  return createPortal(
    <section
      ref={panel}
      className="tool-panel"
      role="dialog"
      aria-label={label}
      hidden={!open}
      onKeyUp={contain}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key !== "Escape") return;
        onClose();
        anchor.current?.querySelector("button")?.focus();
      }}
      onCopy={contain}
      onCut={contain}
      onPaste={contain}
      onPointerDown={contain}
      onPointerMove={contain}
      onPointerUp={contain}
      onWheel={contain}
      onContextMenu={contain}
    >
      {children}
    </section>,
    document.body,
  );
}

/** The timer, and the menu with what is used now and then. */
export function BoardTools() {
  const [open, setOpen] = useState<Tool | null>(null);
  const place = useRef<HTMLSpanElement>(null);
  const view = useTimer();
  const { codeNews, setPanel } = useStudio();
  const { theme, onToggleTheme } = useContext(EditorChromeContext);
  const close = () => setOpen(null);
  const show = (name: PanelName) => {
    close();
    setPanel(name);
  };
  const time = clock(secondsOf(view.timer, view.now));
  return (
    <span className="board-tools" ref={place}>
      <button
        className="chrome-button"
        aria-label={view.timer.active ? `Timer, ${time}` : "Timer"}
        title="Timer"
        aria-expanded={open === "timer"}
        onClick={() => setOpen(open === "timer" ? null : "timer")}
      >
        <TimerRing timer={view.timer} now={view.now} size={16} />
        {view.timer.active && <span className="chrome-time">{time}</span>}
      </button>
      <ActionMenu
        className="chrome-button"
        label="Mais"
        items={[
          {
            icon: History,
            label: "Histórico",
            onSelect: () => show("historico"),
          },
          {
            icon: GitBranch,
            label: codeNews === null ? "Ligar ao GitHub" : "GitHub",
            onSelect: () => show("github"),
          },
          {
            icon: CalculatorIcon,
            label: "Calculadora",
            onSelect: () =>
              setOpen(open === "calculator" ? null : "calculator"),
          },
          {
            icon: theme === "dark" ? Sun : Moon,
            label: theme === "dark" ? "Usar tema claro" : "Usar tema escuro",
            onSelect: onToggleTheme,
          },
          {
            icon: CircleHelp,
            label: "Ajuda",
            onSelect: () => void window.open("/ajuda", "_blank", "noopener"),
          },
        ]}
      >
        <Ellipsis size={18} />
      </ActionMenu>
      <Panel
        label="Timer"
        open={open === "timer"}
        anchor={place}
        onClose={close}
      >
        <StudyTimer />
      </Panel>
      <Panel
        label="Calculadora"
        open={open === "calculator"}
        anchor={place}
        onClose={close}
      >
        <Calculator />
      </Panel>
    </span>
  );
}
