import { useSyncExternalStore } from "react";
import { client } from "./supabase";
import { advance, elapsedOf, follow } from "./timer";
import type { SharedTimer, Timer } from "./timer";
import { currentTimer, setTimer, showNotice } from "./timerStore";

// One clock per Space. Each change is sent once and every computer counts by
// itself; the pause after a focus needs no message.
type Space = { id: string; nome: string };
interface State {
  /** The Space of the open board, when there is someone else in it. */
  space: Space | null;
  /** The last known clock of that Space; see `isRunning`. */
  others: SharedTimer | null;
  /** Asked to join; the answer is on its way. */
  joining: boolean;
  error: string;
}

/** After this long without news, a friend's start no longer starts mine. */
const IDLE = 2 * 60 * 60_000;

let timers: SharedTimer[] = [];
let readAt = 0;
let state: State = { space: null, others: null, joining: false, error: "" };
const listeners = new Set<() => void>();
function publish(patch: Partial<State>) {
  state = { ...state, ...patch };
  state.others = timers.find((item) => item.pasta === state.space?.id) ?? null;
  listeners.forEach((listener) => listener());
}
async function load() {
  const { data, error } = await client().rpc("drawly_timers");
  if (error) throw error;
  timers = data as SharedTimer[];
  readAt = Date.now();
}
/** Whether it is still going, counting the time since it was read. */
export const isRunning = (shared: SharedTimer) =>
  advance(follow(currentTimer(), shared, readAt), Date.now()).timer.active;

/** Reads the clocks again. `userId` is given when someone has just changed one. */
export async function syncGroup(userId?: string) {
  const before = new Map(timers.map((item) => [item.pasta, item.versao]));
  try {
    await load();
  } catch {
    return; // The clock here keeps counting; the next message tries again.
  }
  publish({});
  const now = Date.now();
  const { group } = currentTimer();
  const mine = timers.find((item) => item.pasta === group?.folder);
  if (group && !mine && group.version > 0) leaveGroup();
  if (group && mine && mine.versao > group.version) {
    if (!currentTimer().active && now - group.at > IDLE) leaveGroup();
    else setTimer((timer) => follow(timer, mine, now), false);
  }
  const started = timers.find(
    (item) =>
      item.autor !== userId &&
      item.pasta !== currentTimer().group?.folder &&
      item.correndo &&
      item.fase === "focus" &&
      item.decorrido_ms < 10_000 &&
      item.versao > (before.get(item.pasta) ?? 0),
  );
  if (userId && started)
    showNotice({
      title: `${started.nome} começou a estudar`,
      body: "Entre no mesmo tempo.",
      join: () => void joinGroup(started.pasta),
    });
}

async function send(folder: string) {
  const timer = currentTimer();
  const { data, error } = await client().rpc("drawly_timer_definir", {
    p_id: folder,
    p_modo: timer.mode,
    p_ritmo: timer.rhythm,
    p_fase: timer.phase,
    p_rodada: timer.round,
    p_duracao_ms: timer.duration,
    p_ativo: timer.active,
    p_decorrido_ms: Math.round(elapsedOf(timer, Date.now())),
    p_correndo: timer.startedAt !== null,
  });
  if (error) throw error;
  setTimer(
    (current) =>
      current.group?.folder === folder && current.group.version < Number(data)
        ? {
            ...current,
            group: { folder, version: Number(data), at: Date.now() },
          }
        : current,
    false,
  );
}
function failed() {
  leaveGroup();
  publish({ error: "Sem conexão com o grupo. Seu tempo continua só aqui." });
}

/** Changes the clock here and, when studying together, for everyone. */
export function control(change: (timer: Timer) => Timer) {
  setTimer(change);
  publish({ error: "" });
  const { group } = currentTimer();
  if (group) send(group.folder).catch(failed);
}
/** Enters the running focus, or offers this clock to the Space. */
export async function joinGroup(folder: string) {
  publish({ joining: true, error: "" });
  try {
    await load();
    const now = Date.now();
    const shared = timers.find((item) => item.pasta === folder);
    if (shared && isRunning(shared))
      return setTimer((timer) => follow(timer, shared, now));
    setTimer((timer) => ({
      ...timer,
      group: { folder, version: shared?.versao ?? 0, at: now },
    }));
    if (currentTimer().active) await send(folder);
  } catch {
    failed();
  } finally {
    publish({ joining: false });
  }
}
export const leaveGroup = () =>
  setTimer((timer) => ({ ...timer, group: null }), false);
export function setSpace(space: Space | null) {
  if (space?.id !== state.space?.id || space?.nome !== state.space?.nome)
    publish({ space });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useGroup = () => useSyncExternalStore(subscribe, () => state);
