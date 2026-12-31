import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type OutlineItem = { id: string; text: string; level: number };

/** Where a chosen heading stops, counted from the top of the page in sight. */
const LANDING = 8;
/** A heading this close to the top is already the one being read. */
const READING = 96;
/** What a person does to scroll; choosing an item also scrolls, but is not this. */
const HANDS = ["wheel", "touchmove", "pointerdown", "keydown"] as const;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The headings of the document: one bar each, at the right edge of the page.
 * The names only exist while the list is open, so nothing of them can linger
 * on the page (see "Outline" in document.css).
 */
export function DocumentOutline({
  items,
  scroller,
  nodeOf,
  layout,
}: {
  items: OutlineItem[];
  scroller: React.RefObject<HTMLDivElement | null>;
  nodeOf: (id: string) => HTMLElement | null | undefined;
  /** Changes whenever the text moves. */
  layout: number;
}) {
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const bars = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const byKeyboard = useRef(false);
  // The last headings may never reach the top: a chosen one stays marked until
  // the person scrolls.
  const chosen = useRef(false);

  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const start = root.getBoundingClientRect().top - root.scrollTop;
    // A heading inside a folded block has no place on the page.
    const places = items.flatMap(({ id }) => {
      const node = nodeOf(id);
      return node?.getClientRects().length
        ? [{ id, top: node.getBoundingClientRect().top - start }]
        : [];
    });
    let frame = 0;
    const read = () => {
      frame = 0;
      if (chosen.current) return;
      const end = root.scrollHeight - root.clientHeight;
      const atEnd = end > 0 && root.scrollTop >= end - 2;
      const line = root.scrollTop + READING;
      setActive(
        (atEnd ? places : places.filter(({ top }) => top <= line)).at(-1)?.id ??
          places[0]?.id ??
          null,
      );
    };
    const later = () => {
      frame ||= requestAnimationFrame(read);
    };
    const release = () => {
      chosen.current = false;
    };
    later();
    root.addEventListener("scroll", later, { passive: true });
    for (const hand of HANDS)
      root.addEventListener(hand, release, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener("scroll", later);
      for (const hand of HANDS) root.removeEventListener(hand, release);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nodeOf only reads the page
  }, [items, layout, scroller]);

  // The list opens where the reading is.
  useLayoutEffect(() => {
    const box = list.current;
    if (!open || !box) return;
    const item =
      box.querySelector<HTMLElement>("[aria-current]") ??
      box.querySelector<HTMLElement>("button")!;
    box.scrollTop =
      item.offsetTop - (box.clientHeight - item.offsetHeight) / 2;
    if (byKeyboard.current) item.focus({ preventScroll: true });
    byKeyboard.current = false;
  }, [open]);

  // A long list follows the reading, without moving the page.
  useEffect(() => {
    const box = list.current;
    const item = box?.querySelector<HTMLElement>("[aria-current]");
    if (!box || !item || box.matches(":hover")) return;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < box.scrollTop) box.scrollTop = top - 8;
    else if (bottom > box.scrollTop + box.clientHeight)
      box.scrollTop = bottom - box.clientHeight + 8;
  }, [active]);

  useEffect(() => () => clearTimeout(leaving.current), []);
  // A finger has no way to leave: touching anywhere else closes the list.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!nav.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  }, [open]);

  const go = (id: string) => {
    const root = scroller.current;
    let node = nodeOf(id);
    // Inside a folded block: go to the block that hides it.
    while (node && !node.getClientRects().length)
      node = node.parentElement?.closest<HTMLElement>(
        '[data-node-type="blockContainer"]',
      );
    if (!root || !node) return;
    chosen.current = true;
    setActive(id);
    root.scrollTo({
      top:
        root.scrollTop +
        node.getBoundingClientRect().top -
        root.getBoundingClientRect().top -
        LANDING,
      behavior: calm() ? "auto" : "smooth",
    });
  };

  if (items.length < 2) return null;
  // A document that starts at "Título 2" has no empty step on the left.
  const first = Math.min(...items.map(({ level }) => level));
  const depth = (level: number) => Math.min(level - first, 2);
  return (
    <div className="doc-outline-room">
      <nav
        className="doc-outline"
        aria-label="Neste documento"
        ref={nav}
        data-open={open}
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return;
          clearTimeout(leaving.current);
          setOpen(true);
        }}
        // A hand that slips out for a moment does not lose the list.
        onPointerLeave={(event) => {
          if (event.pointerType !== "mouse") return;
          leaving.current = setTimeout(() => {
            if (!nav.current?.contains(document.activeElement)) setOpen(false);
          }, 120);
        }}
        // The caret stays where the person was writing.
        onMouseDown={(event) => event.preventDefault()}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !open) return;
          event.stopPropagation();
          bars.current?.focus();
          setOpen(false);
        }}
      >
        <button
          type="button"
          className="doc-outline-bars"
          aria-label="Títulos do documento"
          aria-expanded={open}
          ref={bars}
          onClick={(event) => {
            byKeyboard.current = event.detail === 0;
            setOpen(true);
          }}
        >
          {items.map(({ id, level }) => (
            <i key={id} data-depth={depth(level)} data-on={id === active} />
          ))}
        </button>
        {open && (
          <div className="doc-outline-list" ref={list}>
            {items.map(({ id, text, level }) => (
              <button
                key={id}
                type="button"
                data-depth={depth(level)}
                aria-current={id === active ? "location" : undefined}
                onPointerEnter={({ currentTarget: item }) => {
                  const words = item.firstElementChild!;
                  item.title =
                    words.scrollWidth > words.clientWidth ? text : "";
                }}
                onClick={({ nativeEvent }) => {
                  go(id);
                  // Under a finger the list would stay over the text.
                  if ((nativeEvent as PointerEvent).pointerType === "touch")
                    setOpen(false);
                }}
              >
                <span>{text}</span>
              </button>
            ))}
          </div>
        )}
      </nav>
    </div>
  );
}
