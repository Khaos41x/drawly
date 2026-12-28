import { useEffect, useRef, useState } from "react";
import { BlockNoteSchema, defaultBlockSpecs } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";
import { exportScene } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import { ArrowUpRight } from "lucide-react";
import { KanbanBoard } from "./KanbanBoard";
import { createKanban } from "./lib/kanban";
import { buildDiagram, putDiagram, showElements } from "./lib/diagramScene";
import { friendlyError } from "./lib/supabase";
import { useStudio } from "./studioContext";

type Shown = Parameters<typeof exportScene>[0]["data"]["elements"];
function Drawing({
  elements,
  files,
  label,
}: {
  elements: readonly ExcalidrawElement[];
  files: BinaryFiles;
  label: string;
}) {
  const { theme } = useStudio();
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    const shown = elements.filter((element) => !element.isDeleted);
    if (!shown.length) {
      holder.current?.replaceChildren();
      return;
    }
    void exportScene({
      type: "svg",
      data: { elements: shown as Shown, files },
      config: { canvasBackgroundColor: false, theme, padding: 16 },
    }).then((svg) => {
      if (!alive) return;
      svg.removeAttribute("height");
      const width = Number(svg.viewBox.baseVal.width);
      svg.setAttribute("width", "100%");
      svg.style.maxWidth = `${width}px`;
      holder.current?.replaceChildren(svg);
    });
    return () => {
      alive = false;
    };
  }, [elements, files, theme]);
  return (
    <div className="doc-drawing" role="img" aria-label={label} ref={holder} />
  );
}

const kanban = createReactBlockSpec(
  {
    type: "kanban",
    propSchema: { kanban: { default: "" } },
    content: "none",
  },
  {
    render: function KanbanBlock({ block, editor }) {
      const { board, userId, people, readOnly, onOpenBoard } = useStudio();
      const [error, setError] = useState("");
      const started = useRef(false);
      const id = block.props.kanban;
      useEffect(() => {
        if (id || readOnly || started.current) return;
        started.current = true;
        createKanban(board.titulo, { quadro: board.id })
          .then((created) =>
            editor.updateBlock(block, { props: { kanban: created.id } }),
          )
          .catch((cause: unknown) => setError(friendlyError(cause)));
      }, [id, readOnly, board, editor, block]);
      if (error) return <p className="notice error">{error}</p>;
      return (
        <div className="doc-kanban" contentEditable={false}>
          {id && (
            <KanbanBoard
              id={id}
              userId={userId}
              people={people}
              readOnly={readOnly}
              onOpenBoard={onOpenBoard}
            />
          )}
        </div>
      );
    },
  },
);

const diagrama = createReactBlockSpec(
  {
    type: "diagrama",
    propSchema: { texto: { default: "" } },
    content: "none",
  },
  {
    render: function DiagramBlock({ block, editor }) {
      const { api, readOnly, setMode } = useStudio();
      const text = block.props.texto;
      const [writing, setWriting] = useState(!text);
      const [drawing, setDrawing] = useState<{
        elements: ExcalidrawElement[];
        files: BinaryFiles;
      } | null>(null);
      useEffect(() => {
        let alive = true;
        const timer = setTimeout(
          () =>
            void buildDiagram(text, block.id).then(({ elements, files }) => {
              if (alive)
                setDrawing({
                  elements,
                  files: Object.fromEntries(
                    files.map((file) => [file.id, file]),
                  ),
                });
            }),
          200,
        );
        return () => {
          alive = false;
          clearTimeout(timer);
        };
      }, [text, block.id]);
      return (
        <figure className="doc-figure" contentEditable={false}>
          {drawing && (
            <Drawing {...drawing} label={`Diagrama: ${text.slice(0, 200)}`} />
          )}
          {writing && !readOnly && (
            <textarea
              autoFocus
              rows={Math.max(3, text.split("\n").length)}
              spellCheck={false}
              aria-label="Texto do diagrama"
              placeholder={"Cliente > Site\nSite > API: pedido"}
              value={text}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key !== "Escape" || !text.trim()) return;
                setWriting(false);
                editor.setTextCursorPosition(block);
                editor.focus();
              }}
              onChange={(event) =>
                editor.updateBlock(block, {
                  props: { texto: event.target.value },
                })
              }
            />
          )}
          {!readOnly && (
            <figcaption>
              <button onClick={() => setWriting(!writing)}>
                {writing ? "Pronto" : "Editar texto"}
              </button>
              <button
                disabled={!api || !text.trim()}
                onClick={() => {
                  if (!api) return;
                  setMode("dividido");
                  void putDiagram(api, text, `b${block.id.slice(0, 8)}`, {
                    select: true,
                  }).then((target) => showElements(api, target));
                }}
              >
                Pôr no quadro <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            </figcaption>
          )}
        </figure>
      );
    },
  },
);

/** Selected pieces with everything that belongs to them. */
export function withParts(
  elements: readonly ExcalidrawElement[],
  ids: Set<string>,
) {
  return elements.filter(
    (element) =>
      ids.has(element.id) ||
      (element.type === "text" &&
        !!element.containerId &&
        ids.has(element.containerId)) ||
      (!!element.frameId && ids.has(element.frameId)),
  );
}
const trecho = createReactBlockSpec(
  {
    type: "trecho",
    propSchema: { pecas: { default: "" }, titulo: { default: "" } },
    content: "none",
  },
  {
    render: function ExcerptBlock({ block }) {
      const { api, setMode } = useStudio();
      const [shown, setShown] = useState<{
        elements: ExcalidrawElement[];
        files: BinaryFiles;
        version: number;
      } | null>(null);
      const pieces = block.props.pecas;
      useEffect(() => {
        if (!api) return;
        const ids = new Set(pieces.split(",").filter(Boolean));
        const read = () => {
          const all = api.getSceneElements();
          const elements = ids.size ? withParts(all, ids) : [...all];
          const version = elements.reduce(
            (sum, element) => sum + element.version,
            elements.length,
          );
          setShown((current) =>
            current?.version === version
              ? current
              : {
                  elements: elements as ExcalidrawElement[],
                  files: api.getFiles(),
                  version,
                },
          );
        };
        read();
        let timer: ReturnType<typeof setTimeout>;
        const stop = api.onChange(() => {
          clearTimeout(timer);
          timer = setTimeout(read, 250);
        });
        return () => {
          clearTimeout(timer);
          stop();
        };
      }, [api, pieces]);
      return (
        <figure className="doc-figure" contentEditable={false}>
          {shown?.elements.length ? (
            <Drawing
              elements={shown.elements}
              files={shown.files}
              label={block.props.titulo || "Trecho do quadro"}
            />
          ) : (
            shown && (
              <p className="panel-hint">Este trecho não está mais no quadro.</p>
            )
          )}
          <figcaption>
            <span className="truncate">
              {block.props.titulo || "Trecho do quadro"}
            </span>
            <button
              disabled={!shown?.elements.length}
              onClick={() => {
                if (!api || !shown) return;
                setMode("dividido");
                setTimeout(() => showElements(api, shown.elements), 60);
              }}
            >
              Abrir no quadro <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          </figcaption>
        </figure>
      );
    },
  },
);

// Without video, audio and file: the board's storage only takes images.
const {
  video: _video,
  audio: _audio,
  file: _file,
  ...specs
} = defaultBlockSpecs;
void [_video, _audio, _file];
export const documentSchema = BlockNoteSchema.create({
  blockSpecs: {
    ...specs,
    kanban: kanban(),
    diagrama: diagrama(),
    trecho: trecho(),
  },
});
export type DocumentEditor = typeof documentSchema.BlockNoteEditor;
