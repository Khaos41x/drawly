import { useId, useRef } from "react";
import type { LucideIcon } from "lucide-react";

export type MenuItem = {
  icon: LucideIcon;
  label: string;
  danger?: boolean;
  onSelect: () => void;
};
export function ActionMenu({
  label,
  items,
  className,
  header,
  children,
}: {
  label: string;
  items: MenuItem[];
  className: string;
  header?: React.ReactNode;
  children: React.ReactNode;
}) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  return (
    <>
      <button
        className={className}
        popoverTarget={id}
        aria-label={label}
        aria-haspopup="menu"
        onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const height = items.length * 38 + (header ? 60 : 0) + 12;
          if (!menu.current) return;
          const below = bounds.bottom + 6;
          menu.current.style.left = `${Math.max(8, Math.min(bounds.right - 220, window.innerWidth - 228))}px`;
          menu.current.style.top = `${below + height > window.innerHeight ? Math.max(8, bounds.top - height - 6) : below}px`;
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            event.currentTarget.click();
          }
        }}
      >
        {children}
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        className="action-menu"
        aria-label={label}
        onToggle={(event) => {
          if (event.currentTarget.matches(":popover-open"))
            event.currentTarget.querySelector("button")?.focus();
        }}
        onKeyDown={(event) => {
          const buttons = Array.from(
            event.currentTarget.querySelectorAll("button"),
          );
          const index = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? buttons.length - 1
                  : (index +
                      (event.key === "ArrowDown" ? 1 : -1) +
                      buttons.length) %
                    buttons.length;
            buttons[next]?.focus();
          }
        }}
      >
        {header}
        {items.map(({ icon: Icon, label: text, danger, onSelect }) => (
          <button
            key={text}
            role="menuitem"
            className={danger ? "text-button danger-text" : "text-button"}
            onClick={() => {
              menu.current?.hidePopover();
              onSelect();
            }}
          >
            <Icon size={16} aria-hidden="true" /> {text}
          </button>
        ))}
      </div>
    </>
  );
}
