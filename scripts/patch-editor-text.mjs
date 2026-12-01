import { readFile, writeFile } from "node:fs/promises";
import { textEditorPlacement } from "./editor-text-placement.mjs";
const root = new URL(
  "../node_modules/@excalidraw/excalidraw/",
  import.meta.url,
);
const pkg = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
if (pkg.version !== "0.18.1")
  throw new Error(
    "Reassess the text-placement backport before upgrading Excalidraw.",
  );
const marker = "/* Excalidraw Cloud: upstream text placement backport v1 */";
const changes = [
  [
    "dev",
    /width: `\$\{width\}px`,\s*height: `\$\{height\}px`,\s*left: `\$\{viewportX\}px`,\s*top: `\$\{viewportY\}px`,\s*transform: getTransform\(\s*width,\s*height,\s*getTextElementAngle\(updatedTextElement, container\),\s*appState,\s*maxWidth,\s*editorMaxHeight\s*\),/g,
    "...cloudTextPlacement({x:viewportX,y:viewportY,width:updatedTextElement.width,height:updatedTextElement.height,boxWidth:width,editorHeight:height,wraps:!!container||!updatedTextElement.autoResize,align:textAlign,angle:getTextElementAngle(updatedTextElement,container),zoom:appState.zoom.value}),",
  ],
  [
    "prod",
    /width:`\$\{mt\}px`,height:`\$\{wo\}px`,left:`\$\{pl\}px`,top:`\$\{ul\}px`,transform:K5\(mt,wo,wE\(O,be\),F,Dn,qg\),/g,
    "...cloudTextPlacement({x:pl,y:ul,width:O.width,height:O.height,boxWidth:mt,editorHeight:wo,wraps:!!be||!O.autoResize,align:j,angle:wE(O,be),zoom:F.zoom.value}),",
  ],
];
for (const [mode, pattern, replacement] of changes) {
  const path = new URL(`dist/${mode}/index.js`, root);
  const code = await readFile(path, "utf8");
  if (code.includes(marker)) continue;
  const count = [...code.matchAll(pattern)].length;
  if (count !== 1)
    throw new Error(
      `Expected one verified ${mode} text placement, found ${count}.`,
    );
  await writeFile(
    path,
    `${marker}\nconst cloudTextPlacement=${textEditorPlacement.toString()};\n${code.replace(pattern, replacement)}`,
  );
}
console.log(
  "Excalidraw 0.18.1: upstream text placement backport applied (development and production).",
);
