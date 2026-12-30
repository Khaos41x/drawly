import { useEffect, useRef, useState } from "react";

export type OutlineItem = { id: string; text: string; level: number };

/** Where a chosen heading stops, counted from the top of the page in sight. */
const LANDING = 8;
/** A heading this close to the top is already the one being read. */
const READING = 96;
/** What a person does to scroll; choosing an item also scrolls, but is not this. */
const HANDS = ["wheel", "touchmove", "pointerdown", "keydown"] as const;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The headings of the document. How it looks depends on the room beside the
 * text, never on the window: with room it is a list; without it, a few strokes
 * that open the same list over the page (see "Outline" in document.css).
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
  const list = useRef<HTMLDivElement>(null);
  // Only matters while the strokes are there: the list is over the page.
  const [open, setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const strokes = useRef<HTMLDivElement>(null);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const opening = useRef(false);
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
          leaving.current = setTimeout(() => setOpen(false), 160);
        }}
        // The first touch only opens; it must not reach the item under it.
        onPointerDownCapture={(event) => {
          opening.current =
            event.pointerType !== "mouse" &&
            !open &&
            !!strokes.current?.clientWidth;
          if (opening.current) setOpen(true);
        }}
        onClickCapture={(event) => {
          if (opening.current) event.stopPropagation();
          opening.current = false;
        }}
        // The caret stays where the person was writing.
        onMouseDown={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          setOpen(false);
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <div className="doc-outline-strokes" aria-hidden="true" ref={strokes}>
          {items.map(({ id, level }) => (
            <i key={id} data-depth={depth(level)} data-on={id === active} />
          ))}
        </div>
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
                  words.scrollHeight > words.clientHeight ? text : "";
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
      </nav>
    </div>
  );
}
