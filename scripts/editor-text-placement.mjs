// Backport of Excalidraw's getEditorPlacement: anchor the textarea transform at
// its text alignment, with whole-pixel widths for non-wrapping text.
// Source (MIT): excalidraw/excalidraw, packages/excalidraw/wysiwyg/textWysiwyg.tsx.
export function textEditorPlacement({
  x,
  y,
  width,
  height,
  boxWidth,
  editorHeight,
  wraps,
  align,
  angle,
  zoom,
}) {
  const w = wraps ? boxWidth : Math.ceil(boxWidth) + 2;
  const ratio = align === "center" ? 0.5 : align === "right" ? 1 : 0;
  const dx = width * (ratio - 0.5),
    dy = -height / 2;
  const anchorX =
    x + zoom * (width / 2 + dx * Math.cos(angle) - dy * Math.sin(angle));
  const anchorY =
    y + zoom * (height / 2 + dx * Math.sin(angle) + dy * Math.cos(angle));
  return {
    width: `${w}px`,
    height: `${editorHeight}px`,
    left: "0px",
    top: "0px",
    transformOrigin: "0 0",
    transform: `translate(${anchorX}px, ${anchorY}px) rotate(${(angle * 180) / Math.PI}deg) scale(${zoom}) translate(${-w * ratio}px, 0px)`,
  };
}
