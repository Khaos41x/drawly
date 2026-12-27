import { X } from "lucide-react";

/** Column beside the board. Keys typed here never reach the drawing. */
export function SidePanel({
  title,
  side = "right",
  onClose,
  children,
}: {
  title: string;
  side?: "left" | "right";
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <aside
      className={`side-panel ${side}`}
      aria-label={title}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" && !event.defaultPrevented) onClose();
      }}
      onKeyUp={(event) => event.stopPropagation()}
      onPaste={(event) => event.stopPropagation()}
      onCopy={(event) => event.stopPropagation()}
      onCut={(event) => event.stopPropagation()}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon-button" aria-label="Fechar" onClick={onClose}>
          <X size={18} />
        </button>
      </header>
      {children}
    </aside>
  );
}
