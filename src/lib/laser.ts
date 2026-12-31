import { LaserPointer } from "@excalidraw/laser-pointer";

/** The board's own laser: same color, same tail, gone in a second. */
export const LASER = "red";
const LASTS = 1000;
const TAIL = 50;
const easeOut = (k: number) => 1 - (1 - k) ** 4;

const newTrail = () =>
  new LaserPointer({
    simplify: 0,
    streamline: 0.4,
    // The third value of each point is when it was drawn.
    sizeMapping: ({ pressure, totalLength, currentIndex }) => {
      const age = Math.max(0, 1 - (performance.now() - pressure) / LASTS);
      const tail = (TAIL - Math.min(TAIL, totalLength - currentIndex)) / TAIL;
      return Math.min(easeOut(tail), easeOut(age));
    },
  });

/** A smooth closed shape through the middle of each pair of points. */
export function outline(points: readonly (readonly number[])[]): string {
  if (points.length < 4) return "";
  const at = (x: number, y: number) => `${x.toFixed(2)},${y.toFixed(2)}`;
  const between = (a: readonly number[], b: readonly number[]) =>
    at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  const [first, second, third] = points;
  let path = `M${at(first[0], first[1])} Q${at(second[0], second[1])} ${between(second, third)} T`;
  for (let i = 2; i < points.length - 1; i++)
    path += `${between(points[i], points[i + 1])} `;
  return `${path}Z`;
}

/** Everyone's trails on one page; it only works while there is one to fade. */
export class LaserTrails {
  private hands = new Map<
    string,
    { path: SVGPathElement; trails: LaserPointer[]; now: LaserPointer | null }
  >();
  private frame = 0;
  constructor(private readonly svg: SVGSVGElement) {}

  start(hand: string, color: string) {
    this.end(hand);
    let mine = this.hands.get(hand);
    if (!mine) {
      const path = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "path",
      );
      path.dataset.hand = hand;
      this.svg.append(path);
      mine = { path, trails: [], now: null };
      this.hands.set(hand, mine);
    }
    mine.path.setAttribute("fill", color);
    mine.now = newTrail();
    mine.trails.push(mine.now);
  }
  add(hand: string, x: number, y: number) {
    this.hands.get(hand)?.now?.addPoint([x, y, performance.now()]);
    this.frame ||= requestAnimationFrame(this.draw);
  }
  end(hand: string) {
    const mine = this.hands.get(hand);
    if (!mine?.now) return;
    mine.now.close();
    mine.now.options.keepHead = false;
    mine.now = null;
  }
  stop() {
    cancelAnimationFrame(this.frame);
    for (const { path } of this.hands.values()) path.remove();
    this.hands.clear();
  }
  private draw = () => {
    this.frame = 0;
    for (const [hand, mine] of this.hands) {
      const shapes: string[] = [];
      mine.trails = mine.trails.filter((trail) => {
        const points = trail.getStrokeOutline(trail.options.size);
        shapes.push(outline(points));
        return trail === mine.now || points.length > 0;
      });
      mine.path.setAttribute("d", shapes.join(" ").trim());
      if (mine.trails.length) continue;
      mine.path.remove();
      this.hands.delete(hand);
    }
    if (this.hands.size) this.frame = requestAnimationFrame(this.draw);
  };
}
