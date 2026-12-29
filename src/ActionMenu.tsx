import { Fragment, useId, useRef } from "react";
import { Check, type LucideIcon } from "lucide-react";
import { fold } from "./lib/search";

export type MenuItem = {
  icon?: LucideIcon;
  /** A face or a sample of color in place of the icon. */
  lead?: React.ReactNode;
  label: string;
  danger?: boolean;
  /** Present in menus that choose one value. */
  checked?: boolean;
  /** Quiet words at the end of the line. */
  hint?: string;
  /** Called with true while the mouse or the keyboard is on the item. */
  onPeek?: (on: boolean) => void;
  onSelect: () => void;
};
const gap = 8;
export function place(menu: HTMLElement, x: number, y: number, above = y) {
  const { offsetWidth: width, offsetHeight: height } = menu;
  const up = y + height > innerHeight - gap && above - height > gap;
  menu.style.left = `${Math.max(gap, Math.min(x, innerWidth - width - gap))}px`;
  menu.style.top = `${up ? above - height : Math.max(gap, Math.min(y, innerHeight - height - gap))}px`;
  menu.style.transformOrigin = up ? "bottom" : "top";
}
/** The right button opens the menu that lives inside this element. */
export function openMenuHere(event: React.MouseEvent<HTMLElement>) {
  const target = event.target as Element;
  const menu = event.currentTarget.querySelector<HTMLElement>(".action-menu");
  if (!menu || target.closest("input, textarea, .action-menu")) return;
  event.preventDefault();
  event.stopPropagation();
  const { clientX, clientY } = event;
  const open = () => {
    menu.showPopover();
    place(menu, clientX, clientY);
  };
  // Where the menu comes before the release, that release would close it.
  if (event.buttons)
    addEventListener("pointerup", () => setTimeout(open), { once: true });
  else open();
}

export function ActionMenu({
  label,
  items,
  className,
  header,
  align = "end",
  disabled,
  children,
}: {
  label: string;
  items: MenuItem[];
  className: string;
  header?: React.ReactNode;
  align?: "start" | "end";
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: "", at: 0 });
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={className}
        popoverTarget={id}
        aria-label={label}
        aria-haspopup="menu"
        disabled={disabled}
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
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        onBeforeToggle={(event) => {
          const element = event.currentTarget;
          const button = trigger.current!;
          if (event.newState !== "open") return;
          element.style.minWidth =
            align === "start" ? `${button.offsetWidth}px` : "";
          // Its size is only known once it is there, still before the paint.
          requestAnimationFrame(() => {
            if (!element.matches(":popover-open") || element.style.top) return;
            const bounds = button.getBoundingClientRect();
            place(
              element,
              align === "start"
                ? bounds.left
                : bounds.right - element.offsetWidth,
              bounds.bottom + 6,
              bounds.top - 6,
            );
          });
        }}
        onToggle={(event) => {
          const element = event.currentTarget;
          if (event.newState === "open")
            (
              element.querySelector<HTMLElement>('[aria-checked="true"]') ??
              element.querySelector("button")
            )?.focus();
          else element.style.top = "";
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") event.stopPropagation();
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
          } else if (/^[\p{L}\p{N}]$/u.test(event.key) && !event.ctrlKey) {
            const now = Date.now();
            const text =
              (now - typed.current.at < 700 ? typed.current.text : "") +
              fold(event.key);
            typed.current = { text, at: now };
            buttons
              .find((item) => fold(item.textContent ?? "").startsWith(text))
              ?.focus();
          }
        }}
      >
        {header}
        {items.map((item, index) => (
          <Fragment key={index}>
            {item.danger && index > 0 && !items[index - 1].danger && <hr />}
            <button
              type="button"
              role={item.checked === undefined ? "menuitem" : "menuitemradio"}
              aria-checked={item.checked}
              className={
                item.danger ? "text-button danger-text" : "text-button"
              }
              onClick={() => {
                menu.current?.hidePopover();
                item.onSelect();
              }}
              onPointerEnter={() => item.onPeek?.(true)}
              onPointerLeave={() => item.onPeek?.(false)}
              onFocus={(event) =>
                event.currentTarget.matches(":focus-visible") &&
                item.onPeek?.(true)
              }
              onBlur={() => item.onPeek?.(false)}
            >
              {item.icon ? (
                <item.icon size={16} strokeWidth={1.8} aria-hidden="true" />
              ) : (
                item.lead
              )}
              <span className="truncate">{item.label}</span>
              {item.hint && <small className="menu-hint">{item.hint}</small>}
              {item.checked && (
                <Check className="menu-check" size={15} aria-hidden="true" />
              )}
            </button>
          </Fragment>
        ))}
      </div>
    </>
  );
}
