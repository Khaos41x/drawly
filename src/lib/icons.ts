import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFileData } from "@excalidraw/excalidraw/types";
import list from "./icons.json";
import moreUrl from "./icons-mais.json?url";
import { fold } from "./search";

export interface Icon {
  id: string;
  nome: string;
  grupo: string;
  apelidos: string[];
  cor?: string;
  /** Path of a one-color brand, or the inside of any other icon. */
  d?: string;
  svg?: string;
}
/** The ones every board may already use; the rest comes with `loadIcons`. */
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

/** How many keys apart two words are, up to `limit`. */
function typos(a: string, b: string, limit: number) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      row[j] = Math.min(
        last[j] + 1,
        row[j - 1] + 1,
        last[j - 1] + (same ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > limit) return limit + 1;
    [before, last] = [last, row];
  }
  return last[b.length];
}
const slack = (word: string) =>
  word.length < 4 ? 0 : word.length < 6 ? 1 : word.length < 10 ? 2 : 3;
/** "/icone Supabase" and "/supabase icone" ask for an icon; other text does not. */
export function iconRequest(text: string): string | null {
  if (!text.startsWith("/") || text.includes("\n")) return null;
  const words = text.slice(1).trim().split(/\s+/);
  const at = words.findIndex((word) => typos(fold(word), "icone", 2) <= 1);
  if (at < 0) return null;
  words.splice(at, 1);
  while (/^(?:d[aeo]|[ao])$/i.test(words[0] ?? "")) words.shift();
  return words.join(" ");
}

const names = new Map<Icon, string[]>();
const namesOf = (icon: Icon) => {
  if (!names.has(icon))
    names.set(icon, [icon.nome, ...icon.apelidos].map(fold));
  return names.get(icon)!;
};
/** By name; when nothing has that name, by the closest one to what was typed. */
export function findIcons(term: string, group = ""): Icon[] {
  const wanted = fold(term.trim());
  const pool = group ? icons.filter((icon) => icon.grupo === group) : icons;
  if (!wanted) return pool;
  const sorted = (rank: (icon: Icon) => number, limit: number) =>
    pool
      .map((icon) => ({ icon, order: rank(icon) }))
      .filter((item) => item.order <= limit)
      .sort((a, b) => a.order - b.order)
      .map((item) => item.icon);
  const found = sorted((icon) => {
    const own = namesOf(icon);
    if (own.includes(wanted)) return 0;
    if (own.some((name) => name.startsWith(wanted))) return 1;
    return own.some((name) => name.includes(wanted)) ? 2 : 3;
  }, 2);
  const limit = slack(wanted);
  return found.length || !limit
    ? found
    : sorted(
        (icon) =>
          Math.min(...namesOf(icon).map((name) => typos(wanted, name, limit))),
        limit,
      );
}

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
  ..."banco bb br email governo lv maquininha operadora rd abstract ada alchemy fila ana anchor bamboo beats bear box buffer c6 caixa canvas chase chef claro coda consul craft crystal cursor dash delta discover drone edge elm element elo excel fork fox genius harbor honor hue immer inter jordan julia kick kong less line loom make man matrix max mega meta mini modal natura nim nomad office orange overcast packer pandora plex pocket polygon prime processing puppet ram reason ring sage salt scratch seat shell sketch smart square stimulus stone switch tally target temporal things threads tidal turbo vault vivo wise word".split(
    " ",
  ),
]);

const brands = new Map<string, Icon>();
const byName = new Map<string, Icon>();
function index(list: Icon[], extra = false) {
  for (const icon of list)
    for (const name of namesOf(icon)) {
      if (!byName.has(name)) byName.set(name, icon);
      if (
        icon.grupo !== "geral" &&
        !brands.has(name) &&
        !(extra && common.has(name))
      )
        brands.set(name, icon);
    }
}
index(icons);
export function addIcons(list: Icon[]) {
  icons.push(...list);
  index(list, true);
}
let loading: Promise<void> | undefined;
/** Brings the whole library, once. */
export const loadIcons = () =>
  (loading ??= fetch(moreUrl)
    .then((answer) => {
      if (!answer.ok) throw new Error("Não foi possível buscar os ícones.");
      return answer.json();
    })
    .then(addIcons)
    .catch((cause: unknown) => {
      loading = undefined;
      throw cause;
    }));

const wordsOf = (text: string) =>
  fold(text.trim())
    .split(/[^\p{L}\p{N}.+#]+/u)
    .filter((word) => word.length > 1)
    .toReversed();
/** "Postgres", "Fila no Redis" and "Bot do Discord" find their icons. */
export function iconFor(text: string): Icon | undefined {
  const exact = brands.get(fold(text.trim()));
  if (exact) return exact;
  for (const word of wordsOf(text)) {
    const icon = !common.has(word) && brands.get(word);
    if (icon) return icon;
  }
  return undefined;
}
/** Someone asked for the icon of this: plain icons and typing mistakes count. */
export function askedIcon(text: string): Icon | undefined {
  const words = wordsOf(text);
  const close = (name: string) => {
    const limit = slack(name);
    let best: Icon | undefined;
    let least = limit + 1;
    if (limit)
      for (const [other, icon] of byName) {
        const away = typos(name, other, Math.min(limit, slack(other)));
        if (away < least && away <= slack(other)) [least, best] = [away, icon];
      }
    return best;
  };
  return (
    byName.get(fold(text.trim())) ??
    iconFor(text) ??
    words.map((word) => byName.get(word)).find(Boolean) ??
    close(fold(text.trim())) ??
    words.map(close).find(Boolean)
  );
}

export const iconName = (fileId: string | null) =>
  icons.find((icon) => `icone-${icon.id}` === fileId)?.nome;

/** Faces, scenes and the AI, drawn by us: the ids mcp/identidade.mjs uses. */
const folders = {
  rosto: "rostos/grandes/*.webp",
  ia: "ia/grande/*.webp",
  arte: "artes/quadro/*.svg",
};
async function pictureFile(id: string): Promise<BinaryFileData[]> {
  const [, kind, name] = /^(rosto|ia|arte)-([a-z]+)$/.exec(id) ?? [];
  if (!kind) return [];
  const path = folders[kind as keyof typeof folders].replace("*", name);
  const answer = await fetch(`/identidade/${path}`).catch(() => null);
  if (!answer?.ok) return [];
  const mimeType = kind === "arte" ? "image/svg+xml" : "image/webp";
  const bytes = new Uint8Array(await answer.arrayBuffer());
  const text = bytes.reduce((all, byte) => all + String.fromCharCode(byte), "");
  return [
    {
      id: id as BinaryFileData["id"],
      mimeType,
      dataURL:
        `data:${mimeType};base64,${btoa(text)}` as BinaryFileData["dataURL"],
      created: 1,
    },
  ];
}
/** Pictures of the icons in a drawing, which nobody has to send. */
export async function filesOf(elements: readonly ExcalidrawElement[]) {
  const used = new Set(
    elements.flatMap((element) =>
      element.type === "image" && element.fileId ? [element.fileId] : [],
    ),
  );
  const ids = new Set(
    [...used].flatMap((id) => (id.startsWith("icone-") ? [id.slice(6)] : [])),
  );
  if (ids.size > icons.filter((icon) => ids.has(icon.id)).length)
    await loadIcons().catch(() => undefined);
  const pictures = await Promise.all([...used].map(pictureFile));
  return [
    ...icons.filter((icon) => ids.has(icon.id)).map(iconFile),
    ...pictures.flat(),
  ];
}
