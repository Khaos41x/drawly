import { readFile, writeFile } from "node:fs/promises";
import { reserveEditorCaret } from "./editor-caret-reserve.mjs";
const root = new URL(
  "../node_modules/@excalidraw/excalidraw/",
  import.meta.url,
);
const pkg = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
if (pkg.version !== "0.18.0-30a4c63")
  throw new Error("Revalidate caret reservation for this exact SDK");
const injection =
  "/* Cloud: preserve caret width reservation v1 */\nconst cloudReserveCaret=" +
  reserveEditorCaret.toString() +
  ";\n";
for (const mode of ["dev", "prod"]) {
  const p = new URL("dist/" + mode + "/index.js", root);
  let s = await readFile(p, "utf8");
  if (s.startsWith(injection)) continue;
  if (s.startsWith("/* Cloud: preserve caret width reservation"))
    throw new Error("Installed caret patch differs; run npm ci");
  const pattern = /([\w$]+)\.classList\.add\("excalidraw-wysiwyg"\)/g;
  if ([...s.matchAll(pattern)].length !== 1)
    throw new Error("Caret hook mismatch: " + mode);
  s = s.replace(pattern, "$&;cloudReserveCaret($1)");
  await writeFile(p, injection + s);
}
console.log("Exact SDK: caret width reservation verified");
