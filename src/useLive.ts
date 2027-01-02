import { get as load, set as store } from "idb-keyval";
import { useCallback, useEffect, useRef, useState } from "react";
import { getCommonBounds } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { placeKanban } from "./BoardKanban";
import {
  describe,
  kanbanChange,
  type KanbanEdit,
  type Proposal,
  type Sketch,
} from "./lib/ai";
import { mergeProposal } from "./lib/aiScene";
import { freeSpot, putElements, showElements } from "./lib/diagramScene";
import { calm, Stage } from "./lib/stage";
import { waitsOf, type Task } from "./lib/swarm";
import { DocWriter, type Run } from "./lib/docWriter";
import { filesOf } from "./lib/icons";
import {
  changeKanban,
  createKanban,
  deleteKanban,
  loadKanban,
} from "./lib/kanban";
import {
  drawingBetween,
  groupsOf,
  isUnnamed,
  kanbanBack,
  nameFor,
  noDrawing,
  stepDrawing,
  type Drawing,
} from "./lib/live";
import { applyCut } from "./lib/photoLayers";

const nothing: Proposal = {
  ...noDrawing,
  kanban: [],
  kanbans: [],
  documento: "",
};

/** What Otto did in one request, and the way back. */
export interface Done {
  id: string;
  words: string;
  drawings: Drawing[];
  kanban: { kanban: string; edits: KanbanEdit[] }[];
  kanbans: string[];
  runs: Run[];
  title?: string;
  undone?: boolean;
}
type Job = {
  done: Done;
  last: Proposal;
  next: Proposal;
  shown: Set<"documento" | "quadro">;
};

const boxOf = (elements: readonly ExcalidrawElement[]) => {
  const [left, top, right, bottom] = getCommonBounds(elements);
  return { left, top, right, bottom };
};
const inView = (
  api: ExcalidrawImperativeAPI,
  box: ReturnType<typeof boxOf>,
) => {
  const { scrollX, scrollY, width, height, zoom } = api.getAppState();
  return (
    box.left > -scrollX &&
    box.top > -scrollY + 60 / zoom.value &&
    box.right < -scrollX + width / zoom.value &&
    box.bottom < -scrollY + (height - 60) / zoom.value
  );
};
/** The camera got there: a hand that starts before would be dragged along. */
async function settled(api: ExcalidrawImperativeAPI) {
  if (calm() || document.hidden) return;
  const read = () => {
    const { scrollX, scrollY, zoom } = api.getAppState();
    return `${scrollX} ${scrollY} ${zoom.value}`;
  };
  const end = Date.now() + 900;
  let last = "";
  for (let same = 0; same < 3 && Date.now() < end;) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const now = read();
    same = now === last ? same + 1 : 0;
    last = now;
  }
}
/** What the outlines cover, when they already say where they go. */
function placeOf(sketch: Sketch[]) {
  const spots = sketch.flatMap(({ x, y, largura, altura, tamanho }) =>
    x === undefined || y === undefined
      ? []
      : [
          {
            left: x,
            top: y,
            right: x + (largura ?? tamanho ?? 120),
            bottom: y + (altura ?? tamanho ?? 30),
          },
        ],
  );
  return (
    spots.length > 0 && {
      last: spots.at(-1)!,
      left: Math.min(...spots.map((spot) => spot.left)),
      top: Math.min(...spots.map((spot) => spot.top)),
      right: Math.max(...spots.map((spot) => spot.right)),
      bottom: Math.max(...spots.map((spot) => spot.bottom)),
    }
  );
}

/**
 * Puts Otto's work on the board, on the Kanban and in the document while he
 * does it. What someone changes meanwhile stays theirs.
 */
export function useLive({
  api,
  board,
  title,
  fast,
  show,
  rename,
}: {
  api: ExcalidrawImperativeAPI | null;
  board: string;
  title: string;
  /** Several hands at the same time. */
  fast: boolean;
  /** Opens the part of the screen where the work appears. */
  show: (part: "documento" | "quadro") => void;
  rename?: (title: string) => void;
}) {
  /** The outline of what Otto is about to draw; null while he rests. */
  const [sketch, setSketch] = useState<Sketch[] | null>(null);
  const [stage] = useState(() => new Stage());
  const [writer, setWriter] = useState<DocWriter | null>(null);
  const [done, setDone] = useState<Done[]>([]);
  /** Just finished: the way back stays at hand for a moment. */
  const [recent, setRecent] = useState("");
  const jobs = useRef(new Map<string, Job>());
  const line = useRef<Promise<void>>(Promise.resolve());
  const touched = useRef(0);
  const writing = useRef<DocWriter | null>(null);
  const memory = `drawly-ia-feito:${board}`;
  const latest = useRef({ title, fast, show, rename });
  useEffect(() => {
    latest.current = { title, fast, show, rename };
  });
  useEffect(() => {
    let alive = true;
    void load<Done[]>(memory)
      .then((kept) => alive && kept && setDone(kept))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [memory]);
  // Whoever is moving the board keeps the camera.
  useEffect(() => {
    const touch = (event: Event) => {
      if ((event.target as Element).closest?.(".editor-canvas"))
        touched.current = Date.now();
    };
    window.addEventListener("wheel", touch, { passive: true, capture: true });
    window.addEventListener("pointerdown", touch, true);
    return () => {
      window.removeEventListener("wheel", touch, true);
      window.removeEventListener("pointerdown", touch, true);
    };
  }, []);
  const remember = useCallback(
    (change: (list: Done[]) => Done[]) =>
      setDone((list) => {
        const next = change(list).slice(-20);
        void store(memory, next).catch(() => undefined);
        return next;
      }),
    [memory],
  );

  const draw = useCallback(
    async (step: Drawing, all: Proposal) => {
      if (!api) return;
      const visible = step.mudar.filter(
        ({ antes, elemento }) =>
          (
            [
              "x",
              "y",
              "width",
              "height",
              "strokeColor",
              "backgroundColor",
            ] as const
          ).some((key) => antes[key] !== elemento[key]) ||
          (antes.type === "text" &&
            elemento.type === "text" &&
            antes.text !== elemento.text),
      );
      const quiet = step.mudar.filter((change) => !visible.includes(change));
      const enter = (part: Partial<Drawing>, undo: "step" | "later") =>
        putElements(
          api,
          mergeProposal(
            api.getSceneElementsIncludingDeleted(),
            { ...noDrawing, ...part },
            step.adicionar,
          ),
          { undo, below: all.fundo },
        );
      const gone = groupsOf(step.apagados!);
      const moved = groupsOf(visible.map((change) => change.elemento));
      // The title opens the page, and then what goes behind everything.
      const rank = (group: ExcalidrawElement[]) =>
        group.some((item) => item.type === "text" && item.fontSize >= 36)
          ? 0
          : group.some((item) => all.fundo?.includes(item.id))
            ? 1
            : 2;
      const made = groupsOf(step.adicionar).toSorted(
        (a, b) => rank(a) - rank(b),
      );
      if (!gone.length && !moved.length && !made.length && !quiet.length)
        return;
      const before = new Map(visible.map((item) => [item.elemento.id, item]));
      const waits = waitsOf([...gone, ...moved, ...made]);
      const tasks: Task[] = [
        ...gone.map((elements) => ({
          elements,
          way: "erase" as const,
          commit: () =>
            enter(
              { apagar: elements.map(({ id }) => id), apagados: elements },
              "later",
            ),
        })),
        ...moved.map((elements) => ({
          elements,
          way: "move" as const,
          from: elements.map(({ id }) => before.get(id)!.antes),
          commit: () =>
            enter(
              { mudar: elements.map(({ id }) => before.get(id)!) },
              "later",
            ),
        })),
        ...made.map((elements) => ({
          elements,
          way: "draw" as const,
          commit: () => enter({ adicionar: elements }, "later"),
        })),
      ].map((task, index) => ({ ...task, after: waits[index] }));
      const pictures = await filesOf(step.adicionar);
      api.addFiles(pictures);
      const seen = [
        ...step.apagados!,
        ...visible.map((change) => change.elemento),
        ...step.adicionar,
      ];
      if (
        seen.length &&
        !inView(api, boxOf(seen)) &&
        Date.now() - touched.current > 4000
      ) {
        showElements(api, [
          ...all.adicionar,
          ...all.mudar.map((change) => change.elemento),
          ...seen,
        ]);
        await settled(api);
      }
      await stage.perform(tasks, {
        fast: latest.current.fast,
        files: [...Object.values(api.getFiles()), ...pictures],
        enter: (drawn) =>
          enter({ adicionar: drawn.flatMap((task) => task.elements) }, "later"),
      });
      // Links come after both ends exist, and close everything as one step.
      enter({ mudar: quiet }, "step");
    },
    [api, stage],
  );

  const advance = useCallback(
    async (job: Job, final: boolean) => {
      const { last, next, done } = job;
      if (!api || last === next) return;
      // The parts that can fail go first; trying again repeats nothing.
      for (const kanban of next.kanbans.slice(last.kanbans.length)) {
        const made = await createKanban(
          kanban.titulo,
          { quadro: board },
          kanban.colunas,
          kanban.id,
        );
        const before = api.getSceneElements();
        if (!before.some((item) => item.customData?.kanban === made.id))
          placeKanban(api, made.id);
        const placed = drawingBetween(before, api.getSceneElements());
        done.drawings.push(placed);
        done.kanbans.push(made.id);
        if (placed.adicionar.length) {
          const { right, bottom } = boxOf(placed.adicionar);
          stage.point({ x: right, y: bottom });
        }
        job.last = { ...job.last, kanbans: [...job.last.kanbans, kanban] };
      }
      for (const item of next.kanban.slice(last.kanban.length)) {
        const kanban = await loadKanban(item.kanban);
        if (kanban) {
          await changeKanban(kanban.id, kanbanChange(item.mudancas));
          done.kanban.push({
            kanban: kanban.id,
            edits: kanbanBack(kanban.conteudo.colunas, item.mudancas),
          });
        }
        job.last = { ...job.last, kanban: [...job.last.kanban, item] };
      }
      await draw(stepDrawing(last, next), next);
      if (final && next.camadas) {
        const before = api.getSceneElements();
        await applyCut(api, next.camadas);
        done.drawings.push(drawingBetween(before, api.getSceneElements()));
      }
      job.last = next;
      done.drawings[0] = {
        adicionar: next.adicionar,
        mudar: next.mudar,
        apagar: next.apagar,
        apagados: next.apagados,
      };
    },
    [api, board, draw, stage],
  );

  /** One more part of the work arrived. */
  const play = useCallback(
    (id: string, proposal: Proposal, final = false, seen = false) => {
      if (!api) return line.current;
      const old = jobs.current.get(id);
      if (
        old &&
        old.next.versao === proposal.versao &&
        proposal.versao &&
        !final
      )
        return line.current;
      const scene = api.getSceneElements();
      const next = {
        ...proposal,
        // Nobody's work stays without a name.
        titulo:
          proposal.titulo ??
          (final && isUnnamed(latest.current.title)
            ? nameFor(proposal)
            : undefined),
        apagados:
          proposal.apagados ??
          scene.filter((element) => proposal.apagar.includes(element.id)),
      };
      const job: Job = old ?? {
        done: {
          id,
          words: "",
          drawings: [noDrawing],
          kanban: [],
          kanbans: [],
          runs: [],
        },
        last: nothing,
        next,
        shown: new Set(),
      };
      jobs.current.set(id, job);
      job.next = next;
      job.done.words = describe(
        next,
        new Map([
          ...next.apagados.map((item) => [item.id, item] as const),
          ...next.mudar.map(({ antes }) => [antes.id, antes] as const),
        ]),
      );
      const open = (part: "documento" | "quadro") => {
        if (job.shown.has(part)) return;
        job.shown.add(part);
        latest.current.show(part);
      };
      if (next.titulo && next.titulo !== job.last.titulo) {
        job.done.title ??= latest.current.title;
        latest.current.rename?.(next.titulo);
      }
      if (next.documento || next.blocos?.length || job.done.runs.length) {
        open("documento");
        const { runs } = job.done;
        if (writing.current?.runs !== runs) {
          writing.current = new DocWriter(runs);
          setWriter(writing.current);
        }
        writing.current.write(id, next);
      }
      const drawn = [next.adicionar, next.mudar, next.apagar, next.kanbans];
      if (next.mao || next.camadas || drawn.some((list) => list.length))
        open("quadro");
      if (next.mao) {
        const sketch = next.mao.esboco;
        const place = placeOf(sketch);
        setSketch(sketch);
        if (place) {
          const { right, bottom } = place.last;
          stage.point({ x: right, y: bottom });
          if (!inView(api, place) && Date.now() - touched.current > 4000)
            api.setViewport({
              target: {
                x: place.left,
                y: place.top,
                width: place.right - place.left,
                height: place.bottom - place.top,
              },
              fit: "scale-down",
              animation: !calm(),
              offsets: { top: 124, bottom: 80, left: 40, right: 40 },
            });
        } else if (!sketch.length) stage.rest(freeSpot(scene));
      } else setSketch((old) => old && []);
      // What was already seen in the preview enters at once.
      line.current = line.current
        .catch(() => undefined)
        .then(() => {
          const work = advance(job, final);
          return seen ? stage.rush(work).then(() => work) : work;
        })
        .catch((cause: unknown) => {
          setSketch(null);
          void stage.leave();
          throw cause;
        });
      line.current.catch(() => undefined);
      return line.current;
    },
    [api, advance, stage],
  );
  /** Everything arrived: waits for the last piece and keeps the way back. */
  const finish = useCallback(
    async (id: string) => {
      const job = jobs.current.get(id);
      if (!job) return;
      // Stopped in the middle: what already arrived does not make anyone wait.
      await stage.rush(line.current);
      if (job.done.runs.length) {
        latest.current.show("documento");
        await writing.current?.finish();
      }
      // The outlines may have framed more than what stayed.
      const made = new Set(
        job.last.adicionar
          .map((element) => element.id)
          .concat(job.last.mudar.map(({ elemento }) => elemento.id)),
      );
      const stayed = api?.getSceneElements().filter(({ id }) => made.has(id));
      if (api && stayed?.length && Date.now() - touched.current > 4000)
        showElements(api, stayed);
      jobs.current.delete(id);
      setSketch(null);
      await stage.leave();
      setWriter(null);
      if (!job.done.words) return;
      remember((list) => [...list, job.done]);
      setRecent(id);
      setTimeout(() => setRecent((now) => (now === id ? "" : now)), 10_000);
    },
    [api, remember, stage],
  );
  const undo = useCallback(
    async (id: string) => {
      const item = done.find((other) => other.id === id);
      if (!api || !item || item.undone) return;
      for (const { kanban, edits } of item.kanban.toReversed())
        if (await loadKanban(kanban))
          await changeKanban(kanban, kanbanChange(edits));
      const elements = item.drawings
        .toReversed()
        .flatMap((drawing) =>
          mergeProposal(
            api.getSceneElementsIncludingDeleted(),
            stepDrawing(drawing, noDrawing),
          ),
        );
      if (elements.length) putElements(api, elements);
      for (const kanban of item.kanbans)
        await deleteKanban(kanban).catch(() => undefined);
      if (item.title) latest.current.rename?.(item.title);
      if (item.runs.length) {
        latest.current.show("documento");
        const back = new DocWriter(item.runs);
        setWriter(back);
        await back.undo();
        setWriter(null);
      }
      remember((list) =>
        list.map((other) =>
          other.id === id ? { ...other, undone: true } : other,
        ),
      );
    },
    [api, done, remember],
  );
  return { stage, sketch, writer, done, recent, play, finish, undo };
}
