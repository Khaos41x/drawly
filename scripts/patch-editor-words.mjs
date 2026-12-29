// The SDK sends people to its own site and calls the product by its name.
// The words and the addresses are ours; the license and the file format stay.
import { readFile, readdir, writeFile } from "node:fs/promises";
const root = new URL("../node_modules/@excalidraw/excalidraw/", import.meta.url);
const { version } = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
if (version !== "0.18.0-30a4c63") throw new Error("Revalidate the editor's words for this exact SDK");
const mark = "/* Drawly: words of the editor */";
const issues = "https://github.com/Khaos41x/drawly/issues";
const words = [
  [/"Ferramenta de quadro"/g, '"Moldura"'],
  [/frames:\s*"Quadros"/g, 'frames:"Molduras"'],
  [/"Mermaid para Excalidraw"/g, '"Diagrama em Mermaid"'],
  [/elementos do Excalidraw/g, "peças do quadro"],
  [/hint_emptyLibrary:\s*"[^"]*"/g, 'hint_emptyLibrary:"Selecione algo no quadro e guarde aqui para usar de novo."'],
  [/shortcutHint:\s*"[^"]*"/g, 'shortcutHint:"Para imprimir, exporte uma imagem pelo menu do quadro."'],
  [/line4:\s*"[^"]*"/g, 'line4:"Se o texto continuar errado, <issueLink>conte para a gente</issueLink>."'],
  [/(?<![A-Za-z])Excalidraw(?!\+)/g, "Drawly"],
];
const code = [
  [/children:\s*"Generate"/g, 'children:"Gerar"'],
  [/https:\/\/github\.com\/excalidraw\/excalidraw\/issues(\/new)?/g, issues],
  [/http:\/\/docs\.excalidraw\.com\/docs\/@excalidraw\/[\w/#-]+/g, "/ajuda#problemas-brave"],
];
const patch = async (path, edits) => {
  let text = await readFile(path, "utf8");
  if (text.includes(mark)) return;
  for (const [pattern, replacement] of edits) {
    if (text.search(pattern) < 0) throw new Error(`Editor's words: ${pattern} not found in ${path.pathname}`);
    text = text.replace(pattern, replacement);
  }
  await writeFile(path, `${text}\n${mark}\n`);
};
for (const mode of ["dev", "prod"]) {
  await patch(new URL(`dist/${mode}/index.js`, root), code);
  const locales = new URL(`dist/${mode}/locales/`, root);
  const file = (await readdir(locales)).find((name) => /^pt-BR-\w+\.js$/.test(name));
  await patch(new URL(file, locales), words);
}
console.log("Exact SDK: words of the editor verified");
