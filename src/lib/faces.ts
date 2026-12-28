import { useSyncExternalStore } from "react";
import { rpc } from "./cloud";

export const faces = [
  "lia",
  "bento",
  "maya",
  "ravi",
  "zuri",
  "teo",
  "mei",
  "otto",
  "clara",
  "kofi",
  "nina",
  "samir",
  "duda",
  "yuki",
  "andre",
  "rosa",
  "enzo",
  "amina",
  "leo",
  "noemi",
  "caio",
  "iara",
  "tom",
  "june",
  "heitor",
  "val",
  "bia",
  "gil",
  "davi",
  "ivo",
] as const;
export type Face = (typeof faces)[number];
const isFace = (name: unknown): name is Face =>
  (faces as readonly unknown[]).includes(name);

export const facePicture = (face: string, large = false) =>
  `${import.meta.env.BASE_URL}identidade/rostos/${large ? "grandes/" : ""}${face}.webp`;

/** The same person always draws the same face, until they choose another. */
export const drawnFace = (id: string): Face =>
  faces[
    [...id].reduce(
      (sum, char) => Math.imul(sum ^ char.charCodeAt(0), 16777619) >>> 0,
      2166136261,
    ) % faces.length
  ];

const place = "drawly-rostos";
const chosen: Record<string, string> = (() => {
  try {
    return JSON.parse(localStorage.getItem(place) ?? "{}");
  } catch {
    return {};
  }
})();
const asked = new Set<string>();
const listeners = new Set<() => void>();
let waiting: string[] = [];

function keep(found: Record<string, string>) {
  Object.assign(chosen, found);
  try {
    localStorage.setItem(place, JSON.stringify(chosen));
  } catch {
    /* Asked again next time. */
  }
  listeners.forEach((tell) => tell());
}
/** Everyone on the screen is asked about together, once per visit. */
function ask(id: string) {
  if (asked.has(id) || !/^[\da-f-]{36}$/i.test(id)) return;
  asked.add(id);
  if (waiting.push(id) > 1) return;
  setTimeout(() => {
    const ids = waiting;
    waiting = [];
    rpc<Record<string, string>>("drawly_rostos", { p_ids: ids })
      .then(keep)
      .catch(() => undefined);
  }, 30);
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useFace(id: string): Face {
  const face = useSyncExternalStore(subscribe, () => chosen[id]);
  ask(id);
  return isFace(face) ? face : drawnFace(id);
}
export async function chooseFace(id: string, face: Face) {
  await rpc("drawly_mudar_rosto", { p_rosto: face });
  asked.add(id);
  keep({ [id]: face });
}
