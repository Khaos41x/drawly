import { useEffect, useMemo, useRef, useState } from "react";
import { exportScene, getCommonBounds } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { AI_NAME, describe, seen, type AiRequest } from "./lib/ai";
import { filesOf } from "./lib/icons";
import { showElements } from "./lib/diagramScene";
import { groupsOf } from "./lib/live";
import { Stage } from "./lib/stage";
import { waitsOf } from "./lib/swarm";
import { StageView } from "./LiveLayer";
import { useView } from "./useView";
import type { Ai } from "./useAi";
import { useStudio, type Studio } from "./studioContext";

type Shown = Parameters<typeof exportScene>[0]["data"]["elements"];
const padding = 12;
/** An idea that has been waiting for long is not drawn again. */
const fresh = 10 * 60_000;
/** What was already drawn in this tab, by request. */
const drawn = new Map<string, Set<string>>();

const piecesOf = (api: Studio["api"]) =>
  new Map(
    (api?.getSceneElements() ?? []).map((element) => [element.id, element]),
  );

/** The proposal floats dashed over the board; nothing is saved until it stays. */
export function ProposalLayer({
  waiting: request,
  still = false,
  fast = false,
}: {
  waiting: AiRequest | null;
  /** Someone else is moving the camera. */
  still?: boolean;
  /** Several hands at the same time. */
  fast?: boolean;
}) {
  return request?.proposta ? (
    <Proposed key={request.id} request={request} still={still} fast={fast} />
  ) : null;
}

function Proposed({
  request,
  still,
  fast,
}: {
  request: AiRequest;
  still: boolean;
  fast: boolean;
}) {
  const { api, theme } = useStudio();
  const proposal = request.proposta!;
  const view = useView(api);
  const holder = useRef<HTMLDivElement>(null);
  const [stage] = useState(
    () => new Stage(request.id === "github" ? "GitHub" : undefined),
  );
  const [box, setBox] = useState<number[] | null>(null);
  const line = useRef<Promise<void>>(Promise.resolve());
  const how = useRef({ fast, still });
  useEffect(() => {
    how.current = { fast, still };
  });
  const [current, setCurrent] = useState(() => piecesOf(api));
  // A page that opens with an idea waiting gets here before its drawing.
  useEffect(() => {
    if (!api || current.size) return;
    return api.onChange(() => {
      const loaded = piecesOf(api);
      if (loaded.size) setCurrent(loaded);
    });
  }, [api, current]);
  const photo = proposal.camadas && current.get(proposal.camadas.foto);
  const changed = useMemo(
    () =>
      proposal.mudar.filter((item) => {
        const now = current.get(item.elemento.id);
        return now && seen(item, now);
      }),
    [proposal, current],
  );
  useEffect(() => {
    if (!api) return;
    const moved = new Set(changed.map((item) => item.elemento.id));
    const pieces = [
      // The new box would cover the words that stay the same inside it.
      ...changed.flatMap(({ elemento }) => [
        elemento,
        ...(elemento.boundElements ?? []).flatMap(({ id }) => {
          const label = current.get(id);
          return label?.type === "text" && !moved.has(id) ? [label] : [];
        }),
      ]),
      ...proposal.adicionar,
    ].map((element) => ({
      ...element,
      ...(element.type === "text" || element.type === "image"
        ? {}
        : { strokeColor: "#2b6cff", strokeStyle: "dashed" }),
    })) as ExcalidrawElement[];
    let alive = true;
    const known = drawn.get(request.id) ?? new Set<string>();
    const watched =
      drawn.has(request.id) ||
      Date.now() - Date.parse(request.criado_em) < fresh;
    drawn.set(request.id, known);
    const paint = async () => {
      if (!alive) return;
      const files = [
        ...Object.values(api.getFiles()),
        ...(await filesOf(pieces)),
      ];
      const shown = async (elements: ExcalidrawElement[]) => {
        if (!elements.length) return holder.current?.replaceChildren();
        const [left, top] = getCommonBounds(elements);
        const svg = await exportScene({
          type: "svg",
          data: {
            elements: elements as unknown as Shown,
            files: Object.fromEntries(files.map((file) => [file.id, file])),
          },
          config: { canvasBackgroundColor: false, theme, padding },
        });
        if (!alive) return;
        holder.current?.replaceChildren(svg);
        setBox([left, top]);
      };
      const [left, top, right, bottom] = getCommonBounds(pieces);
      const { scrollX, scrollY, width, height, zoom } = api.getAppState();
      // Clear of the toolbar on top and of the answer at the bottom.
      const visible =
        left > -scrollX + 20 / zoom.value &&
        top > -scrollY + 100 / zoom.value &&
        right < -scrollX + (width - 20) / zoom.value &&
        bottom < -scrollY + (height - 140) / zoom.value;
      const camera = !visible && !how.current.still;
      if (camera) showElements(api, pieces);
      const entering = groupsOf(
        pieces.filter((element) => !known.has(element.id)),
      );
      const waits = waitsOf(entering);
      await shown(pieces.filter((element) => known.has(element.id)));
      if (camera && watched)
        await new Promise((resolve) => setTimeout(resolve, 350));
      if (!alive) return;
      if (watched)
        await stage.perform(
          entering.map((elements, index) => ({
            elements,
            way: "draw" as const,
            after: waits[index],
            commit: () => elements.forEach(({ id }) => known.add(id)),
          })),
          { fast: how.current.fast, files, keep: true },
        );
      else pieces.forEach(({ id }) => known.add(id));
      if (!alive) return;
      await shown(pieces);
      stage.clear();
      stage.point({ x: right, y: bottom });
    };
    if (pieces.length)
      line.current = line.current.then(paint).catch(() => undefined);
    // The old version hides under the new one; what would leave steps back.
    api.setElementRenderOverrides(
      new Map<string, { opacity: number }>([
        ...proposal.apagar.map((id) => [id, { opacity: 18 }] as const),
        ...changed.map((item) => [item.elemento.id, { opacity: 0 }] as const),
      ]),
    );
    return () => {
      alive = false;
      api.setElementRenderOverrides(null);
    };
  }, [api, theme, proposal, changed, current, stage, request]);
  return (
    <div className="proposal-layer" aria-hidden="true">
      <div
        ref={holder}
        className="proposal-drawing"
        style={
          box
            ? {
                transform: `translate(${(box[0] - padding + view.x) * view.zoom}px, ${(box[1] - padding + view.y) * view.zoom}px) scale(${view.zoom})`,
              }
            : { visibility: "hidden" }
        }
      />
      {photo && (
        <svg
          className="proposal-cut"
          viewBox={`0 0 ${photo.width} ${photo.height}`}
          style={{
            width: photo.width,
            height: photo.height,
            transform: `translate(${(photo.x + view.x) * view.zoom}px, ${(photo.y + view.y) * view.zoom}px) scale(${view.zoom}) rotate(${photo.angle}rad)`,
          }}
        >
          {proposal.camadas!.objetos.map(({ nome, contorno }) => (
            <polygon
              key={nome}
              points={contorno
                .map(([x, y]) => `${x * photo.width},${y * photo.height}`)
                .join(" ")}
            />
          ))}
        </svg>
      )}
      <StageView stage={stage} />
    </div>
  );
}

/** For a moment, the way back is one click away. */
function DoneBar({ ai }: { ai: Ai }) {
  const fresh = ai.done.find((item) => item.id === ai.recent && !item.undone);
  if (!fresh) return null;
  return (
    <div className="proposal-bar" role="status">
      <p>
        {AI_NAME} {fresh.words}
      </p>
      <button className="secondary" onClick={() => void ai.undo(fresh.id)}>
        Desfazer
      </button>
    </div>
  );
}

export function ProposalBar({ ai }: { ai: Ai }) {
  const { api } = useStudio();
  const request = ai.waiting;
  const words = useMemo(
    () => (request?.proposta ? describe(request.proposta, piecesOf(api)) : ""),
    [request, api],
  );
  if (!request) return <DoneBar ai={ai} />;
  return (
    <div className="proposal-bar" role="status">
      <p>
        {AI_NAME}{" "}
        {words
          .split(/(\d+ [^\s,]+)/)
          .map((part, index) =>
            index % 2 ? <strong key={index}>{part}</strong> : part,
          )}
      </p>
      <button
        className="secondary"
        disabled={ai.deciding}
        onClick={() => void ai.decide(request, false)}
      >
        Desfazer
      </button>
      <button
        disabled={ai.deciding}
        onClick={() => void ai.decide(request, true)}
      >
        Manter
      </button>
    </div>
  );
}
