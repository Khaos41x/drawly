import { useCallback, useSyncExternalStore } from "react";

/** What is being written to Otto: closing the panel does not lose it. */
export interface Draft {
  text: string;
  /** JPEG in base64. */
  photo: string;
}
const empty: Draft = { text: "", photo: "" };
const drafts = new Map<string, Draft>();
const listeners = new Set<() => void>();
const follow = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export function useDraft(place: string) {
  const draft = useSyncExternalStore(follow, () => drafts.get(place) ?? empty);
  const write = useCallback(
    (patch: Partial<Draft>) => {
      drafts.set(place, { ...(drafts.get(place) ?? empty), ...patch });
      listeners.forEach((listener) => listener());
    },
    [place],
  );
  return [draft, write] as const;
}

/** The biggest side goes down to what every service accepts. */
export async function toJpeg(file: Blob) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1568 / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.88).split(",")[1];
}
export const pictureOf = (files?: FileList | null) =>
  [...(files ?? [])].find((file) => file.type.startsWith("image/"));
