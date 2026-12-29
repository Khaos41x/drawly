import { useEffect, useRef, useState } from "react";
import { getCommonBounds } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import { LoaderCircle, Search } from "lucide-react";
import { Dialog } from "./Dialog";
import { Drawing } from "./Drawing";
import { listTitles, loadBoard } from "./lib/cloud";
import { withParts } from "./lib/excerpt";
import { fold } from "./lib/search";
import { friendlyError } from "./lib/supabase";
import { useStudio } from "./studioContext";

export type Excerpt = { quadro: string; pecas: string; titulo: string };
type Scene = { elements: readonly ExcalidrawElement[]; files: BinaryFiles };
type Box = { left: number; top: number; right: number; bottom: number };

/** The same margin the drawing is exported with. */
const PADDING = 16;
const whole = (elements: readonly ExcalidrawElement[]) =>
  elements.filter(
    (element) =>
      !element.isDeleted && !(element.type === "text" && element.containerId),
  );
const boxOf = (elements: readonly ExcalidrawElement[]): Box => {
  const [left, top, right, bottom] = getCommonBounds(elements);
  return { left, top, right, bottom };
};
const touches = (a: Box, b: Box) =>
  a.left <= b.right &&
  a.right >= b.left &&
  a.top <= b.bottom &&
  a.bottom >= b.top;
const inside = (a: Box, b: Box) =>
  a.left >= b.left &&
  a.right <= b.right &&
  a.top >= b.top &&
  a.bottom <= b.bottom;

/** Choose a board, then drag over the part of it that goes in the document. */
export default function ExcerptPicker({
  initial,
  onChoose,
  onClose,
}: {
  initial?: Excerpt;
  onChoose: (excerpt: Excerpt) => void;
  onClose: () => void;
}) {
  const { board, api, theme } = useStudio();
  const [boards, setBoards] = useState([
    { id: board.id, titulo: board.titulo },
  ]);
  const [term, setTerm] = useState("");
  const [current, setCurrent] = useState(initial?.quadro || board.id);
  const [scene, setScene] = useState<Scene | null>(null);
  const [chosen, setChosen] = useState(
    () => new Set(initial?.pecas.split(",").filter(Boolean)),
  );
  const [error, setError] = useState("");
  const [area, setArea] = useState<Box | null>(null);
  const start = useRef<{ x: number; y: number; keep: Set<string> } | null>(
    null,
  );
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listTitles()
      .then((all) =>
        setBoards([
          { id: board.id, titulo: board.titulo },
          ...all.filter((item) => item.id !== board.id),
        ]),
      )
      .catch((cause: unknown) => setError(friendlyError(cause)));
  }, [board.id, board.titulo]);
  useEffect(() => {
    let alive = true;
    const read = async (): Promise<Scene> => {
      if (current === board.id && api)
        return { elements: api.getSceneElements(), files: api.getFiles() };
      const { snapshot } = await loadBoard(current);
      return { elements: snapshot.scene.elements, files: snapshot.files };
    };
    read()
      .then((found) => alive && setScene(found))
      .catch((cause: unknown) => alive && setError(friendlyError(cause)));
    return () => {
      alive = false;
    };
  }, [current, board.id, api]);

  const pieces = scene ? whole(scene.elements) : [];
  const all = pieces.length ? boxOf(pieces) : null;
  const wide = all ? all.right - all.left + 2 * PADDING : 1;
  const tall = all ? all.bottom - all.top + 2 * PADDING : 1;
  const spot = (box: Box): React.CSSProperties => ({
    left: `${((box.left - all!.left + PADDING) / wide) * 100}%`,
    top: `${((box.top - all!.top + PADDING) / tall) * 100}%`,
    width: `${((box.right - box.left) / wide) * 100}%`,
    height: `${((box.bottom - box.top) / tall) * 100}%`,
  });
  const at = (event: React.PointerEvent) => {
    const bounds = sheet.current!.getBoundingClientRect();
    return {
      x:
        ((event.clientX - bounds.left) / bounds.width) * wide +
        all!.left -
        PADDING,
      y:
        ((event.clientY - bounds.top) / bounds.height) * tall +
        all!.top -
        PADDING,
    };
  };
  const pick = (id: string) => {
    if (id === current) return;
    setCurrent(id);
    setScene(null);
    setError("");
    setChosen(new Set());
  };
  const title =
    boards.find((item) => item.id === current)?.titulo ?? board.titulo;
  const use = (ids: Set<string>) => {
    const frame = pieces.find(
      (element) => element.type === "frame" && ids.has(element.id),
    );
    onChoose({
      quadro: current === board.id ? "" : current,
      pecas: [...ids].join(","),
      titulo: (frame?.type === "frame" && frame.name) || title,
    });
  };
  const shown = boards.filter((item) => fold(item.titulo).includes(fold(term)));
  const picked = pieces.filter((element) => chosen.has(element.id));
  return (
    <Dialog
      title="Trecho do quadro"
      className="excerpt-dialog"
      onClose={onClose}
    >
      <div className="excerpt-picker">
        <nav aria-label="Quadros">
          <label className="excerpt-search">
            <Search size={15} aria-hidden="true" />
            <input
              aria-label="Buscar quadro"
              placeholder="Buscar quadro"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
            />
          </label>
          <ul>
            {shown.map((item) => (
              <li key={item.id}>
                <button
                  className="truncate"
                  aria-current={item.id === current}
                  onClick={() => pick(item.id)}
                >
                  {item.titulo}
                  {item.id === board.id && <small>Este</small>}
                </button>
              </li>
            ))}
            {!shown.length && (
              <li className="panel-hint">Nenhum quadro com esse nome.</li>
            )}
          </ul>
        </nav>
        <div className="excerpt-stage">
          {error ? (
            <p role="alert" className="notice error">
              {error}
            </p>
          ) : !scene ? (
            <LoaderCircle className="spin" size={20} aria-label="Abrindo" />
          ) : !all ? (
            <p className="panel-hint">
              Este quadro ainda está vazio. Escolha outro ao lado.
            </p>
          ) : (
            <div
              className="excerpt-sheet"
              ref={sheet}
              style={{
                aspectRatio: `${wide} / ${tall}`,
                maxWidth: `calc(${wide / tall} * min(56dvh, 520px))`,
              }}
              onPointerDown={(event) => {
                if (event.button) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                start.current = {
                  ...at(event),
                  keep: event.shiftKey ? chosen : new Set(),
                };
              }}
              onPointerMove={(event) => {
                if (!start.current) return;
                const { x, y, keep } = start.current;
                const now = at(event);
                const box = {
                  left: Math.min(x, now.x),
                  top: Math.min(y, now.y),
                  right: Math.max(x, now.x),
                  bottom: Math.max(y, now.y),
                };
                // Less than this is a hand that shook during a click.
                if (
                  !area &&
                  Math.max(box.right - box.left, box.bottom - box.top) <
                    wide / 120
                )
                  return;
                setArea(box);
                setChosen(
                  new Set([
                    ...keep,
                    ...pieces
                      .filter((element) =>
                        element.type === "frame"
                          ? inside(boxOf([element]), box)
                          : touches(boxOf([element]), box),
                      )
                      .map((element) => element.id),
                  ]),
                );
              }}
              onPointerUp={(event) => {
                if (!start.current) return;
                start.current = null;
                if (area) return setArea(null);
                const { x, y } = at(event);
                const point = { left: x, right: x, top: y, bottom: y };
                const hit = pieces
                  .filter((element) => touches(boxOf([element]), point))
                  .sort((a, b) => a.width * a.height - b.width * b.height)[0];
                const next = new Set(hit ? chosen : []);
                if (hit && !next.delete(hit.id)) next.add(hit.id);
                setChosen(next);
              }}
              onPointerCancel={() => {
                start.current = null;
                setArea(null);
              }}
            >
              <Drawing
                elements={scene.elements}
                files={scene.files}
                theme={theme}
                label={title}
              />
              {picked.map((element) => (
                <i key={element.id} style={spot(boxOf([element]))} />
              ))}
              {area && <b style={spot(area)} />}
            </div>
          )}
        </div>
      </div>
      <div className="dialog-actions excerpt-actions">
        <small role="status">
          {picked.length
            ? `${picked.length} ${picked.length === 1 ? "peça escolhida" : "peças escolhidas"}`
            : "Arraste sobre o desenho para escolher uma parte"}
        </small>
        <button
          className="secondary"
          disabled={!all}
          onClick={() => use(new Set())}
        >
          Quadro inteiro
        </button>
        <button
          disabled={!picked.length}
          onClick={() =>
            use(
              new Set(
                withParts(scene!.elements, chosen)
                  .filter((element) => chosen.has(element.id))
                  .map((element) => element.id),
              ),
            )
          }
        >
          Usar este trecho
        </button>
      </div>
    </Dialog>
  );
}
