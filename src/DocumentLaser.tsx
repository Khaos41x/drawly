import { useEffect, useRef } from "react";
import type { Collaboration } from "./lib/collaboration";
import { LASER, LaserTrails } from "./lib/laser";
import { colorOf } from "./lib/people";

/** The same drawing as the laser of the board. */
export const LaserIcon = ({ size }: { size: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <g transform="rotate(90 10 10)">
      <path d="m9.644 13.69 7.774-7.773a2.357 2.357 0 0 0-3.334-3.334l-7.773 7.774L8 12l1.643 1.69Z" />
      <path d="m13.25 3.417 3.333 3.333M10 10l2-2M5 15l3-3M2.156 17.894l1-1M5.453 19.029l-.144-1.407M2.377 11.887l.866 1.118M8.354 17.273l-1.194-.758M.953 14.652l1.408.13" />
    </g>
  </svg>
);

/** A point tied to a block: the text wraps differently on each screen.
 *  [block, across, down, milliseconds since the first point of the message] */
type Spot = [string, number, number, number];
type Place = { id: string; box: DOMRect };

const placesOf = (page: HTMLElement): Place[] =>
  [...page.querySelectorAll<HTMLElement>(".bn-block-content")].flatMap(
    (node) => {
      const id = node.closest<HTMLElement>('[data-node-type="blockContainer"]')
        ?.dataset.id;
      const box = node.getBoundingClientRect();
      return id && box.height ? [{ id, box }] : [];
    },
  );

/** Quick scribbles over the page, that fade by themselves. Whoever is in the
 *  document sees them, in the color of the person. */
export function DocumentLaser({
  on,
  scroller,
  page,
  room,
  userId,
  people,
}: {
  on: boolean;
  scroller: React.RefObject<HTMLDivElement | null>;
  page: React.RefObject<HTMLElement | null>;
  room: Collaboration | null;
  userId: string;
  people: { id: string }[];
}) {
  const svg = useRef<SVGSVGElement>(null);
  const trails = useRef<LaserTrails>(null);
  const together = useRef(people);
  useEffect(() => {
    together.current = people;
  });
  useEffect(() => {
    const mine = new LaserTrails(svg.current!);
    trails.current = mine;
    return () => mine.stop();
  }, []);

  useEffect(() => {
    if (!room) return;
    const waiting = new Set<ReturnType<typeof setTimeout>>();
    const stop = room.listen("doc-laser", (payload) => {
      const person = payload?.pessoa;
      const known = together.current.map(({ id }) => id);
      const root = scroller.current;
      if (
        !root ||
        !page.current ||
        typeof person !== "string" ||
        !known.includes(person) ||
        !Array.isArray(payload?.pontos)
      )
        return;
      const hand = `${person}:${String(payload.session)}`;
      const places = new Map(
        placesOf(page.current).map(({ id, box }) => [id, box]),
      );
      const top = page.current.getBoundingClientRect();
      const view = root.getBoundingClientRect();
      const later = (work: () => void, delay: number) => {
        const timer = setTimeout(() => {
          waiting.delete(timer);
          work();
        }, delay);
        waiting.add(timer);
      };
      if (payload.comeco) trails.current?.start(hand, colorOf(person, known));
      let last = 0;
      for (const spot of payload.pontos.slice(0, 300) as Spot[]) {
        if (!Array.isArray(spot) || !spot.slice(1).every(Number.isFinite))
          continue;
        const [id, across, down, after] = spot;
        const box = places.get(id);
        const x = (box ?? top).left + across * (box ?? top).width;
        const y = box ? box.top + down * box.height : top.top + down;
        last = Math.min(2000, Math.max(0, after));
        // Drawn at the pace of the hand, not all at once.
        later(
          () =>
            trails.current?.add(
              hand,
              x - view.left + root.scrollLeft,
              y - view.top + root.scrollTop,
            ),
          last,
        );
      }
      if (payload.fim) later(() => trails.current?.end(hand), last + 1);
    });
    return () => {
      stop();
      waiting.forEach(clearTimeout);
    };
  }, [room, scroller, page]);

  useEffect(() => {
    const root = scroller.current;
    if (!on || !root) return;
    let drawing = -1;
    let places: Place[] = [];
    let start = 0;
    let fresh = false;
    let spots: Spot[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const send = (end: boolean) => {
      clearTimeout(timer);
      timer = undefined;
      if (!spots.length && !end) return;
      const pontos = spots;
      const comeco = fresh;
      spots = [];
      fresh = false;
      if (!room || room.getState().online.length < 2) return;
      void room
        .send("doc-laser", { pessoa: userId, comeco, fim: end, pontos })
        .catch(() => undefined);
    };
    const add = ({ clientX, clientY }: PointerEvent) => {
      const view = root.getBoundingClientRect();
      trails.current?.add(
        "",
        clientX - view.left + root.scrollLeft,
        clientY - view.top + root.scrollTop,
      );
      // The page may have rolled since the places were taken.
      const rolled = root.scrollTop - start;
      const near = places.findLast(({ box }) => box.top - rolled <= clientY);
      const box = near?.box ?? page.current!.getBoundingClientRect();
      if (!spots.length) began = performance.now();
      spots.push([
        near?.id ?? "",
        (clientX - box.left) / box.width,
        near ? (clientY - box.top + rolled) / box.height : clientY - box.top,
        Math.round(performance.now() - began),
      ]);
      timer ??= setTimeout(() => send(false), room?.sendInterval() ?? 200);
    };
    let began = 0;
    /** What stays in reach with the laser on. */
    const spared = (event: Event) =>
      !!(event.target as Element).closest(".doc-outline, .doc-comment");
    const down = (event: PointerEvent) => {
      const view = root.getBoundingClientRect();
      if (
        event.button ||
        spared(event) ||
        event.clientX > view.left + root.clientWidth
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (drawing >= 0) return;
      drawing = event.pointerId;
      root.setPointerCapture(drawing);
      places = placesOf(page.current!);
      start = root.scrollTop;
      fresh = true;
      trails.current?.start("", LASER);
      add(event);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId === drawing) add(event);
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== drawing) return;
      drawing = -1;
      trails.current?.end("");
      send(true);
    };
    // Under the laser the page is only a page: no caret, link or button.
    const block = (event: Event) => {
      if (spared(event) || (event as MouseEvent).button) return;
      event.preventDefault();
      event.stopPropagation();
    };
    root.addEventListener("pointerdown", down, true);
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", up);
    root.addEventListener("pointercancel", up);
    for (const name of ["mousedown", "click", "dblclick", "dragstart"])
      root.addEventListener(name, block, true);
    return () => {
      if (drawing >= 0) {
        trails.current?.end("");
        send(true);
      }
      clearTimeout(timer);
      root.removeEventListener("pointerdown", down, true);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", up);
      for (const name of ["mousedown", "click", "dblclick", "dragstart"])
        root.removeEventListener(name, block, true);
    };
  }, [on, scroller, page, room, userId]);

  return <svg className="doc-laser" ref={svg} aria-hidden="true" />;
}
