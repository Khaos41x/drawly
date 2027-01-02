/**
 * The way of a hand, planned as a single movement: it slows down before a
 * corner and speeds up after it, and never stops between two strokes.
 */
export type Spot = { x: number; y: number };
/** One stretch of the way: in the air, or showing something. */
export interface Leg {
  points: Spot[];
  /** The comfortable speed here, in pixels per millisecond. */
  speed: number;
  /** What appears along it; the air shows nothing. */
  beat?: number;
  /** A ripple, as in writing: it turns without slowing down. */
  even?: boolean;
}
export interface Route {
  /** Milliseconds. */
  time: number;
  at: (now: number) => {
    spot: Spot;
    /** Pixels per millisecond. */
    velocity: Spot;
    beat?: number;
    /** From 0 to 1 inside this beat. */
    part: number;
    /** Every beat before this one is complete. */
    passed: number;
  };
}

const gap = (a: Spot, b: Spot) => Math.hypot(b.x - a.x, b.y - a.y);
const unit = (a: Spot, b: Spot): Spot => {
  const size = gap(a, b) || 1;
  return { x: (b.x - a.x) / size, y: (b.y - a.y) / size };
};

/**
 * The points of a path, one every few pixels, and its length. The browser
 * could tell, but it lays the whole page out again for each stroke.
 */
export function walkPath(d: string, every = 5) {
  const rough: Spot[] = [];
  let here: Spot = { x: 0, y: 0 };
  let start = here;
  const curve = (...knots: Spot[]) => {
    const all = [here, ...knots];
    let size = 0;
    for (let at = 1; at < all.length; at++) size += gap(all[at - 1], all[at]);
    const count = Math.max(1, Math.min(64, Math.ceil(size / 3)));
    for (let index = 1; index <= count; index++) {
      let level = all;
      const t = index / count;
      while (level.length > 1)
        level = level.slice(1).map((point, at) => ({
          x: level[at].x + (point.x - level[at].x) * t,
          y: level[at].y + (point.y - level[at].y) * t,
        }));
      rough.push(level[0]);
    }
    here = all.at(-1)!;
  };
  for (const [, command, rest] of d.matchAll(/([MLHVCQZ])([^MLHVCQZ]*)/gi)) {
    // Letters in lower case count from where the pen is.
    const base = command === command.toLowerCase() ? () => here : () => null;
    const values = (
      rest.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []
    ).map(Number);
    const kind = command.toUpperCase();
    if (kind === "Z") {
      curve(start);
      continue;
    }
    if (kind === "H" || kind === "V") {
      for (const value of values) {
        const from = base();
        curve(
          kind === "H"
            ? { x: value + (from?.x ?? 0), y: here.y }
            : { x: here.x, y: value + (from?.y ?? 0) },
        );
      }
      continue;
    }
    const size = { M: 1, L: 1, Q: 2, C: 3 }[kind]! * 2;
    for (let at = 0; at + size <= values.length; at += size) {
      const from = base();
      const knots = Array.from({ length: size / 2 }, (_, index) => ({
        x: values[at + index * 2] + (from?.x ?? 0),
        y: values[at + index * 2 + 1] + (from?.y ?? 0),
      }));
      if (kind === "M" && !at) {
        here = start = knots[0];
        rough.push(here);
      } else curve(...knots);
    }
  }
  if (!rough.length) return { points: [here, here], length: 0 };
  const along = [0];
  for (let at = 1; at < rough.length; at++)
    along.push(along[at - 1] + gap(rough[at - 1], rough[at]));
  const length = along.at(-1)!;
  const count = Math.max(3, Math.min(160, Math.ceil(length / every)));
  let at = 1;
  const points = Array.from({ length: count + 1 }, (_, index) => {
    const reach = (length * index) / count;
    while (at < rough.length - 1 && along[at] < reach) at++;
    const span = along[at] - along[at - 1];
    const t = span ? Math.min(1, (reach - along[at - 1]) / span) : 1;
    const a = rough[at - 1] ?? rough[0];
    const b = rough[at] ?? rough[0];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  });
  return { points, length };
}

/** Where a stretch comes in and where it goes out. */
export const startOf = (points: readonly Spot[]) =>
  unit(points[0], points[Math.min(2, points.length - 1)]);
export const endOf = (points: readonly Spot[]) =>
  unit(points[Math.max(0, points.length - 3)], points.at(-1)!);

/**
 * Through the air from one stroke to the next. It leaves in the direction the
 * hand was going and arrives in the direction the next stroke goes.
 */
export function air(
  from: Spot,
  to: Spot,
  leaving: Spot | null,
  arriving: Spot | null,
  reach = 160,
): Spot[] {
  const far = gap(from, to);
  if (far < 1) return [from, to];
  const hold = Math.min(far * 0.38, reach);
  const ahead = unit(from, to);
  // With nowhere to lean on, the arm still makes an arc.
  const bend = ahead.x > 0 ? -0.34 : 0.34;
  const out = leaving ?? {
    x: ahead.x - ahead.y * bend,
    y: ahead.y + ahead.x * bend,
  };
  const into = arriving ?? ahead;
  const a = { x: from.x + out.x * hold, y: from.y + out.y * hold };
  const b = { x: to.x - into.x * hold, y: to.y - into.y * hold };
  const count = Math.max(4, Math.min(48, Math.ceil(far / 7)));
  return Array.from({ length: count + 1 }, (_, index) => {
    const t = index / count;
    const s = 1 - t;
    const [p, q, r, w] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
    return {
      x: p * from.x + q * a.x + r * b.x + w * to.x,
      y: p * from.y + q * a.y + r * b.y + w * to.y,
    };
  });
}

/** Times every point so that the speed changes, but never jumps. */
export function plan(
  legs: readonly Leg[],
  entry = 0,
  rest = false,
  /** From nothing to full speed in this many milliseconds. */
  rise = 110,
): Route {
  const points: Spot[] = [];
  const owner: number[] = [];
  const share: number[] = [];
  for (const [index, leg] of legs.entries()) {
    let length = 0;
    const along = leg.points.map((point, at) =>
      at ? (length += gap(leg.points[at - 1], point)) : 0,
    );
    leg.points.forEach((point, at) => {
      points.push(point);
      owner.push(index);
      share.push(length ? along[at] / length : 1);
    });
  }
  const count = points.length;
  const steps = points.map((point, at) =>
    at ? gap(points[at - 1], point) : 0,
  );
  // How much the way turns around each point, whatever the spacing.
  const turns = points.map((point, at) => {
    if (legs[owner[at]].even) return 0;
    let [before, after] = [at, at];
    for (let way = 0; before > 0 && way < 7; before--) way += steps[before];
    for (let way = 0; after < count - 1 && way < 7; after++)
      way += steps[after + 1];
    if (gap(points[before], point) < 0.5 || gap(point, points[after]) < 0.5)
      return 0;
    const [a, b] = [unit(points[before], point), unit(point, points[after])];
    return Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y)));
  });
  const wanted = points.map(
    (_, at) => legs[owner[at]].speed / (1 + 0.85 * turns[at] ** 1.3),
  );
  const speeds = [...wanted];
  const push = (at: number) => legs[owner[at]].speed / rise;
  if (count) {
    speeds[0] = Math.max(0.02, entry);
    if (rest) speeds[count - 1] = 0.02;
  }
  for (let at = count - 2; at > 0; at--)
    speeds[at] = Math.min(
      speeds[at],
      Math.sqrt(speeds[at + 1] ** 2 + 2 * push(at) * steps[at + 1]),
    );
  for (let at = 1; at < count; at++) {
    const room = 2 * push(at) * steps[at];
    speeds[at] = Math.min(
      // Arriving faster than it should, it brakes as fast as it can.
      Math.max(
        speeds[at],
        Math.sqrt(Math.max(0, speeds[at - 1] ** 2 - 3 * room)),
      ),
      Math.sqrt(speeds[at - 1] ** 2 + room),
    );
  }
  const clock: number[] = [0];
  for (let at = 1; at < count; at++)
    clock.push(
      clock[at - 1] +
        (2 * steps[at]) / Math.max(0.04, speeds[at] + speeds[at - 1]),
    );
  let here = 1;
  return {
    time: clock.at(-1) ?? 0,
    at: (now) => {
      if (here > 1 && clock[here - 1] > now) here = 1;
      while (here < count - 1 && clock[here] < now) here++;
      const last = Math.min(here, count - 1);
      const first = Math.max(0, last - 1);
      const span = clock[last] - clock[first];
      const t = span
        ? Math.max(0, Math.min(1, (now - clock[first]) / span))
        : 1;
      const [a, b] = [points[first], points[last]];
      const way = unit(a, b);
      const speed = speeds[first] + (speeds[last] - speeds[first]) * t;
      const leg = owner[last];
      const from = owner[first] === leg ? share[first] : 0;
      return {
        spot: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
        velocity: { x: way.x * speed, y: way.y * speed },
        beat: legs[leg].beat,
        part: from + (share[last] - from) * t,
        passed: leg,
      };
    },
  };
}

/**
 * A hand with nothing to do does not freeze: it goes on with the speed it had,
 * gets close to its next work and breathes there.
 */
export function float(
  hand: { spot: Spot; velocity: Spot },
  goal: Spot,
  now: number,
  elapsed: number,
  /** Each hand breathes in its own time. */
  phase: number,
  /** One pixel of the screen. */
  pixel = 1,
) {
  const sway = 7 * pixel;
  const aim = {
    x: goal.x + Math.sin(now / 620 + phase * 2.1) * sway,
    y: goal.y + Math.sin(now / 790 + phase * 1.3) * sway * 0.8,
  };
  // Something far away calls it, but does not make it shoot.
  const far = gap(hand.spot, aim);
  const most = 420 * pixel;
  if (far > most) {
    aim.x = hand.spot.x + ((aim.x - hand.spot.x) * most) / far;
    aim.y = hand.spot.y + ((aim.y - hand.spot.y) * most) / far;
  }
  const pull = 0.0085;
  const step = Math.min(40, elapsed);
  const settle = Math.exp(-pull * step);
  const next = { spot: { ...hand.spot }, velocity: { ...hand.velocity } };
  for (const axis of ["x", "y"] as const) {
    // A spring without bounce, exact for any length of frame.
    const away = hand.spot[axis] - aim[axis];
    const drive = hand.velocity[axis] + pull * away;
    next.spot[axis] = aim[axis] + (away + drive * step) * settle;
    next.velocity[axis] = (hand.velocity[axis] - pull * drive * step) * settle;
  }
  return next;
}
