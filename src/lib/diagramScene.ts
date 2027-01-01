import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  FONT_FAMILY,
  getCommonBounds,
} from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  BinaryFileData,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import { parseDiagram, placeDiagram, type Box, type Size } from "./diagram";
import { askedIcon, iconFile, iconFor, loadIcons, type Icon } from "./icons";

const opposite = { left: "right", right: "left" } as const;
type Skeleton = NonNullable<
  Parameters<typeof convertToExcalidrawElements>[0]
>[number];
type Mark = {
  diagrama?: string;
  chave?: string;
  /** Where the layout put it: a different place now means someone moved it. */
  em?: [number, number];
  texto?: string;
};
const markOf = (element: ExcalidrawElement): Mark => element.customData ?? {};
/** Exports put the id inside a url(), so it only takes letters and numbers. */
const slug = (text: string) => {
  let hash = 5381;
  for (const char of text) hash = (hash * 33 + char.codePointAt(0)!) >>> 0;
  return hash.toString(36);
};
const nonce = () => Math.floor(Math.random() * 2 ** 31);
const pen = document.createElement("canvas").getContext("2d")!;
const fonts = () =>
  document.fonts.load("20px Excalifont").catch(() => undefined);
export function measure(text: string, limit: number, size: number) {
  pen.font = `${size}px Excalifont, sans-serif`;
  const lines = [""];
  for (const word of text.split(/\s+/)) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (lines.at(-1) && pen.measureText(next).width > limit) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return {
    text: lines.join("\n"),
    // Room for the real font, in case it is still loading.
    width: Math.max(...lines.map((line) => pen.measureText(line).width)) * 1.06,
    height: lines.length * size * 1.25,
  };
}

export const diagramText = (
  elements: readonly ExcalidrawElement[],
  id: string,
): string | undefined =>
  elements.find(
    (element) =>
      !element.isDeleted &&
      markOf(element).diagrama === id &&
      markOf(element).texto !== undefined,
  )?.customData?.texto;
export const diagramOf = (element: ExcalidrawElement | undefined) =>
  element && markOf(element).diagrama;

/** Empty place below everything else. */
export function freeSpot(elements: readonly ExcalidrawElement[]) {
  const live = elements.filter((element) => !element.isDeleted);
  if (!live.length) return { x: 0, y: 0 };
  const [left, , , bottom] = getCommonBounds(live);
  return { x: left, y: bottom + 140 };
}

export async function buildDiagram(
  source: string,
  id: string,
  existing: readonly ExcalidrawElement[] = [],
  origin?: { x: number; y: number },
): Promise<{ elements: ExcalidrawElement[]; files: BinaryFileData[] }> {
  const diagram = parseDiagram(source);
  // Without the whole library, the most used icons still work.
  await Promise.all([fonts(), loadIcons().catch(() => undefined)]);
  const mine = existing.filter(
    (element) => !element.isDeleted && markOf(element).diagrama === id,
  );
  const before = new Map(
    mine
      .filter((element) => markOf(element).em)
      .map((element) => [markOf(element).chave!, element]),
  );
  if (!diagram.nodes.length)
    return {
      elements: mine.map((element) => erased(element)),
      files: [],
    };
  const parts = diagram.nodes.map((node) => {
    const size = node.strong ? 40 : 24;
    const icon =
      node.icon === "none"
        ? undefined
        : node.icon
          ? askedIcon(node.text)
          : iconFor(node.text);
    const place = node.icon ?? "left";
    const beside = place === "left" || place === "right";
    const label = measure(node.text, node.strong ? 390 : 260, size);
    const grow =
      node.shape === "diamond" ? 2 : node.shape === "ellipse" ? 1.42 : 1;
    const side = icon ? (beside ? size + 10 : size * 2) : 0;
    const gap = icon ? (beside ? 12 : 10) : 0;
    // The icon and the name are one block, in the middle of the piece.
    const block = {
      width: beside ? label.width + side + gap : Math.max(label.width, side),
      height: beside ? Math.max(label.height, side) : label.height + side + gap,
    };
    return {
      node,
      icon,
      place,
      side,
      gap,
      block,
      size,
      label,
      box: {
        width: Math.round((block.width + (node.strong ? 110 : grow > 1 ? 50 : 76)) * grow),
        height: Math.round((block.height + (node.strong ? 80 : grow > 1 ? 34 : 52)) * grow),
      } satisfies Size,
    };
  });
  const names = diagram.links.map((link) =>
    link.text ? measure(link.text, 170, 18) : null,
  );
  const placed = placeDiagram(
    diagram,
    new Map(parts.map(({ node, box }) => [node.key, box])),
    names.map(
      (name) => name && { width: name.width + 24, height: name.height + 8 },
    ),
  );
  // The drawing stays where it was: new pieces enter around the known ones.
  const known = [...before].find(([key]) => placed.has(key));
  const first = [...placed.values()];
  const start = known
    ? {
        x: markOf(known[1]).em![0] - placed.get(known[0])!.x,
        y: markOf(known[1]).em![1] - placed.get(known[0])!.y,
      }
    : {
        x: (origin?.x ?? 0) - Math.min(...first.map((box) => box.x)),
        y:
          (origin?.y ?? 0) -
          Math.min(...first.map((box) => box.y)) +
          (diagram.title ? 150 : 0),
      };
  const spot = new Map<string, Box & { em: [number, number] }>();
  for (const [key, box] of placed) {
    const x = Math.round(box.x + start.x);
    const y = Math.round(box.y + start.y);
    const old = before.get(key);
    const em = old && markOf(old).em!;
    const moved =
      old && em && (Math.abs(old.x - em[0]) > 1 || Math.abs(old.y - em[1]) > 1);
    spot.set(key, {
      ...box,
      x: moved ? old.x : x,
      y: moved ? old.y : y,
      em: moved ? em : [x, y],
    });
  }

  const files = new Map<string, BinaryFileData>();
  const skeleton: Skeleton[] = [];
  const shapeId = (key: string) => `${id}-${slug(key)}`;
  const mark = (chave: string, extra: Mark = {}): Mark => ({
    diagrama: id,
    chave,
    ...extra,
  });
  const texts = new Map<string, { x: number; y: number }>();
  parts.forEach((part, index) => {
    const { node, icon, size, label, place, side, gap, block } = part;
    const box = spot.get(node.key)!;
    const old = before.get(node.key);
    const groupIds = icon ? [`${shapeId(node.key)}-g`] : [];
    skeleton.push({
      type: node.shape,
      id: shapeId(node.key),
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      roundness:
        node.shape === "ellipse"
          ? null
          : { type: node.shape === "diamond" ? 2 : 3 },
      strokeWidth: node.strong ? 3 : 2,
      // Colors chosen by hand survive the next line of text.
      strokeColor: old?.strokeColor ?? (node.strong ? "#2b6cff" : "#1e1e1e"),
      backgroundColor:
        old?.backgroundColor ?? (node.strong ? "#dfe8ff" : "transparent"),
      fillStyle: "solid",
      groupIds,
      customData: mark(node.key, {
        em: box.em,
        ...(index ? {} : { texto: source }),
      }),
      label: {
        text: label.text,
        ...(icon
          ? {
              textAlign:
                place === "left" || place === "right"
                  ? opposite[place]
                  : "center",
              verticalAlign:
                place === "top"
                  ? "bottom"
                  : place === "bottom"
                    ? "top"
                    : "middle",
            }
          : {}),
        fontSize: size,
        fontFamily: FONT_FAMILY.Excalifont,
        groupIds,
        customData: mark(`${node.key}:texto`),
      },
    } as Skeleton);
    if (!icon) return;
    const file = iconFile(icon);
    files.set(file.id, file);
    const left = box.x + (box.width - block.width) / 2;
    const top = box.y + (box.height - block.height) / 2;
    const middle = {
      x: box.x + (box.width - side) / 2,
      y: box.y + (box.height - side) / 2,
    };
    const at = {
      left: { x: left, y: middle.y },
      right: { x: left + block.width - side, y: middle.y },
      top: { x: middle.x, y: top },
      bottom: { x: middle.x, y: top + block.height - side },
      none: middle,
    }[place];
    texts.set(shapeId(node.key), {
      x:
        place === "left"
          ? left + side + gap
          : place === "right"
            ? left
            : box.x + box.width / 2,
      y:
        place === "top"
          ? top + side + gap
          : place === "bottom"
            ? top
            : box.y + box.height / 2,
    });
    skeleton.push({
      type: "image",
      id: `${shapeId(node.key)}-i`,
      fileId: file.id,
      status: "saved",
      ...at,
      width: side,
      height: side,
      groupIds,
      customData: mark(`${node.key}:icone`),
    } as unknown as Skeleton);
  });
  diagram.links.forEach((link, index) => {
    const from = spot.get(link.from)!;
    const to = spot.get(link.to)!;
    const a = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
    const b = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
    const across =
      Math.abs(b.x - a.x) / (from.width + to.width) >
      Math.abs(b.y - a.y) / (from.height + to.height);
    const edge = (box: Box, center: typeof a, other: typeof a) =>
      across
        ? {
            x: other.x > center.x ? box.x + box.width + 6 : box.x - 6,
            y: center.y,
          }
        : {
            x: center.x,
            y: other.y > center.y ? box.y + box.height + 6 : box.y - 6,
          };
    const start = edge(from, a, b);
    const end = edge(to, b, a);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const chave = `${link.from}>${link.to}`;
    // A light bow, alternating sides, so it does not look like a ruler.
    const bow = (index % 2 ? 1 : -1) * Math.min(22, Math.hypot(dx, dy) * 0.08);
    const length = Math.hypot(dx, dy) || 1;
    skeleton.push({
      type: "arrow",
      id: shapeId(chave),
      x: start.x,
      y: start.y,
      width: Math.abs(dx),
      height: Math.abs(dy),
      points: [
        [0, 0],
        [dx / 2 - (dy / length) * bow, dy / 2 + (dx / length) * bow],
        [dx, dy],
      ],
      strokeWidth: 2,
      strokeStyle: link.dashed ? "dashed" : "solid",
      roundness: { type: 2 },
      startArrowhead: link.both ? "arrow" : null,
      endArrowhead: "arrow",
      customData: mark(chave),
      start: { id: shapeId(link.from) },
      end: { id: shapeId(link.to) },
      ...(names[index]
        ? {
            label: {
              text: names[index].text,
              fontSize: 18,
              fontFamily: FONT_FAMILY.Excalifont,
              strokeColor: "#6e6e73",
              customData: mark(`${chave}:texto`),
            },
          }
        : {}),
    } as unknown as Skeleton);
  });
  const boxes = [...spot.values()];
  if (diagram.title)
    skeleton.push({
      type: "text",
      id: shapeId("#titulo"),
      x: Math.min(...boxes.map((box) => box.x)),
      y: Math.min(...boxes.map((box) => box.y)) - 150,
      text: diagram.title,
      fontSize: 64,
      fontFamily: FONT_FAMILY.Excalifont,
      customData: mark("titulo"),
    } as Skeleton);
  const groups = new Set(diagram.nodes.map((node) => node.group));
  groups.delete(undefined);
  for (const group of groups as Set<string>) {
    const inside = diagram.nodes
      .filter((node) => node.group === group)
      .map((node) => spot.get(node.key)!);
    const left = Math.min(...inside.map((box) => box.x)) - 28;
    const top = Math.min(...inside.map((box) => box.y)) - 66;
    skeleton.unshift(
      {
        type: "rectangle",
        id: shapeId(`grupo:${group}`),
        x: left,
        y: top,
        width: Math.max(...inside.map((box) => box.x + box.width)) + 28 - left,
        height: Math.max(...inside.map((box) => box.y + box.height)) + 28 - top,
        strokeColor: "#6e6e73",
        strokeStyle: "dashed",
        strokeWidth: 1,
        roundness: { type: 3 },
        customData: mark(`grupo:${group}`),
      } as Skeleton,
      {
        type: "text",
        id: shapeId(`grupo:${group}:nome`),
        x: left + 14,
        y: top + 16,
        text: group,
        fontSize: 20,
        strokeColor: "#6e6e73",
        fontFamily: FONT_FAMILY.Excalifont,
        customData: mark(`grupo:${group}:nome`),
      } as Skeleton,
    );
  }
  const made = convertToExcalidrawElements(skeleton, {
    regenerateIds: false,
  }) as ExcalidrawElement[];
  // Labels get a stable name too, so the next line updates them in place.
  const rename = new Map<string, string>();
  for (const element of made)
    if (element.type === "text" && element.containerId)
      rename.set(element.id, `${element.containerId}-t`);
  const versions = new Map(existing.map((element) => [element.id, element]));
  const elements = made.map((element) => {
    const name = rename.get(element.id) ?? element.id;
    const old = versions.get(name);
    const text =
      element.type === "text" &&
      element.containerId &&
      texts.get(element.containerId);
    return {
      ...element,
      ...(text
        ? {
            x:
              element.textAlign === "center"
                ? text.x - element.width / 2
                : text.x,
            y:
              element.verticalAlign === "middle"
                ? text.y - element.height / 2
                : text.y,
          }
        : {}),
      id: name,
      boundElements: [
        ...(element.boundElements ?? []).map((bound) => ({
          ...bound,
          id: rename.get(bound.id) ?? bound.id,
        })),
        // Arrows drawn by hand to this piece stay attached.
        ...(old?.boundElements ?? []).filter(
          (bound) =>
            !bound.id.startsWith(`${id}-`) &&
            versions.get(bound.id)?.isDeleted === false,
        ),
      ],
      version: (old?.version ?? 0) + 1,
      versionNonce: nonce(),
      updated: Date.now(),
      index: old?.index ?? null,
    } as ExcalidrawElement;
  });
  const ids = new Set(elements.map((element) => element.id));
  return {
    elements: [
      ...elements,
      ...mine.filter((element) => !ids.has(element.id)).map(erased),
    ],
    files: [...files.values()],
  };
}
function erased(element: ExcalidrawElement): ExcalidrawElement {
  return {
    ...element,
    isDeleted: true,
    version: element.version + 1,
    versionNonce: nonce(),
    updated: Date.now(),
  };
}

/** Brings the camera to these pieces, clear of the bars around. */
export const showElements = (
  api: ExcalidrawImperativeAPI,
  elements: readonly ExcalidrawElement[],
  animation = true,
) => {
  const target = elements.filter((element) => !element.isDeleted);
  if (!target.length) return;
  // The area, not the elements: the editor skips the ones not on the board yet.
  const [left, top, right, bottom] = getCommonBounds(target);
  api.setViewport({
    target: { x: left, y: top, width: right - left, height: bottom - top },
    fit: "scale-down",
    animation,
    offsets: { top: 124, bottom: 80, left: 40, right: 40 },
  });
};

/** Puts an icon with its middle at this point of the board. */
export function putIcon(
  api: ExcalidrawImperativeAPI,
  icon: Icon,
  middle: { x: number; y: number },
  size = 56,
  instead?: ExcalidrawElement,
) {
  const file = iconFile(icon);
  api.addFiles([file]);
  const made = convertToExcalidrawElements([
    {
      type: "image",
      fileId: file.id,
      status: "saved",
      x: middle.x - size / 2,
      y: middle.y - size / 2,
      width: size,
      height: size,
    } as unknown as Skeleton,
  ]) as ExcalidrawElement[];
  putElements(api, [...(instead ? [erased(instead)] : []), ...made], {
    select: true,
  });
}

/** Replaces what has the same id and appends the rest, as one undoable step. */
export function putElements(
  api: ExcalidrawImperativeAPI,
  elements: ExcalidrawElement[],
  options: {
    select?: boolean;
    undo?: "step" | "later";
    /** New pieces that go behind everything. */
    below?: readonly string[];
  } = {},
) {
  const incoming = new Map(elements.map((element) => [element.id, element]));
  const current = api.getSceneElementsIncludingDeleted();
  const known = current.map((element) => {
    const found = incoming.get(element.id);
    incoming.delete(element.id);
    return found ?? element;
  });
  const fresh = [...incoming.values()];
  const isBelow = (element: ExcalidrawElement) =>
    !!options.below?.includes(element.id);
  const next = [
    ...fresh.filter(isBelow),
    ...known,
    ...fresh.filter((element) => !isBelow(element)),
  ];
  api.updateScene({
    elements: next as Parameters<typeof api.updateScene>[0]["elements"],
    ...(options.select
      ? {
          appState: {
            selectedElementIds: Object.fromEntries(
              elements
                .filter((element) => !element.isDeleted)
                .map((element) => [element.id, true as const]),
            ),
          },
        }
      : {}),
    captureUpdate:
      options.undo === "later"
        ? CaptureUpdateAction.EVENTUALLY
        : CaptureUpdateAction.IMMEDIATELY,
  });
}
export async function putDiagram(
  api: ExcalidrawImperativeAPI,
  source: string,
  id: string,
  options: { select?: boolean; undo?: "step" | "later" } = {},
) {
  const current = api.getSceneElementsIncludingDeleted();
  const spot = freeSpot(current.filter((element) => diagramOf(element) !== id));
  const { elements, files } = await buildDiagram(source, id, current, spot);
  api.addFiles(files);
  putElements(api, elements, options);
  return elements.filter((element) => !element.isDeleted);
}
