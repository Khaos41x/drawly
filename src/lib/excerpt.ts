import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

/** Selected pieces with everything that belongs to them. */
export const withParts = (
  elements: readonly ExcalidrawElement[],
  ids: Set<string>,
) =>
  elements.filter(
    (element) =>
      ids.has(element.id) ||
      (element.type === "text" &&
        !!element.containerId &&
        ids.has(element.containerId)) ||
      (!!element.frameId && ids.has(element.frameId)),
  );
