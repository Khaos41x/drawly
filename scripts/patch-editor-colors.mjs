// The SDK picks a pastel for each person and ignores the color we send.
// With this, the cursor on the board has the color of the document and avatars.
import { readFile, writeFile } from "node:fs/promises";
const root = new URL("../node_modules/@excalidraw/excalidraw/", import.meta.url);
const { version } = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
if (version !== "0.18.0-30a4c63") throw new Error("Revalidate people's colors for this exact SDK");
const mark = "/* Drawly: color of each person */";
const changes = {
  dev: [
    [/var getClientColor = \(socketId, collaborator\) => \{/g, `$& ${mark} if (collaborator?.color) return collaborator.color.background;`],
    [/context\.fillStyle = COLOR_CHARCOAL_BLACK;(\s*context\.fillText\(\s*username,)/g, 'context.fillStyle = "#fff";$1'],
  ],
  prod: [
    [/=\(([\w$]+),([\w$]+)\)=>(`hsl\(\$\{Math\.abs\()/g, `=($1,$2)=>${mark}$2?.color?.background??$3`],
    [/([\w$]+)\.fillStyle=[\w$]+,(\1\.fillText\([\w$]+,[\w$]+\+[\w$]+\+1,)/g, '$1.fillStyle="#fff",$2'],
  ],
};
for (const [mode, edits] of Object.entries(changes)) {
  const path = new URL(`dist/${mode}/index.js`, root);
  let code = await readFile(path, "utf8");
  if (code.includes(mark)) continue;
  for (const [pattern, replacement] of edits) {
    const count = [...code.matchAll(pattern)].length;
    if (count !== 1) throw new Error(`People's colors: expected one place in ${mode}, found ${count}`);
    code = code.replace(pattern, replacement);
  }
  await writeFile(path, code);
}
console.log("Exact SDK: color of each person verified");
