export type Mode = "focus" | "timer" | "stopwatch";
export interface Timer {
  mode: Mode;
  /** Started and not finished, even while held by "Pausar". */
  active: boolean;
  /** Wall-clock start of the current run; null while it is not counting. */
  startedAt: number | null;
  /** Milliseconds counted before the current run. */
  elapsed: number;
  duration: number;
  /** Optional moment at which the stopwatch gives a gentle sign. */
  alertAt: number | null;
  alerted: boolean;
  /** Minutes of focus; the pause follows from it. */
  rhythm: 25 | 50;
  phase: "focus" | "pause";
  round: number;
  sound: boolean;
}
export interface Notice {
  title: string;
  body: string;
  sound: "done" | "mark";
}

const MINUTE = 60_000;
export const ROUNDS = 4;
export const initialTimer: Timer = {
  mode: "focus",
  active: false,
  startedAt: null,
  elapsed: 0,
  duration: 25 * MINUTE,
  alertAt: null,
  alerted: false,
  rhythm: 25,
  phase: "focus",
  round: 0,
  sound: true,
};

/** When the current count ends, or null for an open stopwatch. */
export function targetOf(timer: Timer): number | null {
  if (timer.mode === "timer") return timer.duration;
  if (timer.mode === "stopwatch") return timer.alertAt;
  if (timer.phase === "focus") return timer.rhythm * MINUTE;
  const long = timer.round === ROUNDS - 1;
  return (timer.rhythm === 25 ? (long ? 15 : 5) : long ? 30 : 10) * MINUTE;
}
export const elapsedOf = (timer: Timer, now: number) =>
  timer.elapsed +
  (timer.startedAt === null ? 0 : Math.max(0, now - timer.startedAt));

/** What the clock face shows, in whole seconds. */
export function secondsOf(timer: Timer, now: number) {
  const elapsed = elapsedOf(timer, now);
  return timer.mode === "stopwatch"
    ? Math.floor(elapsed / 1000)
    : Math.ceil(Math.max(0, (targetOf(timer) ?? 0) - elapsed) / 1000);
}

export const start = (timer: Timer, now: number): Timer => ({
  ...timer,
  active: true,
  startedAt: now,
});
export const hold = (timer: Timer, now: number): Timer => ({
  ...timer,
  elapsed: elapsedOf(timer, now),
  startedAt: null,
});
export const reset = (timer: Timer): Timer => ({
  ...timer,
  active: false,
  startedAt: null,
  elapsed: 0,
  alerted: false,
  phase: "focus",
  round: 0,
});
export const skipPause = (timer: Timer): Timer => ({
  ...reset(timer),
  round: (timer.round + 1) % ROUNDS,
});

/** Applies everything that ended until `now`, even if the computer slept. */
export function advance(
  timer: Timer,
  now: number,
): { timer: Timer; notice: Notice | null } {
  let notice: Notice | null = null;
  for (;;) {
    const target = targetOf(timer);
    if (
      timer.startedAt === null ||
      target === null ||
      timer.alerted ||
      elapsedOf(timer, now) < target
    )
      return { timer, notice };
    const endedAt = timer.startedAt + target - timer.elapsed;
    if (timer.mode === "stopwatch") {
      timer = { ...timer, alerted: true };
      notice = {
        title: describe(target),
        body: "O cronômetro continua contando.",
        sound: "mark",
      };
    } else if (timer.mode === "timer") {
      timer = reset(timer);
      notice = {
        title: "Tempo encerrado",
        body: `${describe(target)} concluídos.`,
        sound: "done",
      };
    } else if (timer.phase === "focus") {
      // The pause starts by itself; the next focus waits for the person.
      timer = { ...timer, phase: "pause", elapsed: 0, startedAt: endedAt };
      notice = {
        title: "Hora da pausa",
        body: `Respire por ${describe(targetOf(timer)!)}.`,
        sound: "done",
      };
    } else {
      timer = skipPause(timer);
      notice = {
        title: "Pausa concluída",
        body: "Comece o próximo foco quando quiser.",
        sound: "mark",
      };
    }
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
export function clock(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return minutes < 60
    ? `${pad(minutes)}:${pad(seconds % 60)}`
    : `${Math.floor(minutes / 60)}:${pad(minutes % 60)}:${pad(seconds % 60)}`;
}
export function describe(ms: number) {
  const seconds = Math.round(ms / 1000);
  const parts = [
    [Math.floor(seconds / 3600), "h"],
    [Math.floor(seconds / 60) % 60, "min"],
    [seconds % 60, "s"],
  ] as const;
  return parts
    .filter(([n]) => n)
    .map(([n, unit]) => `${n} ${unit}`)
    .join(" ");
}
/** "25" is minutes, "1:30" is m:ss, "1:30:00" is h:mm:ss. Null if unusable. */
export function parseDuration(text: string) {
  const parts = text.trim().split(":");
  if (parts.length > 3 || !parts.every((part) => /^\d{1,4}$/.test(part)))
    return null;
  const numbers = parts.map(Number);
  const seconds =
    numbers.length === 1
      ? numbers[0] * 60
      : numbers.reduce((total, n) => total * 60 + n, 0);
  return seconds > 0 && seconds <= 86400 ? seconds * 1000 : null;
}
