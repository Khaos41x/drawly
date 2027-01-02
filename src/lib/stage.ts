import { exportScene, getCommonBounds } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  BinaryFileData,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import { AI_NAME } from "./ai";
import { boxOf } from "./pieces";
import {
  air,
  endOf,
  float,
  plan,
  startOf,
  walkPath,
  type Leg,
  type Route,
  type Spot,
} from "./route";
import {
  handsFor,
  manyPieces,
  paceOf,
  pickTask,
  timeFor,
  type Task,
} from "./swarm";

type Exported = Parameters<typeof exportScene>[0]["data"]["elements"];
type State = ReturnType<Route["at"]>;
interface Hand {
  node: HTMLElement;
  spot: Spot;
  velocity: Spot;
  /** Where it stays while it has nothing to do. */
  goal: Spot;
  phase: number;
  /** When it became free, so that the next movement loses no time. */
  since: number;
  run: { route: Route; start: number; show: (state: State) => void } | null;
  end: (() => void) | null;
}
/** One movement of the pen, or something that happens while it goes on. */
interface Beat {
  weight: number;
  /** Where the hand passes; what has no place happens by itself. */
  points: Spot[] | null;
  /** Writing and painting: a ripple, not corners. */
  even?: boolean;
  /** Lasts this long by itself, without holding the hand. */
  alone?: number;
  show: (part: number) => void;
}
interface Ink {
  svg: SVGSVGElement;
  beats: Beat[];
}

const padding = 12;
const arrow =
  '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z"/></svg>';
const colors = [
  "#2b6cff",
  "#7048e8",
  "#0b7a6b",
  "#c2410c",
  "#c2255c",
  "#8a5a00",
];
export const calm = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
const frames = (count: number) =>
  new Promise<void>((resolve) => {
    const next = () => (count-- > 0 ? requestAnimationFrame(next) : resolve());
    if (document.hidden) resolve();
    else next();
  });

/** The dashes that leave only the first stretch of a line in sight. */
export function dashesFor(length: number, pattern: readonly number[]) {
  if (!pattern.length) return `${length} 99999`;
  const dashes: number[] = [];
  let left = length;
  for (let index = 0; left > 0; index++) {
    const next = Math.min(left, pattern[index % pattern.length]);
    dashes.push(next);
    left -= next;
  }
  // The line ends in a gap, whatever it was doing.
  if (dashes.length % 2) dashes.push(99999);
  else dashes[dashes.length - 1] += 99999;
  return dashes.join(" ");
}

const strokesOf = (node: Element) =>
  (node.getAttribute("d") ?? "").match(/M[^M]*/g) ?? [];

/** Every stroke, word and picture of a drawing, in the order a hand does it. */
function beatsOf(svg: SVGSVGElement, corner: Spot): Beat[] {
  const nodes = [
    ...svg.querySelectorAll<SVGGraphicsElement>("path, text, use, image"),
  ].filter((node) => !node.closest("defs, mask, symbol, clipPath"));
  // Everything is measured before anything changes: the page is laid out once.
  const page = svg.getScreenCTM()?.inverse();
  const matrices = new Map<Node | null, DOMMatrix>();
  const matrixOf = (node: SVGGraphicsElement) => {
    const key = node.hasAttribute("transform") ? node : node.parentNode;
    const known = matrices.get(key);
    if (known) return known;
    const here = node.getScreenCTM();
    const made = here && page ? page.multiply(here) : new DOMMatrix();
    matrices.set(key, made);
    return made;
  };
  const isPlain = (node: SVGGraphicsElement) =>
    node instanceof SVGPathElement && node.getAttribute("stroke") !== "none";
  const measured = new Map(
    nodes.map((node) => {
      const words =
        node instanceof SVGTextElement ? (node.textContent ?? "") : "";
      let reach = 0;
      return [
        node,
        {
          matrix: matrixOf(node),
          box:
            isPlain(node) && strokesOf(node).length <= 24
              ? new DOMRect()
              : node.getBBox(),
          edges: [...words].map((letter) =>
            (node as SVGTextElement).getSubStringLength(
              0,
              (reach += letter.length),
            ),
          ),
        },
      ] as const;
    }),
  );
  const placeOf = (node: SVGGraphicsElement) => {
    const { a, b, c, d, e, f } = measured.get(node)!.matrix;
    return (x: number, y: number) => ({
      x: corner.x + a * x + c * y + e,
      y: corner.y + b * x + d * y + f,
    });
  };
  /** From left to right, going up and down as someone who writes. */
  const wave = (
    place: (x: number, y: number) => Spot,
    { x, y, width }: DOMRect,
    height: number,
    middle: number,
    turns: number,
  ) => {
    const count = Math.max(8, Math.min(90, Math.ceil(turns * 8)));
    return Array.from({ length: count + 1 }, (_, index) => {
      const part = index / count;
      return place(
        x + width * part,
        y + middle + Math.sin(part * turns * Math.PI * 2) * height,
      );
    });
  };
  /** Shown from left to right, as if the hand went over it. */
  const wash = (node: SVGGraphicsElement, weight: number): Beat => {
    const { box } = measured.get(node)!;
    node.style.visibility = "hidden";
    return {
      weight,
      even: true,
      points: wave(
        placeOf(node),
        box,
        Math.min(box.height * 0.28, box.width * 0.1),
        box.height / 2,
        Math.max(1, Math.min(4, box.width / Math.max(20, box.height))),
      ),
      show: (part) => {
        node.style.visibility = "";
        node.style.clipPath =
          part < 1 ? `inset(-9px ${(1 - part) * 100}% -9px -9px)` : "";
      },
    };
  };
  const beats: Beat[] = [];
  // The editor paints the inside and then the line; a hand does the opposite.
  const parents = [...new Set(nodes.map((node) => node.parentNode))];
  const ordered = parents.flatMap((parent) => {
    const mine = nodes.filter((node) => node.parentNode === parent);
    return mine.every(({ tagName }) => tagName === "path")
      ? mine.toReversed()
      : mine;
  });
  for (const node of ordered) {
    if (node instanceof SVGTextElement) {
      const words = node.textContent ?? "";
      const letters = [...words];
      if (!words.trim()) continue;
      const { box, edges } = measured.get(node)!;
      // The letters are born where they stay, also when the line is centered.
      if (node.getAttribute("text-anchor") === "middle") {
        node.setAttribute("text-anchor", "start");
        node.setAttribute("x", String(box.x));
      }
      const points = wave(
        placeOf(node),
        box,
        box.height * 0.07,
        box.height * 0.74,
        letters.length / 2.6,
      );
      node.textContent = "";
      let shown = 0;
      beats.push({
        weight: letters.length * 16,
        even: true,
        points,
        show: (part) => {
          const reached = part * (edges.at(-1) ?? 0) + 1;
          const count =
            part < 1 ? edges.filter((edge) => edge <= reached).length : -1;
          if (count === shown) return;
          shown = count;
          node.textContent =
            count < 0 ? words : letters.slice(0, count).join("");
        },
      });
    } else if (!(node instanceof SVGPathElement)) {
      const place = placeOf(node);
      const { x, y, width, height } = measured.get(node)!.box;
      node.style.opacity = "0";
      node.style.transformBox = "fill-box";
      node.style.transformOrigin = "center";
      const parent = node.getAttribute("transform");
      beats.push({
        weight: 60,
        points: [0.55, 0.65, 0.75, 0.85].map((part) =>
          place(x + width * part, y + height * (0.86 - part * 0.1)),
        ),
        show: () => undefined,
      });
      beats.push({
        weight: 0,
        points: null,
        alone: 340,
        show: (part) => {
          node.style.opacity = String(Math.min(1, part * 2.5));
          // A picture lands: a little bigger than it is, then in its size.
          if (!parent)
            node.style.scale =
              part < 1
                ? String(0.6 + 0.4 * part + Math.sin(part * Math.PI) * 0.14)
                : "";
        },
      });
    } else if (node.getAttribute("stroke") === "none") {
      // What the pen fills by itself is a brush; the rest is color inside.
      if (node.parentElement?.getAttribute("stroke") === "none")
        beats.push(wash(node, measured.get(node)!.box.width));
      else {
        node.style.opacity = "0";
        beats.push({
          weight: 0,
          points: null,
          alone: 260,
          show: (part) => {
            node.style.opacity = part < 1 ? String(part) : "";
          },
        });
      }
    } else {
      const strokes = strokesOf(node);
      const pattern = (node.getAttribute("stroke-dasharray") ?? "")
        .split(/[ ,]+/)
        .map(Number)
        .filter((dash) => dash > 0);
      if (strokes.length > 24) {
        beats.push(wash(node, 160));
        continue;
      }
      const place = placeOf(node);
      const lines = strokes.map((d) => {
        const line = node.cloneNode() as SVGPathElement;
        line.setAttribute("d", d);
        line.style.visibility = "hidden";
        node.before(line);
        const { points, length } = walkPath(d);
        return { line, length, points, from: points[0], to: points.at(-1)! };
      });
      node.remove();
      // A sketched line is made of two strokes: the hand passes only once.
      const passes: (typeof lines)[] = [];
      for (const line of lines) {
        const other = passes.at(-1)?.[0];
        const twin =
          other &&
          Math.hypot(other.from.x - line.from.x, other.from.y - line.from.y) <
            9 &&
          Math.hypot(other.to.x - line.to.x, other.to.y - line.to.y) < 9;
        if (twin) passes.at(-1)!.push(line);
        else passes.push([line]);
      }
      for (const pass of passes) {
        const [{ points, length: total }] = pass;
        beats.push({
          weight: Math.max(12, total),
          points: points.map(({ x, y }) => place(x, y)),
          show: (part) => {
            for (const { line, length } of pass) {
              line.style.visibility = "";
              if (part < 1)
                line.setAttribute(
                  "stroke-dasharray",
                  dashesFor(Math.max(0.1, length * part), pattern),
                );
              else if (pattern.length)
                line.setAttribute("stroke-dasharray", pattern.join(" "));
              else line.removeAttribute("stroke-dasharray");
            }
          },
        });
      }
    }
  }
  return beats;
}

/**
 * A painting or a plan has hundreds of pieces: the hand sweeps the whole of
 * it once, and the layers appear from what is behind to the last detail.
 */
function layersOf(
  svg: SVGSVGElement,
  { x, y, width, height }: ReturnType<typeof boxOf>,
): Beat[] {
  const nodes = [...svg.children].filter(
    (node) => node instanceof SVGGElement || node instanceof SVGTextElement,
  );
  const count = Math.min(44, Math.ceil(nodes.length / 6));
  const layers = Array.from({ length: count }, (_, index) => {
    const layer = document.createElementNS("http://www.w3.org/2000/svg", "g");
    const mine = nodes.slice(
      Math.round((nodes.length * index) / count),
      Math.round((nodes.length * (index + 1)) / count),
    );
    mine[0].before(layer);
    layer.append(...mine);
    layer.style.visibility = "hidden";
    return layer;
  });
  const turns = 2.5;
  const points = Array.from({ length: 121 }, (_, index) => {
    const part = index / 120;
    return {
      x: x + width * (0.5 - 0.42 * Math.cos(part * turns * Math.PI * 2)),
      y: y + height * (0.1 + 0.8 * part),
    };
  });
  let first = 0;
  return [
    {
      weight: 1,
      even: true,
      points,
      show: (part) => {
        // Three layers come in at the same time, each a little later.
        for (let index = first; index < count; index++) {
          const seen = part < 1 ? (part * (count + 3) - index) / 3 : 1;
          if (seen <= 0) break;
          layers[index].style.visibility = "";
          layers[index].style.opacity = seen < 1 ? seen.toFixed(3) : "";
          if (seen >= 1 && index === first) first++;
        }
      },
    },
  ];
}

const speedOf = ({ x, y }: Spot) => Math.hypot(x, y);

/**
 * Where Otto's hands work: over the board, in its coordinates. The ink that
 * appears here is the real drawing, so nothing moves when it becomes real.
 * One clock moves every hand, and no hand ever freezes while it is here.
 */
export class Stage {
  private api: ExcalidrawImperativeAPI | null = null;
  private theme: "light" | "dark" = "light";
  busy = false;
  private host: HTMLElement | null = null;
  private crew: Hand[] = [];
  /** What happens by itself, without holding a hand. */
  private alone = new Set<{
    start: number;
    time: number;
    show: (part: number) => void;
    end: () => void;
  }>();
  private frame = 0;
  /** The time of the hands. A hiccup of the browser delays them, never skips. */
  private clock = 0;
  private seen = 0;
  private rushing = false;
  private over = new Map<string, { opacity?: number; offset?: Spot }>();
  private readonly name: string;
  constructor(name = AI_NAME) {
    this.name = name;
  }

  prepare(api: ExcalidrawImperativeAPI | null, theme: "light" | "dark") {
    this.api = api;
    this.theme = theme;
  }
  mount(host: HTMLElement) {
    this.host = host;
    const hidden = () => document.hidden && this.settle();
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      this.settle();
      this.crew = [];
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      host.replaceChildren();
      this.host = null;
    };
  }
  /** Nobody is watching the movement, or asked not to have any. */
  private get still() {
    return !this.host || this.rushing || document.hidden || calm();
  }
  private get zoom() {
    return this.api?.getAppState().zoom.value ?? 1;
  }
  private settle() {
    for (const hand of this.crew) hand.end?.();
    for (const { end } of [...this.alone]) end();
  }
  /** Finishes what is on the way at once. */
  async rush(work: Promise<unknown>) {
    this.rushing = true;
    this.settle();
    await work.catch(() => undefined);
    this.rushing = false;
  }

  private wake() {
    if (this.frame || !this.host) return;
    this.seen = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }
  private readonly tick = (real: number) => {
    const elapsed = Math.max(0, Math.min(34, real - this.seen));
    this.seen = real;
    const now = (this.clock += elapsed);
    const pixel = 1 / this.zoom;
    for (const hand of this.crew) {
      if (hand.run) {
        const { route, start, show } = hand.run;
        const state = route.at(now - start);
        hand.velocity = state.velocity;
        this.put(hand, state.spot);
        if (now - start < route.time) show(state);
        else {
          hand.since = start + route.time;
          hand.goal = {
            x: hand.spot.x + hand.velocity.x * 140,
            y: hand.spot.y + hand.velocity.y * 140,
          };
          hand.end?.();
        }
      } else if (!calm()) {
        const next = float(hand, hand.goal, now, elapsed, hand.phase, pixel);
        hand.velocity = next.velocity;
        hand.since = now;
        this.put(hand, next.spot);
      }
    }
    for (const item of [...this.alone]) {
      const part = (now - item.start) / item.time;
      if (part >= 1) item.end();
      else if (part > 0) item.show(part);
    }
    this.frame =
      this.crew.length || this.alone.size
        ? requestAnimationFrame(this.tick)
        : 0;
  };
  /** Something that lives by itself for a moment. */
  private play(time: number, show: (part: number) => void) {
    return new Promise<void>((resolve) => {
      if (this.still) {
        show(1);
        return resolve();
      }
      this.wake();
      const item = {
        start: this.clock,
        time,
        show,
        end: () => {
          clearTimeout(late);
          this.alone.delete(item);
          show(1);
          resolve();
        },
      };
      const late = setTimeout(item.end, time + 600);
      this.alone.add(item);
    });
  }
  /** Goes to where the work starts and through all of it, without stopping. */
  private go(
    hand: Hand,
    legs: readonly Leg[],
    {
      show = () => undefined,
      rest = false,
      pace = 1,
    }: {
      show?: (state: State, done: boolean) => void;
      rest?: boolean;
      pace?: number;
    } = {},
  ) {
    const all = [...legs];
    const first = legs[0]?.points;
    if (first) {
      const moving = speedOf(hand.velocity);
      const way = moving > 0.06 && {
        x: hand.velocity.x / moving,
        y: hand.velocity.y / moving,
      };
      all.unshift(
        this.through(
          hand.spot,
          first[0],
          way || null,
          first.length > 1 ? startOf(first) : null,
          pace,
        ),
      );
    }
    const route = plan(all, speedOf(hand.velocity), rest, 95 * pace ** 0.6);
    return new Promise<void>((resolve) => {
      const last = () => {
        const state = route.at(route.time);
        this.put(hand, state.spot);
        show({ ...state, passed: all.length - 1 }, true);
      };
      if (this.still || !route.time) {
        last();
        return resolve();
      }
      this.wake();
      hand.end = () => {
        clearTimeout(late);
        hand.run = null;
        hand.end = null;
        last();
        resolve();
      };
      const late = setTimeout(() => hand.end?.(), route.time * 1.5 + 1500);
      hand.run = {
        route,
        start: Math.max(hand.since, this.clock - 34),
        show: (state) => show(state, false),
      };
    });
  }
  private through(
    from: Spot,
    to: Spot,
    leaving: Spot | null,
    arriving: Spot | null,
    pace: number,
  ): Leg {
    const zoom = this.zoom;
    const far = Math.hypot(to.x - from.x, to.y - from.y) * zoom;
    const quick = Math.min(2.7, 0.75 + far / 300) / pace ** 0.4;
    return {
      points: air(from, to, leaving, arriving, 170 / zoom),
      speed: quick / zoom,
    };
  }

  private put(hand: Hand, spot: Spot) {
    hand.spot = spot;
    hand.node.style.transform = `translate(${spot.x.toFixed(2)}px, ${spot.y.toFixed(2)}px)`;
  }
  private down(hand: Hand, on: boolean) {
    hand.node.classList.toggle("down", on);
  }
  private enter(at: Spot, velocity: Spot = { x: 0, y: 0 }) {
    const index = this.crew.length;
    const node = document.createElement("span");
    node.className = "live-cursor";
    node.style.setProperty("--hand", colors[index % colors.length]);
    const body = document.createElement("span");
    body.className = "proposal-cursor";
    body.innerHTML = arrow;
    const label = document.createElement("b");
    label.textContent = index ? `${this.name} ${index + 1}` : this.name;
    body.append(label);
    node.append(body);
    const hand: Hand = {
      node,
      spot: at,
      velocity,
      goal: at,
      phase: index,
      since: 0,
      run: null,
      end: null,
    };
    this.put(hand, at);
    this.host!.append(node);
    this.crew.push(hand);
    this.wake();
    return hand;
  }
  /** Otto comes here and waits. */
  point(to: Spot) {
    if (!this.host || this.busy) return;
    const hand = this.crew[0] ?? this.enter(to);
    hand.goal = to;
    if (calm()) this.put(hand, to);
  }
  /** Nothing to draw yet: he stays around, near where it will be. */
  rest(near: Spot) {
    if (!this.crew.length) this.point({ x: near.x + 60, y: near.y - 60 });
  }
  /** The others go back into Otto, and he leaves. */
  async leave() {
    const [leader, ...others] = this.crew;
    if (!leader) return;
    await Promise.all(
      others.map(async (hand) => {
        await this.go(hand, [{ points: [leader.spot], speed: 1.6 }], {
          rest: true,
          pace: 0.7,
        });
        hand.node.classList.add("leaving");
      }),
    );
    leader.node.classList.add("leaving");
    if (!this.still) await new Promise((resolve) => setTimeout(resolve, 200));
    const gone = new Set([leader, ...others]);
    gone.forEach(({ node }) => node.remove());
    this.crew = this.crew.filter((hand) => !gone.has(hand));
  }
  /** Takes away the ink that was only for looking. */
  clear() {
    this.host
      ?.querySelectorAll(".live-ink, .live-ready")
      .forEach((ink) => ink.remove());
  }

  /** Does everything, with one hand or with a swarm. */
  async perform(
    tasks: readonly Task[],
    {
      fast = false,
      files,
      keep = false,
      enter,
    }: {
      fast?: boolean;
      files: readonly BinaryFileData[];
      keep?: boolean;
      /** Makes several drawn pieces real at once; it is lighter. */
      enter?: (tasks: readonly Task[]) => void;
    },
  ) {
    if (!tasks.length) return;
    if (this.still) {
      for (const task of tasks) task.commit();
      if (this.host && !this.rushing) {
        const { x, y, width, height } = boxOf(tasks.at(-1)!.elements);
        const spot = { x: x + width, y: y + height };
        this.put(this.crew[0] ?? this.enter(spot), spot);
      }
      return;
    }
    this.busy = true;
    // The ink of what comes next is ready before the hand needs it.
    const inks = new Map<number, Promise<Ink | null>>();
    const placed: [number, SVGSVGElement][] = [];
    let press: Promise<unknown> = Promise.resolve();
    const inkOf = (index: number) => {
      const known = inks.get(index);
      if (known) return known;
      // One at a time, leaving room for the movement in between.
      const made = press
        .then(() => this.ink(tasks[index].elements, files, index, placed))
        .catch(() => null);
      press = made.then(() => frames(1));
      inks.set(index, made);
      return made;
    };
    // Pieces become real a few at a time: each time, the whole board repaints.
    let drawn: { task: Task; svg?: SVGSVGElement }[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const store = () => {
      clearTimeout(timer);
      timer = undefined;
      const ready = drawn;
      drawn = [];
      if (!ready.length) return;
      if (enter) enter(ready.map(({ task }) => task));
      else ready.forEach(({ task }) => task.commit());
      if (keep) return;
      // The editor paints a moment later; a new picture takes a bit more.
      const picture = ready.some(({ task }) =>
        task.elements.some(({ type }) => type === "image"),
      );
      void frames(picture ? 16 : 3).then(() =>
        ready.forEach(({ svg }) => svg?.remove()),
      );
    };
    const landing: Promise<void>[] = [];
    let working = true;
    try {
      const start = boxOf(tasks[0].elements);
      const leader = this.crew[0] ?? this.enter({ x: start.x, y: start.y });
      const hands = handsFor(tasks.length, fast);
      const spread = 1.3 / this.zoom;
      while (this.crew.length < hands) {
        const angle = -0.6 + (this.crew.length * Math.PI * 2) / hands;
        this.enter(leader.spot, {
          x: Math.cos(angle) * spread,
          y: Math.sin(angle) * spread,
        });
      }
      const crew = this.crew.slice(0, hands);
      const pace = paceOf(tasks, hands);
      const waiting = new Set(tasks.keys());
      const finished = new Set<number>();
      const choose = (hand: Hand, index: number, first: boolean) =>
        pickTask(tasks, waiting, finished, {
          ...hand.spot,
          index,
          hands,
          first,
        });
      let wake: (() => void)[] = [];
      void (async () => {
        for (const [index, task] of tasks.entries()) {
          if (!working) return;
          if (task.way === "draw") await inkOf(index);
        }
      })();
      await Promise.all(
        crew.map(async (hand, index) => {
          let first = true;
          while (waiting.size) {
            const next = choose(hand, index, first);
            if (next === undefined) {
              this.approach(hand, tasks, waiting, index);
              await new Promise<void>((resolve) => wake.push(resolve));
              continue;
            }
            first = false;
            waiting.delete(next);
            const task = tasks[next];
            try {
              if (task.way !== "draw") {
                store();
                await this.change(hand, task, timeFor(task) * pace, pace);
              } else {
                if (!inks.has(next)) this.near(hand, task);
                const ink = await inkOf(next);
                const landed = ink
                  ? await this.trace(hand, ink, timeFor(task) * pace, pace)
                  : { done: Promise.resolve() };
                landing.push(
                  landed.done.then(() => {
                    drawn.push({ task, svg: ink?.svg });
                    timer ??= setTimeout(store, 380);
                  }),
                );
              }
            } finally {
              finished.add(next);
              wake.forEach((go) => go());
              wake = [];
            }
          }
        }),
      );
      await Promise.all(landing);
    } finally {
      working = false;
      store();
      this.busy = false;
    }
  }

  /** While it waits, a hand is already going to what it may do next. */
  private approach(
    hand: Hand,
    tasks: readonly Task[],
    waiting: ReadonlySet<number>,
    index: number,
  ) {
    const close = [...waiting]
      .map((item) => boxOf(tasks[item].elements))
      .toSorted(
        (a, b) =>
          Math.hypot(a.x - hand.spot.x, a.y - hand.spot.y) -
          Math.hypot(b.x - hand.spot.x, b.y - hand.spot.y),
      );
    const box = close[index % Math.max(1, close.length)];
    if (!box) return;
    const room = 26 / this.zoom;
    hand.goal = {
      x: box.x + (index % 2 ? box.width + room : -room),
      y: box.y + box.height * (0.25 + (index % 3) * 0.25),
    };
  }
  private near(hand: Hand, task: Task) {
    const { x, y } = boxOf(task.elements);
    hand.goal = { x, y };
  }

  /** Draws it all in one movement. The pictures may still be landing after. */
  private async trace(hand: Hand, ink: Ink, time: number, pace: number) {
    ink.svg.classList.replace("live-ready", "live-ink");
    const weight = ink.beats.reduce((sum, beat) => sum + beat.weight, 0) || 1;
    const legs: Leg[] = [];
    /** What happens by itself, and the stretch after which it starts. */
    const loose: { after: number; beat: Beat }[] = [];
    for (const [index, beat] of ink.beats.entries()) {
      if (!beat.points) {
        // The stretch that takes the hand there goes before all the others.
        loose.push({ after: legs.length, beat });
        continue;
      }
      const length = beat.points.reduce(
        (sum, point, at) =>
          at
            ? sum +
              Math.hypot(
                point.x - beat.points![at - 1].x,
                point.y - beat.points![at - 1].y,
              )
            : 0,
        0,
      );
      const before = legs.at(-1)?.points;
      if (before)
        legs.push(
          this.through(
            before.at(-1)!,
            beat.points[0],
            endOf(before),
            startOf(beat.points),
            pace,
          ),
        );
      // Corners and starts take their time; the stretch itself pays for it.
      const mine = Math.max(30, (time * beat.weight) / weight) * 0.62;
      legs.push({
        points: beat.points,
        // Nobody writes faster than the eye follows.
        speed: Math.min(length / mine, 2.4 / this.zoom),
        beat: index,
        even: beat.even,
      });
    }
    let shown = 0;
    const going: Promise<void>[] = [];
    const reach = (beat: number) => {
      for (; shown < beat; shown++)
        if (ink.beats[shown].points) ink.beats[shown].show(1);
    };
    await this.go(hand, legs, {
      pace,
      show: (state, done) => {
        const leg = state.passed;
        while (loose.length && (done || loose[0].after < leg)) {
          const { beat } = loose.shift()!;
          going.push(this.play(beat.alone! * Math.max(0.6, pace), beat.show));
        }
        if (done) return reach(ink.beats.length);
        if (state.beat === undefined) {
          const next = legs[leg - 1]?.beat ?? legs[leg]?.beat;
          if (next !== undefined) reach(next);
        } else {
          reach(state.beat);
          ink.beats[state.beat].show(Math.max(0.001, state.part));
        }
        this.down(hand, state.beat !== undefined);
      },
    });
    this.down(hand, false);
    return { done: Promise.all(going).then(() => undefined) };
  }

  /** The drawing as the editor makes it, waiting to be traced. */
  private async ink(
    elements: readonly ExcalidrawElement[],
    files: readonly BinaryFileData[],
    order: number,
    placed: [number, SVGSVGElement][],
  ): Promise<Ink> {
    const svg = await exportScene({
      type: "svg",
      data: {
        elements: elements as unknown as Exported,
        files: Object.fromEntries(files.map((file) => [file.id, file])),
      },
      config: {
        canvasBackgroundColor: false,
        theme: this.theme,
        padding,
        skipInliningFonts: true,
      },
    });
    const [left, top] = getCommonBounds(elements);
    const [x, y] = [left - padding, top - padding];
    svg.classList.add("live-ready");
    svg.style.transform = `translate(${x}px, ${y}px)`;
    // In the order of the drawing, and always behind the hands.
    const above =
      placed.find(([other, node]) => other > order && node.isConnected)?.[1] ??
      this.host!.querySelector(":scope > .live-cursor");
    this.host!.insertBefore(svg, above);
    placed.push([order, svg]);
    placed.sort(([a], [b]) => a - b);
    return {
      svg,
      beats:
        elements.length > manyPieces
          ? layersOf(svg, boxOf(elements))
          : beatsOf(svg, { x, y }),
    };
  }

  /** Drags what moves and rubs out what leaves. */
  private async change(hand: Hand, task: Task, time: number, pace: number) {
    const old = task.from ?? task.elements;
    const box = boxOf(old);
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (task.way === "erase") {
      const points = Array.from({ length: 49 }, (_, index) => ({
        x: box.x + (box.width * index) / 48,
        y: middle.y + Math.sin((index / 48) * Math.PI * 4) * box.height * 0.3,
      }));
      const speed = Math.max(0.4, (box.width + box.height) / time);
      await this.go(hand, [{ points, speed, beat: 0 }], {
        pace,
        show: ({ beat, part }) => {
          this.down(hand, beat === 0);
          if (beat === undefined) return;
          for (const { id, opacity } of old)
            this.over.set(id, { opacity: opacity * (1 - part) });
          this.override();
        },
      });
    } else {
      const next = new Map(task.elements.map((item) => [item.id, item]));
      const slides = old.flatMap((item) => {
        const to = next.get(item.id);
        return to && to.width === item.width && to.height === item.height
          ? [{ id: item.id, x: to.x - item.x, y: to.y - item.y }]
          : [];
      });
      const lead = slides.find(({ x, y }) => x || y);
      const points = Array.from({ length: lead ? 25 : 1 }, (_, index) => ({
        x: middle.x + ((lead?.x ?? 0) * index) / 24,
        y: middle.y + ((lead?.y ?? 0) * index) / 24,
      }));
      const speed = Math.max(
        0.3,
        lead ? (Math.hypot(lead.x, lead.y) / time) * 1.4 : 1,
      );
      await this.go(hand, [{ points, speed, beat: 0 }], {
        pace,
        rest: true,
        show: ({ beat, part }) => {
          this.down(hand, !!lead && beat === 0);
          if (!lead || beat === undefined) return;
          for (const { id, x, y } of slides)
            this.over.set(id, { offset: { x: x * part, y: y * part } });
          this.override();
        },
      });
    }
    this.down(hand, false);
    for (const { id } of old) this.over.delete(id);
    task.commit();
    this.override();
  }
  private override() {
    this.api?.setElementRenderOverrides(
      this.over.size ? new Map(this.over) : null,
    );
  }
}
