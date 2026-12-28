import { applyDarkModeFilter } from "@excalidraw/excalidraw";

/** The color the board has on the screen, when the text also reads well on it. */
export function paperOf(background: string, theme: "light" | "dark") {
  const dark = theme === "dark";
  const color = applyDarkModeFilter(background || "#ffffff", dark);
  const hex = /^#([\da-f]{6})$/i.exec(color)?.[1];
  if (!hex) return null;
  const [r, g, b] = hex.match(/../g)!.map((part) => parseInt(part, 16));
  const light = (r * 299 + g * 587 + b * 114) / 255000;
  return (dark ? light < 0.2 : light > 0.88) ? color : null;
}
