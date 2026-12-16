import { useSyncExternalStore } from "react";
import { playChime } from "./chime";
import { advance, elapsedOf, initialTimer, studying, targetOf } from "./timer";
import type { Notice, Timer } from "./timer";

// One clock for the whole app: it survives leaving the board and reloading.
const STORAGE_KEY = "drawly-timer";
type Toast = Pick<Notice, "title" | "body"> & {
  /** A focus of the Space that can be joined from the notice. */
  join?: () => void;
};
interface View {
  timer: Timer;
  now: number;
  notice: Toast | null;
}

function read(fallback: Timer): Timer {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? { ...initialTimer, ...JSON.parse(saved) } : fallback;
  } catch {
    return fallback;
  }
}
let view: View = { timer: read(initialTimer), now: Date.now(), notice: null };
const listeners = new Set<() => void>();
let ticking: ReturnType<typeof setInterval> | undefined;
let worker: Worker | undefined;
// With several tabs open, the one last used rings. The others wait a moment
// and, if it was closed, ring in its place.
let lastUsed = false;
const STANDBY = 400;

function publish(next: Partial<View>) {
  view = { ...view, now: Date.now(), ...next };
  listeners.forEach((listener) => listener());
}

/** Keeps the visible tick and the alarm in step with the current timer. */
function schedule() {
  const { timer } = view;
  clearInterval(ticking);
  if (timer.startedAt !== null) ticking = setInterval(publish, 250, {});
  const target = targetOf(timer);
  const due =
    timer.startedAt === null || target === null || timer.alerted
      ? null
      : Math.max(0, target - elapsedOf(timer, Date.now()));
  if (due === null && !worker) return;
  if (!worker) {
    worker = new Worker(new URL("./alarm.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = check;
  }
  worker.postMessage(due === null || lastUsed ? due : due + STANDBY);
}

/** `used` is false when the change came from a friend, not from this tab. */
export function setTimer(change: (timer: Timer) => Timer, used = true) {
  const timer = change(view.timer);
  lastUsed ||= used;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
  } catch {
    // Private windows may refuse storage; the timer still works in memory.
  }
  publish({ timer });
  schedule();
}
export const currentTimer = () => view.timer;
export const showNotice = (notice: Toast) => publish({ notice });
export const dismissNotice = () => publish({ notice: null });

function check() {
  const { timer, notice } = advance(read(view.timer), Date.now());
  if (notice) {
    setTimer(() => timer);
    publish({ notice });
    if (timer.sound) playChime(notice.sound);
    if (document.hidden) notifySystem(notice);
  } else {
    publish({ timer });
    schedule();
  }
}

function notifySystem({ title, body }: Toast) {
  if (!("Notification" in window) || Notification.permission !== "granted")
    return;
  try {
    const notification = new Notification(title, {
      body,
      icon: "/brand/drawly-icon-192.png",
      tag: STORAGE_KEY,
      silent: true,
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  } catch {
    // Android only allows these from a service worker; the sound remains.
  }
}

window.addEventListener("storage", (event) => {
  // Another tab changed the clock, possibly because it already rang there.
  if (event.key !== STORAGE_KEY) return;
  lastUsed = false;
  publish({ timer: read(view.timer) });
  schedule();
});
check();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useTimer = () => useSyncExternalStore(subscribe, () => view);
/** Changes only when counting starts or stops, not on every tick. */
export const useStudying = () =>
  useSyncExternalStore(subscribe, () => studying(view.timer));
