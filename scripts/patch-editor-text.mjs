import { readFile, writeFile } from "node:fs/promises";
import { textEditorPlacement } from "./editor-text-placement.mjs";
import { attachEditorCaret } from "./editor-caret.mjs";
const root = new URL(
  "../node_modules/@excalidraw/excalidraw/",
  import.meta.url,
);
const pkg = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
if (pkg.version !== "0.18.1")
  throw new Error(
    "Reassess the text-placement backport before upgrading Excalidraw.",
  );
const marker = "/* Excalidraw Cloud: text placement and caret viewport v2 */";
const injection = `${marker}\nconst cloudTextPlacement=${textEditorPlacement.toString()};\nconst cloudAttachCaret=${attachEditorCaret.toString()};\n`;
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
  let code = await readFile(path, "utf8");
  if (code.includes(marker)) {
    if (!code.startsWith(injection))
      throw new Error(
        "Installed editor patch differs from source; run npm ci before building.",
      );
    continue;
  }
  if (
    code.startsWith(
      "/* Excalidraw Cloud: upstream text placement backport v1 */",
    )
  ) {
    // Migrate only our verified previous patch; all other distribution checks remain.
    code = code.slice(code.indexOf("\n};\n") + 4);
    const prior = mode === "dev" ? changes[0][2] : changes[1][2];
    const original =
      mode === "dev"
        ? "width: `${width}px`, height: `${height}px`, left: `${viewportX}px`, top: `${viewportY}px`, transform: getTransform(width,height,getTextElementAngle(updatedTextElement, container),appState,maxWidth,editorMaxHeight),"
        : "width:`${mt}px`,height:`${wo}px`,left:`${pl}px`,top:`${ul}px`,transform:K5(mt,wo,wE(O,be),F,Dn,qg),";
    if (!code.includes(prior)) throw new Error("Previous patch differs.");
    code = code.replace(prior, original);
  }
  const count = [...code.matchAll(pattern)].length;
  if (count !== 1)
    throw new Error(
      `Expected one verified ${mode} text placement, found ${count}.`,
    );
  code = code.replace(pattern, replacement);
  const edits =
    mode === "dev"
      ? [
          [
            "width = Math.min(width, maxWidth);",
            "// Full scene width; the caret viewport handles clipping.",
          ],
          ["maxHeight: `${editorMaxHeight}px`", "maxHeight: 'none'"],
          [
            "editable.scrollTop = 0;",
            "if(editable.scrollHeight>editable.clientHeight) editable.style.height=`${editable.scrollHeight}px`; editable.scrollTop = 0;",
          ],
          [
            'excalidrawContainer?.querySelector(".excalidraw-textEditorContainer").appendChild(editable);',
            'excalidrawContainer?.querySelector(".excalidraw-textEditorContainer").appendChild(editable); cloudAttachCaret(editable,app);',
          ],
        ]
      : [
          ["mt=Math.min(mt,Dn)", "mt=mt"],
          ["maxHeight:`${qg}px`", 'maxHeight:"none"'],
          [
            "d.scrollTop=0,sa()",
            "d.scrollHeight>d.clientHeight&&(d.style.height=`${d.scrollHeight}px`),d.scrollTop=0,sa()",
          ],
          [
            'a?.querySelector(".excalidraw-textEditorContainer").appendChild(d)',
            'a?.querySelector(".excalidraw-textEditorContainer").appendChild(d),cloudAttachCaret(d,l)',
          ],
        ];
  for (const [before, after] of edits) {
    if (code.split(before).length !== 2)
      throw new Error(`Unverified ${mode} caret integration.`);
    code = code.replace(before, after);
  }
  await writeFile(path, `${injection}${code}`);
}
console.log(
  "Excalidraw 0.18.1: verified text placement and caret integration (development and production).",
);
