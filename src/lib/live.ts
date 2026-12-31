import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { KanbanEdit, Proposal } from "./ai";
import type { Column } from "./kanban";

/** The part of a proposal that lives on the board. */
export type Drawing = Pick<
  Proposal,
  "adicionar" | "mudar" | "apagar" | "apagados"
>;
export const noDrawing: Drawing = {
  adicionar: [],
  mudar: [],
  apagar: [],
  apagados: [],
};
type Turn = { from: ExcalidrawElement | null; to: ExcalidrawElement | null };
const turnsOf = (drawing: Drawing) =>
  new Map<string, Turn>([
    ...drawing.adicionar.map(
      (element) => [element.id, { from: null, to: element }] as const,
    ),
    ...drawing.mudar.map(
      ({ antes, elemento }) =>
        [elemento.id, { from: antes, to: elemento }] as const,
    ),
    ...(drawing.apagados ?? []).map(
      (element) => [element.id, { from: element, to: null }] as const,
    ),
  ]);
const same = (a: ExcalidrawElement | null, b: ExcalidrawElement | null) =>
  a === b ||
  (!!a && !!b && a.version === b.version && a.versionNonce === b.versionNonce);

/**
 * What is missing to go from one version of the proposal to the next one.
 * Towards nothing, it is the way back.
 */
export function stepDrawing(last: Drawing, next: Drawing): Drawing {
  const before = turnsOf(last);
  const after = turnsOf(next);
  const step = {
    adicionar: [] as ExcalidrawElement[],
    mudar: [] as Proposal["mudar"],
    apagar: [] as string[],
    apagados: [] as ExcalidrawElement[],
  };
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const was = before.get(id);
    const will = after.get(id);
    const now = was ? was.to : will!.from;
    const then = will ? will.to : was!.from;
    if (same(now, then)) continue;
    if (!now) step.adicionar.push(then!);
    else if (then) step.mudar.push({ antes: now, elemento: then });
    else {
      step.apagar.push(id);
      step.apagados.push(now);
    }
  }
  return step;
}

/** What changed on the board between two looks at it. */
export function drawingBetween(
  before: readonly ExcalidrawElement[],
  after: readonly ExcalidrawElement[],
): Drawing {
  const live = (elements: readonly ExcalidrawElement[]) =>
    new Map(
      elements.flatMap((element) =>
        element.isDeleted ? [] : [[element.id, element]],
      ),
    );
  const [old, now] = [live(before), live(after)];
  const gone = [...old.values()].filter((element) => !now.has(element.id));
  return {
    adicionar: [...now.values()].filter((element) => !old.has(element.id)),
    mudar: [...now.values()].flatMap((elemento) => {
      const antes = old.get(elemento.id);
      return antes && !same(antes, elemento) ? [{ antes, elemento }] : [];
    }),
    apagar: gone.map((element) => element.id),
    apagados: gone,
  };
}

/** A box, its words and its icon enter together. */
export function groupsOf(elements: readonly ExcalidrawElement[]) {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const keyOf = (element: ExcalidrawElement): string => {
    const holder =
      "containerId" in element && element.containerId
        ? byId.get(element.containerId)
        : undefined;
    return element.groupIds.at(-1) ?? (holder ? keyOf(holder) : element.id);
  };
  const groups = new Map<string, ExcalidrawElement[]>();
  for (const element of elements) {
    const key = keyOf(element);
    groups.set(key, [...(groups.get(key) ?? []), element]);
  }
  return [...groups.values()];
}

/** The edits that take a Kanban back to how it was. */
export function kanbanBack(
  before: readonly Column[],
  edits: readonly KanbanEdit[],
): KanbanEdit[] {
  const placeOf = (id: string) => {
    const column = before.find((item) =>
      item.cartoes.some((card) => card.id === id),
    );
    const card = column?.cartoes.find((item) => item.id === id);
    return column && card ? { column, card } : null;
  };
  return edits.toReversed().flatMap((edit): KanbanEdit[] => {
    if (edit.acao === "criar") return [{ acao: "apagar", cartao: edit.id }];
    if (edit.acao === "criar_coluna")
      return [{ acao: "apagar_coluna", coluna: edit.id }];
    if (edit.acao === "renomear_coluna" || edit.acao === "apagar_coluna") {
      const column = before.find((item) => item.id === edit.coluna);
      return column
        ? [{ acao: "renomear_coluna", coluna: column.id, nome: column.nome }]
        : [];
    }
    const place = placeOf(edit.cartao);
    if (!place) return [];
    const { column, card } = place;
    if (edit.acao === "apagar")
      return [{ acao: "criar", coluna: column.id, ...card }];
    if (edit.acao === "mover")
      return [{ acao: "mover", cartao: card.id, coluna: column.id }];
    const { titulo, descricao, prazo, pessoa, cor, quadro } = card;
    return [
      {
        acao: "editar",
        cartao: card.id,
        titulo,
        descricao,
        prazo,
        pessoa,
        cor,
        quadro,
      },
    ];
  });
}

/** Markdown cut in the middle, without the marks that are still open. */
export function neat(markdown: string) {
  // A drawing in words only makes sense whole.
  const fences = [...markdown.matchAll(/^```(.*)$/gm)];
  const open = fences.length % 2 ? fences.at(-1)! : null;
  if (open) {
    const cut = markdown.slice(0, open.index);
    const naming = !markdown.slice(open.index).includes("\n");
    return naming || open[1].trim() === "diagrama" ? cut : markdown;
  }
  const start = markdown.lastIndexOf("\n") + 1;
  let line = markdown.slice(start);
  if (/^\s*([-*•>#`|]+|\d+[.)]?|[-*]\s+\[.?\]?|>\s*\[[^\]]*\]?)\s*$/.test(line))
    return markdown.slice(0, start);
  line = line
    .replace(/!?\[([^\]]*)(\](\([^)]*)?)?$/, "$1")
    .replace(/(\*+|~+|`)$/, "");
  for (const mark of ["**", "~~", "`"])
    if (line.split(mark).length % 2 === 0) line += mark;
  return markdown.slice(0, start) + line;
}

export const isUnnamed = (title: string) =>
  /^(sem título|quadro sem título)?$/i.test(title.trim());
/** A name for the page, from the title of the drawing or of the text. */
export function nameFor({
  adicionar,
  documento,
}: Pick<Proposal, "adicionar" | "documento">): string | undefined {
  const titles = adicionar.flatMap((element) =>
    element.type === "text" && !element.containerId && element.fontSize >= 32
      ? [element]
      : [],
  );
  const drawn = titles.toSorted((a, b) => b.fontSize - a.fontSize)[0];
  const words =
    drawn?.originalText ??
    /^#{1,3}\s+(.+)$/m.exec(documento)?.[1].replace(/[*_`~]/g, "");
  const name = words?.replace(/\s+/g, " ").trim();
  return name && name.length <= 90 ? name : undefined;
}
