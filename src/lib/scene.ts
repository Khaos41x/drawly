import { serializeAsJSON, loadFromBlob } from "@excalidraw/excalidraw";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { Scene, Snapshot } from "./model";
import { validateSnapshot } from "./validation";

export function captureScene(
  elements: readonly ExcalidrawElement[],
  appState: Partial<AppState>,
  files: BinaryFiles,
  keepDeleted = false,
): Snapshot {
  const active = elements.filter((element) => !element.isDeleted);
  // Only exported state affects cloud autosave. Pointer, selection and tool changes do not.
  const exported = JSON.parse(
    serializeAsJSON(active, appState, {}, "local"),
  ) as Scene & { files?: BinaryFiles };
  // Keep immutable image bytes outside JSON serialization on every keystroke.
  // The native export below still includes the complete selected BinaryFiles.
  const selectedFiles: BinaryFiles = {};
  for (const element of active) {
    if (element.type === "image" && element.fileId && files[element.fileId]) {
      selectedFiles[element.fileId] = { ...files[element.fileId] };
    }
  }
  if (keepDeleted) exported.elements = structuredClone(elements);
  delete exported.files;
  return { scene: exported, files: selectedFiles };
}
export { fingerprint } from "./fingerprint";
export async function importScene(file: File): Promise<Snapshot> {
  if (file.size > 100 * 1024 * 1024)
    throw new Error("O arquivo excede o limite de importação de 100 MiB.");
  const data = await loadFromBlob(file, null, null);
  return captureScene(
    data.elements || [],
    data.appState || {},
    data.files || {},
  );
}
export function exportScene(snapshot: Snapshot, title: string) {
  validateSnapshot(snapshot);
  const json = serializeAsJSON(
    snapshot.scene.elements.filter((element) => !element.isDeleted),
    snapshot.scene.appState,
    snapshot.files,
    "local",
  );
  const url = URL.createObjectURL(
    new Blob([json], { type: "application/vnd.excalidraw+json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${title.replace(/[<>:"/\\|?*]/g, "_") || "quadro"}.excalidraw`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
