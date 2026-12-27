import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFileData } from "@excalidraw/excalidraw/types";
import list from "./icons.json";
import { fold } from "./search";

export interface Icon {
  id: string;
  nome: string;
  grupo: string;
  apelidos: string[];
  cor?: string;
  /** Path of a brand, or the inside of a line icon. */
  d?: string;
  svg?: string;
}
export const icons = list as Icon[];
export const iconGroups = {
  tecnologia: "Tecnologia",
  servicos: "Serviços",
  geral: "Gerais",
};
export const iconSvg = (icon: Icon, size = 96) =>
  icon.d
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${icon.cor}"><path d="${icon.d}"/></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#1e1e1e" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${icon.svg}</svg>`;

/** The same icon is one file, however many times a board uses it. */
export const iconFile = (icon: Icon): BinaryFileData => ({
  id: `icone-${icon.id}` as BinaryFileData["id"],
  mimeType: "image/svg+xml",
  dataURL:
    `data:image/svg+xml;base64,${btoa(iconSvg(icon))}` as BinaryFileData["dataURL"],
  created: 1,
});

export function findIcons(term: string, group = ""): Icon[] {
  const wanted = fold(term.trim());
  const rank = (icon: Icon) => {
    const names = [icon.nome, ...icon.apelidos].map(fold);
    if (names.includes(wanted)) return 0;
    if (names.some((name) => name.startsWith(wanted))) return 1;
    return names.some((name) => name.includes(wanted)) ? 2 : 3;
  };
  const pool = group ? icons.filter((icon) => icon.grupo === group) : icons;
  if (!wanted) return pool;
  return pool
    .map((icon) => ({ icon, order: rank(icon) }))
    .filter((item) => item.order < 3)
    .sort((a, b) => a.order - b.order)
    .map((item) => item.icon);
}

const byName = new Map<string, Icon>();
for (const icon of icons)
  if (icon.d)
    for (const name of [icon.nome, ...icon.apelidos])
      if (!byName.has(fold(name))) byName.set(fold(name), icon);
// Words that are also ordinary names in Portuguese never bring an icon alone.
const common = new Set([
  "c",
  "r",
  "x",
  "go",
  "render",
  "ghost",
  "signal",
  "linear",
  "segment",
  "express",
  "solid",
  "neon",
  "apache",
  "nest",
  "next",
  "node",
  "phoenix",
  "zoom",
  "actions",
  "drive",
  "maps",
  "teams",
  "meet",
  "apple",
  "safari",
  "resend",
  "helm",
  "brave",
  "expo",
  "spring",
  "rails",
  "workers",
  "visa",
]);

/** "Postgres", "Fila no Redis" and "Bot do Discord" find their icons. */
export function iconFor(text: string): Icon | undefined {
  const name = fold(text.trim());
  const exact = byName.get(name);
  if (exact) return exact;
  for (const word of name.split(/[^\p{L}\p{N}.+#]+/u).toReversed()) {
    const icon = !common.has(word) && word.length > 1 && byName.get(word);
    if (icon) return icon;
  }
  return undefined;
}

export const iconName = (fileId: string | null) =>
  icons.find((icon) => `icone-${icon.id}` === fileId)?.nome;

/** Pictures of the icons in a drawing, which every browser already has. */
export const filesOf = (elements: readonly ExcalidrawElement[]) =>
  elements.flatMap((element) => {
    if (element.type !== "image" || !element.fileId?.startsWith("icone-"))
      return [];
    const icon = icons.find((item) => `icone-${item.id}` === element.fileId);
    return icon ? [iconFile(icon)] : [];
  });
