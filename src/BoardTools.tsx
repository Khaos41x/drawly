import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calculator as CalculatorIcon } from "lucide-react";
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
  anchor: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open || !panel.current || !anchor.current) return;
    // The right edge lines up with the last button of the corner.
    const button = anchor.current.getBoundingClientRect();
    const below = button.top > innerHeight / 2;
    const corner = below
      ? button
      : (
          anchor.current.closest(".board-controls") ?? anchor.current
        ).getBoundingClientRect();
    const { bottom, right } = corner;
    panel.current.style.top = below ? "auto" : `${bottom + 10}px`;
    panel.current.style.bottom = below
      ? `${innerHeight - button.top + 10}px`
      : "auto";
    panel.current.style.right = `${Math.max(8, document.documentElement.clientWidth - right)}px`;
    panel.current.querySelector<HTMLElement>("[data-autofocus]")?.focus();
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
        anchor.current?.focus();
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

export function BoardTools() {
  const [open, setOpen] = useState<Tool | null>(null);
  const calculator = useRef<HTMLButtonElement>(null);
  const timer = useRef<HTMLButtonElement>(null);
  const view = useTimer();
  const toggle = (tool: Tool) =>
    setOpen((current) => (current === tool ? null : tool));
  const close = () => setOpen(null);
  const time = clock(secondsOf(view.timer, view.now));
  return (
    <>
      <button
        ref={timer}
        className="chrome-button"
        data-tool
        aria-label={view.timer.active ? `Timer, ${time}` : "Timer"}
        title="Timer"
        aria-expanded={open === "timer"}
        onClick={() => toggle("timer")}
      >
        <TimerRing timer={view.timer} now={view.now} size={16} />
        {view.timer.active && <span className="chrome-time">{time}</span>}
      </button>
      <button
        ref={calculator}
        className="chrome-button"
        data-tool
        aria-label="Calculadora"
        title="Calculadora"
        aria-expanded={open === "calculator"}
        onClick={() => toggle("calculator")}
      >
        <CalculatorIcon size={16} />
      </button>
      <Panel
        label="Timer"
        open={open === "timer"}
        anchor={timer}
        onClose={close}
      >
        <StudyTimer />
      </Panel>
      <Panel
        label="Calculadora"
        open={open === "calculator"}
        anchor={calculator}
        onClose={close}
      >
        <Calculator />
      </Panel>
    </>
  );
}
