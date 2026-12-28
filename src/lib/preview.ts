import { exportScene } from "@excalidraw/excalidraw";
import { loadScene } from "./cloud";
import { filesOf } from "./icons";

export type Preview = { revision: number; image: string; background: string };
const previews = new Map<string, Preview>();
export const cachedPreview = (id: string) => previews.get(id);

async function render(id: string, revision: number): Promise<Preview> {
  const scene = await loadScene(id);
  // shortcut: first 1500 elements and no embedded photos, revisit if previews look incomplete.
  const elements = scene.elements
    .filter((element) => !element.isDeleted)
    .slice(0, 1500);
  let image = "";
  if (elements.length) {
    const picture = await exportScene({
      type: "png",
      data: {
        elements: elements as Parameters<
          typeof exportScene
        >[0]["data"]["elements"],
        files: Object.fromEntries(
          (await filesOf(elements)).map((file) => [file.id, file]),
        ),
      },
      config: {
        canvasBackgroundColor: false,
        maxWidthOrHeight: 640,
        padding: 24,
      },
    });
    image = URL.createObjectURL(picture);
  }
  const previous = previews.get(id)?.image;
  // The old picture may still be on screen until the new one is painted.
  if (previous) setTimeout(() => URL.revokeObjectURL(previous), 5000);
  const preview = {
    revision,
    image,
    background: scene.appState.viewBackgroundColor || "#ffffff",
  };
  previews.set(id, preview);
  return preview;
}

// One at a time, so a long list never blocks scrolling.
let queue: Promise<unknown> = Promise.resolve();
export function renderPreview(id: string, revision: number): Promise<Preview> {
  const next = queue.then(() => {
    const cached = previews.get(id);
    return cached?.revision === revision ? cached : render(id, revision);
  });
  queue = next.catch(() => undefined);
  return next;
}
