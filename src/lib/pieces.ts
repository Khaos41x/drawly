import type {
  ExcalidrawElement,
  ExcalidrawLinearElement,
} from "@excalidraw/excalidraw/element/types";
import type { Box } from "./diagram";
import { iconName } from "./icons";
import { fold } from "./search";

/** What a finger points at: a shape with its label and icon counts as one. */
export interface Piece {
  id: string;
  ids: string[];
  box: Box;
  name: string;
  /** "pedido para API da loja" */
  about: string;
  links: string[];
}
const kinds: Partial<Record<ExcalidrawElement["type"], string>> = {
  rectangle: "Caixa",
  ellipse: "Círculo",
  diamond: "Losango",
  image: "Imagem",
  embeddable: "Kanban",
};
const clean = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 60 ? `${line.slice(0, 57).trimEnd()}…` : line;
};
export const centerOf = ({ x, y, width, height }: Box) => ({
  x: x + width / 2,
  y: y + height / 2,
});
export function boxOf(elements: readonly Box[]): Box {
  const x = Math.min(...elements.map((item) => item.x));
  const y = Math.min(...elements.map((item) => item.y));
  return {
    x,
    y,
    width: Math.max(...elements.map((item) => item.x + item.width)) - x,
    height: Math.max(...elements.map((item) => item.y + item.height)) - y,
  };
}
const near = (a: Box, b: Box, room: number) =>
  a.x - room < b.x + b.width &&
  b.x - room < a.x + a.width &&
  a.y - room < b.y + b.height &&
  b.y - room < a.y + a.height;

export function piecesOf(elements: readonly ExcalidrawElement[]): Piece[] {
  const live = elements.filter((element) => !element.isDeleted);
  const labels = new Map<string, ExcalidrawElement>();
  const arrows: ExcalidrawLinearElement[] = [];
  const groups = new Map<string, ExcalidrawElement[]>();
  const strokes: ExcalidrawElement[][] = [];
  for (const element of live) {
    if (element.type === "text" && element.containerId)
      labels.set(element.containerId, element);
    else if (
      element.type === "arrow" &&
      (element.startBinding || element.endBinding)
    )
      arrows.push(element);
    else if (element.type === "frame" || element.type === "magicframe")
      continue;
    else if (
      !element.groupIds.length &&
      ["freedraw", "line", "arrow"].includes(element.type)
    ) {
      // Loose strokes that touch each other are one drawing.
      const touching = strokes.filter((drawing) =>
        drawing.some((stroke) => near(stroke, element, 16)),
      );
      touching.forEach((drawing) =>
        strokes.splice(strokes.indexOf(drawing), 1),
      );
      strokes.push([...touching.flat(), element]);
    } else {
      const key = element.groupIds.at(-1) ?? element.id;
      groups.set(key, [...(groups.get(key) ?? []), element]);
    }
  }
  const owner = new Map<string, string>();
  const pieces = [...groups.values(), ...strokes].map((members): Piece => {
    const all = members.flatMap((element) => {
      const label = labels.get(element.id);
      return label ? [element, label] : [element];
    });
    const id = members[0].id;
    all.forEach((element) => owner.set(element.id, id));
    const words = all
      .flatMap((element) =>
        element.type === "text" ? [element.originalText || element.text] : [],
      )
      .join(" ");
    const icon = members
      .map((element) =>
        element.type === "image" ? iconName(element.fileId) : undefined,
      )
      .find(Boolean);
    return {
      id,
      ids: all.map((element) => element.id),
      box: boxOf(all),
      name: clean(words) || icon || kinds[members[0].type] || "Desenho",
      about: "",
      links: [],
    };
  });
  // A frame around other pieces is a place, not something to land on.
  const landing = pieces.filter(
    ({ id, box }) =>
      pieces.filter((other) => {
        const { x, y } = centerOf(other.box);
        return (
          other.id !== id &&
          other.box.width * other.box.height < box.width * box.height * 0.6 &&
          x > box.x &&
          x < box.x + box.width &&
          y > box.y &&
          y < box.y + box.height
        );
      }).length < 2,
  );
  const byId = new Map(landing.map((piece) => [piece.id, piece]));
  const phrases = new Map<string, { out: string[]; in: string[] }>();
  for (const arrow of arrows) {
    const from = byId.get(owner.get(arrow.startBinding?.elementId ?? "") ?? "");
    const to = byId.get(owner.get(arrow.endBinding?.elementId ?? "") ?? "");
    if (!from || !to || from === to) continue;
    from.links.push(to.id);
    to.links.push(from.id);
    const label = labels.get(arrow.id);
    const text = label?.type === "text" ? clean(label.originalText) : "";
    const list = (id: string) => {
      if (!phrases.has(id)) phrases.set(id, { out: [], in: [] });
      return phrases.get(id)!;
    };
    list(from.id).out.push(`${text || "vai"} para ${to.name}`);
    list(to.id).in.push(`${text || "vem"} de ${from.name}`);
  }
  for (const [id, { out, in: into }] of phrases) {
    const all = out.length ? out : into;
    byId.get(id)!.about =
      all.slice(0, 2).join(", ") +
      (all.length > 2 ? ` e mais ${all.length - 2}` : "");
  }
  return landing;
}

/** The piece in the direction the finger went; what is linked comes first. */
export function neighbor(
  pieces: Piece[],
  from: Piece,
  dx: number,
  dy: number,
): Piece | undefined {
  const here = centerOf(from.box);
  let best: Piece | undefined;
  let score = 0;
  for (const piece of pieces) {
    if (piece.id === from.id) continue;
    const there = centerOf(piece.box);
    const distance = Math.hypot(there.x - here.x, there.y - here.y);
    if (!distance) continue;
    const aim =
      ((there.x - here.x) * dx + (there.y - here.y) * dy) /
      (distance * Math.hypot(dx, dy));
    if (aim < 0.35) continue;
    const value =
      ((aim * aim) / distance) * (from.links.includes(piece.id) ? 2.2 : 1);
    if (value > score) {
      score = value;
      best = piece;
    }
  }
  return best;
}
export const pieceAt = (pieces: Piece[], x: number, y: number, room: number) =>
  pieces
    .filter((piece) => near(piece.box, { x, y, width: 0, height: 0 }, room))
    .sort((a, b) => a.box.width * a.box.height - b.box.width * b.box.height)[0];

/** Finds a name inside what was said, forgiving accents and extra words. */
export function named<T>(
  items: readonly T[],
  nameOf: (item: T) => string,
  said: string,
): T | undefined {
  const words = (text: string) =>
    fold(text)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 2);
  const wanted = words(said);
  let best: T | undefined;
  let score = 0;
  for (const item of items) {
    const name = words(nameOf(item));
    if (!name.length) continue;
    const hits = name.filter((word) => wanted.includes(word)).length;
    const value = hits / name.length + hits / Math.max(1, wanted.length);
    if (hits && value > score) {
      score = value;
      best = item;
    }
  }
  return score >= 0.9 ? best : undefined;
}
