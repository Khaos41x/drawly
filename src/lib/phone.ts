import { useSyncExternalStore } from "react";

export type Hold = "retrato" | "deitado" | null;
const coarse = matchMedia("(pointer: coarse)");
function read(): Hold {
  if (!coarse.matches || Math.min(screen.width, screen.height) > 540)
    return null;
  // The window also gets short when the keyboard opens; the screen does not.
  const turned = screen.orientation
    ? screen.orientation.type.startsWith("landscape")
    : matchMedia("(orientation: landscape)").matches;
  return turned ? "deitado" : "retrato";
}
const follow = (listener: () => void) => {
  coarse.addEventListener("change", listener);
  window.addEventListener("resize", listener);
  screen.orientation?.addEventListener("change", listener);
  return () => {
    coarse.removeEventListener("change", listener);
    window.removeEventListener("resize", listener);
    screen.orientation?.removeEventListener("change", listener);
  };
};
export const usePhone = () => useSyncExternalStore(follow, read);

/** Where the person stopped in each board. */
const spot = (board: string) => `drawly-parou:${board}`;
export function savedSpot(board: string): { id: string; name: string } | null {
  try {
    return JSON.parse(localStorage.getItem(spot(board)) ?? "null");
  } catch {
    return null;
  }
}
export function saveSpot(board: string, id: string, name: string) {
  try {
    localStorage.setItem(spot(board), JSON.stringify({ id, name }));
    localStorage.setItem("drawly-parou", board);
  } catch {
    /* It opens on the first piece next time. */
  }
}

export function lastBoard() {
  try {
    return localStorage.getItem("drawly-parou");
  } catch {
    return null;
  }
}

/** Said or photographed on the home screen, waiting for its new board to open. */
export interface Start {
  board: string;
  text: string;
  photo?: string;
}
let waiting: Start | null = null;
export const startWith = (start: Start) => {
  waiting = start;
};
export const hasStart = (board: string) => waiting?.board === board;
export function takeStart(board: string) {
  if (waiting?.board !== board) return null;
  const start = waiting;
  waiting = null;
  return start;
}
