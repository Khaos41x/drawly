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
// The dark theme turns every color around, which ruins a copied picture. A color that
// ends in "fe", an alpha the eye cannot tell from solid, stays the same in both themes.
const faithful = "/* Drawly: faithful color */";
const common = new URL("../node_modules/@excalidraw/common/", import.meta.url);
if (JSON.parse(await readFile(new URL("package.json", common), "utf8")).version !== version)
  throw new Error("Revalidate the faithful color for this exact SDK");
for (const [mode, pattern] of Object.entries({
  dev: /var applyDarkModeFilter = \((color), enable = true\) => \{\s*if \(!enable\) \{\s*return color;\s*\}/g,
  prod: /[\w$]+=\(([\w$]+),[\w$]+=!0\)=>\{if\(![\w$]+\)return \1;(?=let [\w$]+=[\w$]+\?\.get\(\1\))/g,
})) {
  const path = new URL(`dist/${mode}/index.js`, common);
  const code = await readFile(path, "utf8");
  if (code.includes(faithful)) continue;
  const count = [...code.matchAll(pattern)].length;
  if (count !== 1) throw new Error(`Faithful color: expected one place in ${mode}, found ${count}`);
  await writeFile(path, code.replace(pattern, (found, color) => `${found}${faithful}if(/^#[\\da-f]{6}fe$/i.test(${color}))return ${color};`));
}
console.log("Exact SDK: color of each person and faithful color verified");
