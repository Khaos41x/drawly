import {
  convertToExcalidrawElements,
  FONT_FAMILY,
} from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { kanbanChange, type Proposal } from "./ai";
import { buildDiagram, freeSpot, measure, putElements } from "./diagramScene";
import { filesOf } from "./icons";
import { createKanban, loadKanban, saveChange } from "./kanban";
import { placeKanban } from "../BoardKanban";
import type { Column } from "./kanban";
import { applyCut } from "./photoLayers";
import { centerOf, type Piece } from "./pieces";
import type { Command } from "./voice";

const nonce = () => Math.floor(Math.random() * 2 ** 31);
const touched = <T extends ExcalidrawElement>(
  element: T,
  patch: Partial<T>,
): T => ({
  ...element,
  ...patch,
  version: element.version + 1,
  versionNonce: nonce(),
  updated: Date.now(),
});

/** The editor renumbers pieces when it opens them, so versions prove nothing. */
const untouched = (now: ExcalidrawElement, before: ExcalidrawElement) =>
  (["x", "y", "width", "height", "angle"] as const).every(
    (key) => Math.abs(now[key] - before[key]) < 3,
  ) &&
  now.strokeColor === before.strokeColor &&
  now.backgroundColor === before.backgroundColor &&
  (now.type !== "text" ||
    before.type !== "text" ||
    now.originalText === before.originalText);

/**
 * What the board becomes with the proposal. Someone may have drawn since the
 * AI looked: their version of a piece wins, and only the new links enter.
 */
export function mergeProposal(
  current: readonly ExcalidrawElement[],
  proposal: Pick<Proposal, "adicionar" | "mudar" | "apagar" | "apagados">,
): ExcalidrawElement[] {
  const scene = new Map(current.map((element) => [element.id, element]));
  const result: ExcalidrawElement[] = [];
  for (const { antes, elemento } of proposal.mudar) {
    const now = scene.get(elemento.id);
    if (!now || now.isDeleted) continue;
    if (untouched(now, antes)) {
      result.push(touched(now, elemento));
      continue;
    }
    const known = new Set(now.boundElements?.map((bound) => bound.id));
    const links = (elemento.boundElements ?? []).filter(
      (bound) =>
        !known.has(bound.id) &&
        proposal.adicionar.some((element) => element.id === bound.id),
    );
    if (links.length)
      result.push(
        touched(now, {
          boundElements: [...(now.boundElements ?? []), ...links],
        }),
      );
  }
  for (const id of proposal.apagar) {
    const now = scene.get(id);
    const before = proposal.apagados?.find((element) => element.id === id);
    if (now && !now.isDeleted && (!before || untouched(now, before)))
      result.push(touched(now, { isDeleted: true }));
  }
  for (const element of proposal.adicionar)
    result.push({
      ...element,
      index: null,
      version: (scene.get(element.id)?.version ?? 0) + 1,
      versionNonce: nonce(),
      updated: Date.now(),
    } as ExcalidrawElement);
  return result;
}

export async function applyProposal(
  api: ExcalidrawImperativeAPI,
  board: string,
  proposal: Proposal,
) {
  // The parts that can fail go first; trying again repeats nothing.
  for (const { kanban, mudancas } of proposal.kanban) {
    const target = await loadKanban(kanban);
    if (target) await saveChange(target, kanbanChange(mudancas));
  }
  const made = await Promise.all(
    proposal.kanbans.map((kanban) =>
      createKanban(kanban.titulo, { quadro: board }, kanban.colunas),
    ),
  );
  api.addFiles(await filesOf(proposal.adicionar));
  if (proposal.camadas) await applyCut(api, proposal.camadas);
  const elements = mergeProposal(
    api.getSceneElementsIncludingDeleted(),
    proposal,
  );
  if (elements.length) putElements(api, elements);
  for (const kanban of made) placeKanban(api, kanban.id);
}

// ---------- The own key answers with words; the pieces are made here.
export interface Draft {
  resposta: string;
  diagramas: { id: string; texto: string }[];
  notas: { texto: string; tamanho: "titulo" | "normal"; perto_de: string }[];
  textos: { id: string; texto: string }[];
  apagar: string[];
  cartoes: {
    kanban: string;
    coluna: string;
    titulo: string;
    descricao: string;
  }[];
  kanbans_novos: {
    titulo: string;
    colunas: {
      nome: string;
      cartoes: { titulo: string; descricao: string }[];
    }[];
  }[];
  documento: string;
}
export type OpenKanban = { id: string; titulo: string; colunas: Column[] };

export async function proposalFrom(
  draft: Draft,
  current: readonly ExcalidrawElement[],
  kanbans: OpenKanban[],
): Promise<Proposal> {
  const scene = new Map(current.map((element) => [element.id, element]));
  const base = new Map(scene);
  const put = (elements: readonly ExcalidrawElement[]) =>
    elements.forEach((element) => scene.set(element.id, element));
  const live = () => [...scene.values()].filter((item) => !item.isDeleted);
  for (const id of draft.apagar) {
    const target = scene.get(id);
    if (!target || target.isDeleted) continue;
    put(
      [
        target,
        ...current.filter(
          (item) => "containerId" in item && item.containerId === id,
        ),
      ].map((item) => touched(item, { isDeleted: true })),
    );
  }
  for (const { id, texto } of draft.textos) {
    const target = scene.get(id);
    if (!target || target.isDeleted || !texto.trim()) continue;
    const label =
      target.type === "text"
        ? target
        : live().find(
            (item) => item.type === "text" && item.containerId === id,
          );
    if (label?.type !== "text") continue;
    const box = label.containerId ? scene.get(label.containerId) : undefined;
    const size = measure(texto, box ? box.width - 30 : 420, label.fontSize);
    put([
      touched(label, {
        text: size.text,
        originalText: texto,
        width: size.width,
        height: size.height,
        ...(box && {
          x: box.x + (box.width - size.width) / 2,
          y: box.y + (box.height - size.height) / 2,
        }),
      }),
    ]);
    if (box && size.height + 20 > box.height)
      put([touched(box, { height: size.height + 20 })]);
  }
  for (const { id, texto } of draft.diagramas) {
    const name = id || `d${crypto.randomUUID().slice(0, 8)}`;
    const others = live().filter((item) => item.customData?.diagrama !== name);
    const made = await buildDiagram(
      texto,
      name,
      [...scene.values()],
      freeSpot(others),
    );
    put(made.elements);
  }
  const stacked = new Map<string, number>();
  for (const note of draft.notas) {
    const near = scene.get(note.perto_de);
    const fontSize = note.tamanho === "titulo" ? 36 : 20;
    const size = measure(note.texto, 300, fontSize);
    const spot = near
      ? { x: near.x, y: near.y + near.height + 18 }
      : freeSpot(live());
    const down = near ? (stacked.get(near.id) ?? 0) : 0;
    if (near) stacked.set(near.id, down + size.height + 10);
    put(
      convertToExcalidrawElements([
        {
          type: "text",
          text: size.text,
          fontSize,
          fontFamily: FONT_FAMILY.Excalifont,
          x: spot.x,
          y: spot.y + down,
        },
      ]) as ExcalidrawElement[],
    );
  }
  return {
    adicionar: live().filter((item) => !base.has(item.id)),
    mudar: live()
      .filter((item) => base.has(item.id) && base.get(item.id) !== item)
      .map((elemento) => ({ antes: base.get(elemento.id)!, elemento })),
    apagar: [...scene.values()]
      .filter(
        (item) => item.isDeleted && base.get(item.id)?.isDeleted === false,
      )
      .map((item) => item.id),
    apagados: [...base.values()].filter(
      (item) => !item.isDeleted && scene.get(item.id)?.isDeleted,
    ),
    kanban: kanbans.flatMap((kanban) => {
      const cards = draft.cartoes.filter((card) => card.kanban === kanban.id);
      if (!cards.length || !kanban.colunas.length) return [];
      return [
        {
          kanban: kanban.id,
          titulo: kanban.titulo,
          mudancas: cards.map((card) => ({
            acao: "criar" as const,
            id: crypto.randomUUID(),
            coluna: (
              kanban.colunas.find(
                (item) => item.nome.toLowerCase() === card.coluna.toLowerCase(),
              ) ?? kanban.colunas[0]
            ).id,
            titulo: card.titulo,
            ...(card.descricao && { descricao: card.descricao }),
          })),
        },
      ];
    }),
    kanbans: draft.kanbans_novos.map(({ titulo, colunas }) => ({
      titulo: titulo.slice(0, 200) || "Kanban",
      colunas: colunas.map(({ nome, cartoes }) => ({
        id: crypto.randomUUID(),
        nome,
        cartoes: cartoes.map((card) => ({ id: crypto.randomUUID(), ...card })),
      })),
    })),
    documento: draft.documento.trim(),
  };
}

/** The simple orders: they become the same proposal, made here and at once. */
export async function proposalOf(
  command: Command,
  piece: Piece,
  current: readonly ExcalidrawElement[],
): Promise<Proposal> {
  const empty: Proposal = {
    adicionar: [],
    mudar: [],
    apagar: [],
    kanban: [],
    kanbans: [],
    documento: "",
  };
  const live = current.filter((element) => !element.isDeleted);
  const mine = new Set(piece.ids);
  const arrows = live.filter(
    (element): element is Extract<ExcalidrawElement, { type: "arrow" }> =>
      element.type === "arrow",
  );
  if (command.kind === "texto") {
    const target = live.find(
      (element) =>
        mine.has(element.id) &&
        (element.type === "text" ||
          element.boundElements?.some((bound) => bound.type === "text")),
    );
    if (target)
      return proposalFrom(
        {
          resposta: "",
          diagramas: [],
          notas: [],
          textos: [{ id: target.id, texto: command.text }],
          apagar: [],
          cartoes: [],
          kanbans_novos: [],
          documento: "",
        },
        current,
        [],
      );
    const size = measure(command.text, 260, 20);
    return {
      ...empty,
      adicionar: convertToExcalidrawElements([
        {
          type: "text",
          text: size.text,
          fontSize: 20,
          fontFamily: FONT_FAMILY.Excalifont,
          x: piece.box.x,
          y: piece.box.y + piece.box.height + 14,
        },
      ]) as ExcalidrawElement[],
    };
  }
  if (command.kind === "apagar") {
    const gone = new Set(mine);
    for (const arrow of arrows)
      if (
        mine.has(arrow.startBinding?.elementId ?? "") ||
        mine.has(arrow.endBinding?.elementId ?? "")
      )
        gone.add(arrow.id);
    for (const element of live)
      if (
        element.type === "text" &&
        element.containerId &&
        gone.has(element.containerId)
      )
        gone.add(element.id);
    return { ...empty, apagar: [...gone] };
  }
  if (command.kind === "mover") {
    const { dx, dy } = command;
    const mudar: Proposal["mudar"] = live
      .filter((element) => mine.has(element.id))
      .map((element) => ({
        antes: element,
        elemento: { ...element, x: element.x + dx, y: element.y + dy },
      }));
    for (const arrow of arrows) {
      const start = mine.has(arrow.startBinding?.elementId ?? "");
      const end = mine.has(arrow.endBinding?.elementId ?? "");
      if (!start && !end) continue;
      // Each end follows its piece and the middle bends along.
      const last = arrow.points.length - 1;
      const shift = (index: number) =>
        (start ? 1 - index / last : 0) + (end ? index / last : 0);
      const points = arrow.points.map(
        ([x, y], index) =>
          [
            x + dx * (shift(index) - shift(0)),
            y + dy * (shift(index) - shift(0)),
          ] as (typeof arrow.points)[number],
      );
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      mudar.push({
        antes: arrow,
        elemento: {
          ...arrow,
          x: arrow.x + dx * shift(0),
          y: arrow.y + dy * shift(0),
          points,
          width: Math.max(...xs) - Math.min(...xs),
          height: Math.max(...ys) - Math.min(...ys),
        },
      });
    }
    return { ...empty, mudar };
  }
  const holds = (ids: readonly string[]) =>
    live
      .filter(
        (element) =>
          ids.includes(element.id) &&
          !(element.type === "text" && element.containerId),
      )
      .sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const from = holds(piece.ids);
  const to = holds(command.to.ids);
  const a = centerOf(from);
  const b = centerOf(to);
  // Where the line between the centers leaves each box.
  const edge = (box: ExcalidrawElement, x: number, y: number) => {
    const center = centerOf(box);
    const scale = Math.min(
      (box.width / 2 + 8) / Math.max(1, Math.abs(x - center.x)),
      (box.height / 2 + 8) / Math.max(1, Math.abs(y - center.y)),
    );
    return {
      x: center.x + (x - center.x) * scale,
      y: center.y + (y - center.y) * scale,
    };
  };
  const start = edge(from, b.x, b.y);
  const end = edge(to, a.x, a.y);
  const [dx, dy] = [end.x - start.x, end.y - start.y];
  const [arrow] = convertToExcalidrawElements([
    {
      type: "arrow",
      x: start.x,
      y: start.y,
      width: Math.abs(dx),
      height: Math.abs(dy),
      points: [
        [0, 0],
        [dx / 2 - dy * 0.08, dy / 2 + dx * 0.08],
        [dx, dy],
      ],
      strokeWidth: 2,
      roundness: { type: 2 },
      endArrowhead: "arrow",
    } as never,
  ]) as ExcalidrawElement[];
  const hold = (box: ExcalidrawElement, spot: { x: number; y: number }) => ({
    elementId: box.id,
    fixedPoint: [
      (spot.x - box.x) / box.width,
      (spot.y - box.y) / box.height,
    ] as [number, number],
    mode: "orbit" as const,
  });
  const linked = (element: ExcalidrawElement) => ({
    antes: element,
    elemento: {
      ...element,
      boundElements: [
        ...(element.boundElements ?? []),
        { type: "arrow" as const, id: arrow.id },
      ],
    },
  });
  return {
    ...empty,
    adicionar: [
      {
        ...arrow,
        startBinding: hold(from, start),
        endBinding: hold(to, end),
      } as ExcalidrawElement,
    ],
    mudar: [linked(from), linked(to)],
  };
}
