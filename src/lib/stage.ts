import { exportScene, getCommonBounds } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  BinaryFileData,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import { AI_NAME } from "./ai";
import { boxOf } from "./pieces";
import { handsFor, paceOf, pickTask, timeFor, type Task } from "./swarm";

type Exported = Parameters<typeof exportScene>[0]["data"]["elements"];
type Spot = { x: number; y: number };
interface Hand extends Spot {
  node: HTMLElement;
  /** Whoever moves it last wins. */
  turn: number;
}
/** One movement of the pen: how much it weighs, and what it shows. */
interface Beat {
  weight: number;
  /** Where the hand has to be before it starts. */
  from: Spot | null;
  end: Spot | null;
  show: (part: number) => Spot | null;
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
const soft = (part: number) => (1 - Math.cos(Math.PI * part)) / 2;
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

/** Every stroke, word and picture of a drawing, in the order a hand does it. */
function beatsOf(svg: SVGSVGElement): Beat[] {
  const page = svg.getScreenCTM()?.inverse();
  const placeOf = (node: SVGGraphicsElement) => {
    const here = node.getScreenCTM();
    const matrix = here && page ? page.multiply(here) : new DOMMatrix();
    return (x: number, y: number) => {
      const point = new DOMPoint(x, y).matrixTransform(matrix);
      return { x: point.x, y: point.y };
    };
  };
  /** Shown from left to right, as if the hand went over it. */
  const wash = (node: SVGGraphicsElement, weight: number): Beat => {
    const place = placeOf(node);
    const { x, y, width, height } = node.getBBox();
    node.style.visibility = "hidden";
    return {
      weight,
      from: place(x, y + height / 2),
      end: place(x + width, y + height / 2),
      show: (part) => {
        node.style.visibility = "";
        node.style.clipPath =
          part < 1 ? `inset(-9px ${(1 - part) * 100}% -9px -9px)` : "";
        const wave = Math.sin(part * Math.PI * 5) * 0.3 + 0.5;
        return place(x + width * part, y + height * wave);
      },
    };
  };
  const beats: Beat[] = [];
  const nodes = [
    ...svg.querySelectorAll<SVGGraphicsElement>("path, text, use, image"),
  ].filter((node) => !node.closest("defs, mask, symbol, clipPath"));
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
      const place = placeOf(node);
      const box = node.getBBox();
      const middle = node.getAttribute("text-anchor") === "middle";
      node.textContent = "";
      beats.push({
        weight: letters.length * 16,
        from: place(
          box.x + (middle ? box.width / 2 : 0),
          box.y + box.height * 0.8,
        ),
        end: place(box.x + box.width, box.y + box.height * 0.8),
        show: (part) => {
          const text = letters.slice(0, Math.ceil(letters.length * part));
          node.textContent = part < 1 ? text.join("") : words;
          const { x, y, width, height } = node.getBBox();
          return width ? place(x + width, y + height * 0.8) : null;
        },
      });
    } else if (!(node instanceof SVGPathElement)) {
      const place = placeOf(node);
      const { x, y, width, height } = node.getBBox();
      node.style.opacity = "0";
      node.style.transformBox = "fill-box";
      node.style.transformOrigin = "center";
      const parent = node.getAttribute("transform");
      beats.push({
        weight: 170,
        from: place(x + width * 0.8, y + height * 0.8),
        end: place(x + width * 0.8, y + height * 0.8),
        show: (part) => {
          node.style.opacity = String(Math.min(1, part * 2));
          // A picture lands: a little bigger than it is, then in its size.
          if (!parent)
            node.style.scale =
              part < 1
                ? String(0.6 + 0.4 * part + Math.sin(part * Math.PI) * 0.14)
                : "";
          return place(x + width * 0.8, y + height * 0.8);
        },
      });
    } else if (node.getAttribute("stroke") === "none") {
      // What the pen fills by itself is a brush; the rest is color inside.
      if (node.parentElement?.getAttribute("stroke") === "none")
        beats.push(wash(node, node.getBBox().width));
      else {
        node.style.opacity = "0";
        beats.push({
          weight: 40,
          from: null,
          end: null,
          show: (part) => {
            node.style.opacity = part < 1 ? String(part) : "";
            return null;
          },
        });
      }
    } else {
      const strokes = (node.getAttribute("d") ?? "").match(/M[^M]*/g) ?? [];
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
        const length = line.getTotalLength();
        return {
          line,
          length,
          from: line.getPointAtLength(0),
          to: line.getPointAtLength(length),
        };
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
      for (const pass of passes)
        beats.push({
          weight: Math.max(12, pass[0].length),
          from: place(pass[0].from.x, pass[0].from.y),
          end: place(pass[0].to.x, pass[0].to.y),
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
            const { x, y } = pass[0].line.getPointAtLength(
              pass[0].length * part,
            );
            return place(x, y);
          },
        });
    }
  }
  return beats;
}

/**
 * Where Otto's hands work: over the board, in its coordinates. The ink that
 * appears here is the real drawing, so nothing moves when it becomes real.
 */
export class Stage {
  private api: ExcalidrawImperativeAPI | null = null;
  private theme: "light" | "dark" = "light";
  busy = false;
  private host: HTMLElement | null = null;
  private crew: Hand[] = [];
  private running = new Set<() => void>();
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
      host.replaceChildren();
      this.host = null;
    };
  }
  /** Nobody is watching the movement, or asked not to have any. */
  private get still() {
    return !this.host || this.rushing || document.hidden || calm();
  }
  private settle() {
    for (const end of [...this.running]) end();
  }
  /** Finishes what is on the way at once. */
  async rush(work: Promise<unknown>) {
    this.rushing = true;
    this.settle();
    await work.catch(() => undefined);
    this.rushing = false;
  }
  private tween(time: number, show: (part: number) => void) {
    return new Promise<void>((resolve) => {
      if (this.still || time <= 0) {
        show(1);
        return resolve();
      }
      const start = performance.now();
      let frame = 0;
      const end = () => {
        cancelAnimationFrame(frame);
        clearTimeout(late);
        this.running.delete(end);
        show(1);
        resolve();
      };
      const late = setTimeout(end, time + 600);
      const tick = (now: number) => {
        const part = (now - start) / time;
        if (part >= 1) return end();
        show(Math.max(0, part));
        frame = requestAnimationFrame(tick);
      };
      this.running.add(end);
      frame = requestAnimationFrame(tick);
    });
  }

  private put(hand: Hand, { x, y }: Spot) {
    hand.x = x;
    hand.y = y;
    hand.node.style.transform = `translate(${x}px, ${y}px)`;
  }
  private enter(at: Spot) {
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
    const hand: Hand = { ...at, node, turn: 0 };
    this.put(hand, at);
    this.host!.append(node);
    this.crew.push(hand);
    return hand;
  }
  /** An arm never goes in a straight line, nor at the same speed. */
  private async travel(hand: Hand, to: Spot, pace = 1) {
    const turn = ++hand.turn;
    const from = { x: hand.x, y: hand.y };
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const zoom = this.api?.getAppState().zoom.value ?? 1;
    const far = Math.hypot(dx, dy) * zoom;
    if (far < 2) return this.put(hand, to);
    const bend = (dx > 0 ? -1 : 1) * Math.min(0.16, 24 / far + 0.06);
    const time = Math.min(620, 130 + far * 0.62) * Math.max(0.3, pace);
    await this.tween(time, (part) => {
      if (hand.turn !== turn) return;
      const t = soft(part);
      const arc = Math.sin(t * Math.PI) * bend;
      this.put(hand, {
        x: from.x + dx * t - dy * arc,
        y: from.y + dy * t + dx * arc,
      });
    });
  }
  /** Otto comes here and waits. */
  point(to: Spot) {
    if (!this.host || this.busy) return;
    void this.travel(this.crew[0] ?? this.enter(to), to);
  }
  /** Nothing to draw yet: he stays around, near where it will be. */
  rest(near: Spot) {
    if (!this.crew.length) this.point({ x: near.x + 60, y: near.y - 60 });
  }
  /** The others go back into Otto, and he leaves. */
  async leave() {
    const [leader, ...others] = this.crew;
    if (!leader) return;
    this.crew = [];
    await Promise.all(others.map((hand) => this.travel(hand, leader, 0.6)));
    others.forEach(({ node }) => node.remove());
    leader.node.classList.add("leaving");
    await this.tween(180, () => undefined);
    leader.node.remove();
  }
  /** Takes away the ink that was only for looking. */
  clear() {
    this.host?.querySelectorAll(".live-ink").forEach((ink) => ink.remove());
  }

  /** Does everything, with one hand or with a swarm. */
  async perform(
    tasks: readonly Task[],
    {
      fast = false,
      files,
      keep = false,
    }: { fast?: boolean; files: readonly BinaryFileData[]; keep?: boolean },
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
    try {
      const start = boxOf(tasks[0].elements);
      const leader = this.crew[0] ?? this.enter({ x: start.x, y: start.y });
      const hands = handsFor(tasks.length, fast);
      while (this.crew.length < hands) this.enter(leader);
      const crew = this.crew.slice(0, hands);
      const pace = paceOf(tasks, hands);
      const waiting = new Set(tasks.keys());
      const finished = new Set<number>();
      let wake: (() => void)[] = [];
      await Promise.all(
        crew.map(async (hand, index) => {
          let first = true;
          while (waiting.size) {
            const { x, y } = hand;
            const next = pickTask(tasks, waiting, finished, {
              x,
              y,
              index,
              hands,
              first,
            });
            first = false;
            if (next === undefined) {
              await new Promise<void>((resolve) => wake.push(resolve));
              continue;
            }
            waiting.delete(next);
            try {
              await this.act(hand, tasks[next], pace, files, keep);
            } finally {
              finished.add(next);
              wake.forEach((go) => go());
              wake = [];
            }
          }
        }),
      );
    } finally {
      this.busy = false;
    }
  }

  private async act(
    hand: Hand,
    task: Task,
    pace: number,
    files: readonly BinaryFileData[],
    keep: boolean,
  ) {
    const time = timeFor(task) * pace;
    if (task.way !== "draw") {
      await this.change(hand, task, time, pace);
      return;
    }
    const ink = await this.ink(task.elements, files).catch(() => null);
    if (!ink) {
      task.commit();
      return;
    }
    const beats = beatsOf(ink.svg);
    const first = beats.find((beat) => beat.from)?.from;
    if (first)
      await this.travel(hand, { x: ink.x + first.x, y: ink.y + first.y }, pace);
    // Between two strokes the pen goes through the air.
    let total = 0;
    let pen = first ?? null;
    const plan = beats.map((beat) => {
      const air =
        beat.from && pen
          ? Math.hypot(beat.from.x - pen.x, beat.from.y - pen.y) * 0.9
          : 0;
      const start = total + air;
      total = start + beat.weight;
      pen = beat.end ?? pen;
      return { ...beat, air, start };
    });
    let at = 0;
    let lift: Spot | null = null;
    hand.node.classList.add("down");
    hand.turn++;
    await this.tween(time, (part) => {
      const reached = soft(part) * total;
      for (; at < beats.length; at++) {
        const { weight, show, from, air, start } = plan[at];
        if (part < 1 && reached < start && from) {
          lift ??= { x: hand.x, y: hand.y };
          const t = soft(1 - (start - reached) / air);
          this.put(hand, {
            x: lift.x + (ink.x + from.x - lift.x) * t,
            y: lift.y + (ink.y + from.y - lift.y) * t,
          });
          break;
        }
        lift = null;
        const mine = part < 1 ? (reached - start) / weight : 1;
        const spot = show(Math.min(1, Math.max(0.001, mine)));
        if (spot) this.put(hand, { x: ink.x + spot.x, y: ink.y + spot.y });
        if (mine < 1) break;
      }
    });
    hand.node.classList.remove("down");
    task.commit();
    if (keep) return;
    // The editor paints a moment later; a new picture takes a bit more.
    const picture = task.elements.some(({ type }) => type === "image");
    void frames(picture ? 16 : 3).then(() => ink.svg.remove());
  }

  /** The drawing as the editor makes it, waiting to be traced. */
  private async ink(
    elements: readonly ExcalidrawElement[],
    files: readonly BinaryFileData[],
  ) {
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
    svg.classList.add("live-ink");
    svg.style.transform = `translate(${x}px, ${y}px)`;
    // Behind the hands, whoever draws it.
    this.host!.prepend(svg);
    return { svg, x, y };
  }

  /** Drags what moves and rubs out what leaves. */
  private async change(hand: Hand, task: Task, time: number, pace: number) {
    const old = task.from ?? task.elements;
    const box = boxOf(old);
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (task.way === "erase") {
      await this.travel(hand, { x: box.x, y: middle.y }, pace);
      hand.node.classList.add("down");
      hand.turn++;
      await this.tween(time, (part) => {
        const wave = Math.sin(part * Math.PI * 4) * box.height * 0.3;
        this.put(hand, { x: box.x + box.width * part, y: middle.y + wave });
        for (const { id, opacity } of old)
          this.over.set(id, { opacity: opacity * (1 - part) });
        this.override();
      });
    } else {
      await this.travel(hand, middle, pace);
      const next = new Map(task.elements.map((item) => [item.id, item]));
      const slides = old.flatMap((item) => {
        const to = next.get(item.id);
        return to && to.width === item.width && to.height === item.height
          ? [{ id: item.id, x: to.x - item.x, y: to.y - item.y }]
          : [];
      });
      const lead = slides.find(({ x, y }) => x || y);
      if (lead) {
        hand.node.classList.add("down");
        hand.turn++;
        await this.tween(time, (part) => {
          const t = soft(part);
          this.put(hand, {
            x: middle.x + lead.x * t,
            y: middle.y + lead.y * t,
          });
          for (const { id, x, y } of slides)
            this.over.set(id, { offset: { x: x * t, y: y * t } });
          this.override();
        });
      }
    }
    hand.node.classList.remove("down");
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
