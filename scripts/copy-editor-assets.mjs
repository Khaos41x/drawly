import { cp, mkdir } from "node:fs/promises";
const source = new URL(
  "../node_modules/@excalidraw/excalidraw/dist/prod/fonts/",
  import.meta.url,
);
const target = new URL("../public/excalidraw-assets/fonts/", import.meta.url);
await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true });
console.log("Fontes do editor copiadas para public/excalidraw-assets/fonts.");

await import("./patch-editor-reserve.mjs");
await import("./patch-editor-colors.mjs");
await import("./patch-editor-words.mjs");
