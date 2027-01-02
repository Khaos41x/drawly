import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { boxOf } from "./pieces";

/** One thing a hand does without stopping: a box with its words, an arrow. */
export interface Task {
  elements: readonly ExcalidrawElement[];
  /** Tasks that have to be on the board before this one. */
  after: number[];
  way: "draw" | "move" | "erase";
  /** How the pieces were, when they already are on the board. */
  from?: readonly ExcalidrawElement[];
  /** Makes it real on the board. */
  commit: () => void;
}
type Spot = { x: number; y: number };

export const maxHands = 6;
/** Two pieces do not need a crowd. */
export const handsFor = (tasks: number, fast: boolean) =>
  fast ? Math.max(1, Math.min(maxHands, tasks)) : 1;

const isLink = (elements: readonly ExcalidrawElement[]) =>
  elements.some(({ type }) => type === "arrow");
const overlap = (a: ReturnType<typeof boxOf>, b: ReturnType<typeof boxOf>) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

/** An arrow waits for its two ends, and what is on top waits for what is under. */
export function waitsOf(groups: readonly (readonly ExcalidrawElement[])[]) {
  const owner = new Map(
    groups.flatMap((group, index) =>
      group.map((element) => [element.id, index] as const),
    ),
  );
  const boxes = groups.map(boxOf);
  const links = groups.map(isLink);
  return groups.map((group, index) => {
    const after = new Set<number>();
    for (const element of group)
      if (element.type === "arrow")
        for (const end of [element.startBinding, element.endBinding]) {
          const other = end && owner.get(end.elementId);
          if (typeof other === "number" && other !== index && !links[other])
            after.add(other);
        }
    if (!links[index])
      for (let other = 0; other < index; other++)
        if (!links[other] && overlap(boxes[other], boxes[index]))
          after.add(other);
    return [...after];
  });
}

/** From here on a drawing is painted in layers, and not line by line. */
export const manyPieces = 60;

/** How long a careful hand takes, in milliseconds. */
export function timeFor({ elements, way }: Pick<Task, "elements" | "way">) {
  if (way !== "draw") return 420;
  if (elements.length > manyPieces)
    return Math.min(6500, 1800 + elements.length * 5);
  const each = elements.map((element) => {
    if (element.type === "text")
      return Math.min(900, 120 + element.text.length * 24);
    if (element.type === "image") return 260;
    const around =
      element.type === "arrow" ||
      element.type === "line" ||
      element.type === "freedraw"
        ? Math.hypot(element.width, element.height)
        : 2 * (element.width + element.height);
    return Math.min(620, 160 + around * 0.7);
  });
  return Math.min(
    1500,
    each.reduce((total, time) => total + time, 0),
  );
}

/** Speeds everybody up when the drawing is big, so that nobody waits long. */
export function paceOf(tasks: readonly Task[], hands: number) {
  const total = tasks.reduce((sum, task) => sum + timeFor(task) + 260, 0);
  const most = hands > 1 ? 4600 : 9500;
  return Math.max(0.16, Math.min(1, most / (total / hands)));
}

/**
 * What a free hand does next. Alone, it follows the drawing and links two
 * boxes as soon as both exist; in a swarm, each one takes what is closest.
 */
export function pickTask(
  tasks: readonly Task[],
  waiting: ReadonlySet<number>,
  finished: ReadonlySet<number>,
  hand: Spot & { index: number; hands: number; first: boolean },
): number | undefined {
  const ready = [...waiting].filter((index) =>
    tasks[index].after.every((other) => finished.has(other)),
  );
  // Nobody is left to wait for: a circle between tasks must not stop the work.
  if (!ready.length)
    return finished.size + waiting.size === tasks.length
      ? [...waiting][0]
      : undefined;
  if (hand.hands === 1)
    return ready.find((index) => isLink(tasks[index].elements)) ?? ready[0];
  // At the start they spread, instead of fighting for the same corner.
  if (hand.first)
    return ready[Math.floor((hand.index * ready.length) / hand.hands)];
  const far = (index: number) => {
    const { x, y, width, height } = boxOf(tasks[index].elements);
    return Math.hypot(x + width / 2 - hand.x, y + height / 2 - hand.y);
  };
  return ready.reduce((best, index) => (far(index) < far(best) ? index : best));
}
