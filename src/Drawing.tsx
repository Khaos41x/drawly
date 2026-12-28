import { useEffect, useRef } from "react";
import { exportScene } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";

type Shown = NonNullable<Parameters<typeof exportScene>[0]["data"]["elements"]>;

/** Pieces of a board as a still picture that follows the theme. */
export function Drawing({
  elements,
  files,
  label,
  theme,
}: {
  elements: readonly ExcalidrawElement[];
  files: BinaryFiles;
  label: string;
  theme: "light" | "dark";
}) {
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    const shown = elements.filter((element) => !element.isDeleted);
    if (!shown.length) {
      holder.current?.replaceChildren();
      return;
    }
    void exportScene({
      type: "svg",
      data: { elements: shown as Shown, files },
      config: { canvasBackgroundColor: false, theme, padding: 16 },
    }).then((svg) => {
      if (!alive) return;
      svg.removeAttribute("height");
      const width = Number(svg.viewBox.baseVal.width);
      svg.setAttribute("width", "100%");
      svg.style.maxWidth = `${width}px`;
      holder.current?.replaceChildren(svg);
    });
    return () => {
      alive = false;
    };
  }, [elements, files, theme]);
  return (
    <div className="doc-drawing" role="img" aria-label={label} ref={holder} />
  );
}
