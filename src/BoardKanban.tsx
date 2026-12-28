import { useEffect, useState } from "react";
import { convertToExcalidrawElements } from "@excalidraw/excalidraw";
import type {
  ExcalidrawElement,
  ExcalidrawEmbeddableElement,
} from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { Plus, SquareKanban } from "lucide-react";
import { FloatingPanel } from "./FloatingPanel";
import { KanbanBoard } from "./KanbanBoard";
import { CloudError } from "./lib/cloud";
import { freeSpot, putElements, showElements } from "./lib/diagramScene";
import {
  bringKanban,
  createKanban,
  kanbanInfo,
  type KanbanInfo,
} from "./lib/kanban";
import { client, friendlyError } from "./lib/supabase";
import { useStudio } from "./studioContext";

// The element is a native embed; the link says which Kanban it shows.
const address = "https://usedrawly.vercel.app/#kanban=";
export const isKanbanLink = (link: string) =>
  link.startsWith(address) ? true : undefined;
const kanbanOf = (element: ExcalidrawElement) =>
  element.link?.startsWith(address) ? element.link.slice(address.length) : "";

export function renderKanban(element: ExcalidrawEmbeddableElement) {
  const id = kanbanOf(element);
  return id ? <EmbeddedKanban id={id} /> : null;
}
function EmbeddedKanban({ id }: { id: string }) {
  const { userId, people, readOnly, onOpenBoard } = useStudio();
  return (
    <div
      className="canvas-kanban"
      onKeyDown={(event) => event.stopPropagation()}
      onKeyUp={(event) => event.stopPropagation()}
      onPaste={(event) => event.stopPropagation()}
      onCopy={(event) => event.stopPropagation()}
      onCut={(event) => event.stopPropagation()}
    >
      <KanbanBoard
        id={id}
        userId={userId}
        people={people}
        readOnly={readOnly}
        onOpenBoard={onOpenBoard}
      />
    </div>
  );
}

export function placeKanban(api: ExcalidrawImperativeAPI, id: string) {
  const spot = freeSpot(api.getSceneElements());
  const size = { width: 900, height: 560 };
  const elements = convertToExcalidrawElements([
    {
      type: "embeddable",
      link: address + id,
      ...spot,
      ...size,
      strokeColor: "#ced4da",
      strokeWidth: 1,
      roughness: 0,
      roundness: { type: 3, value: 16 },
      customData: { kanban: id },
    } as never,
  ]) as ExcalidrawElement[];
  putElements(api, elements, { select: true });
  showElements(api, elements);
}

/** Creates a Kanban here, or brings one from the library. */
export default function KanbanPicker() {
  const { api, board, userId, setPanel } = useStudio();
  const [kanbans, setKanbans] = useState<KanbanInfo[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void client()
      .from("kanbans")
      .select(kanbanInfo as "*")
      .order("atualizado_em", { ascending: false })
      .then(({ data, error: failure }) => {
        if (!alive) return;
        if (failure) setError(friendlyError(new CloudError(failure)));
        else
          setKanbans(
            (data as unknown as KanbanInfo[]).filter((item) => !item.arquivado),
          );
      });
    return () => {
      alive = false;
    };
  }, []);
  const run = async (work: () => Promise<string>) => {
    if (!api) return;
    setBusy(true);
    try {
      placeKanban(api, await work());
      setPanel(null);
    } catch (cause) {
      setError(friendlyError(cause));
      setBusy(false);
    }
  };
  return (
    <FloatingPanel label="Kanban" onClose={() => setPanel(null)}>
      <button
        className="picker-row strong"
        disabled={busy}
        onClick={() =>
          void run(
            async () =>
              (await createKanban(board.titulo, { quadro: board.id })).id,
          )
        }
      >
        <Plus size={17} aria-hidden="true" />
        Novo Kanban
      </button>
      {error && <p role="alert">{error}</p>}
      {!!kanbans?.length && <h3>Da biblioteca</h3>}
      <div className="picker-list">
        {kanbans?.map((kanban) => (
          <button
            key={kanban.id}
            className="picker-row"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                // A loose Kanban joins the board, so everyone here can see it.
                if (
                  !kanban.quadro_id &&
                  !kanban.pasta_id &&
                  kanban.proprietario_id === userId
                )
                  await bringKanban(kanban.id, board.id);
                return kanban.id;
              })
            }
          >
            <SquareKanban size={17} strokeWidth={1.6} aria-hidden="true" />
            <span className="truncate">{kanban.titulo}</span>
          </button>
        ))}
      </div>
    </FloatingPanel>
  );
}
