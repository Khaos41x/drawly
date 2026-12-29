import { withParts } from "./lib/excerpt";
import { Drawing } from "./Drawing";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { BlockNoteSchema, defaultBlockSpecs } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import { ArrowUpRight } from "lucide-react";
import { KanbanBoard } from "./KanbanBoard";
import type { Excerpt } from "./ExcerptPicker";
import { loadBoard } from "./lib/cloud";
import { createKanban } from "./lib/kanban";
import { buildDiagram, putDiagram, showElements } from "./lib/diagramScene";
import { friendlyError } from "./lib/supabase";
import { useStudio } from "./studioContext";

export type ExcerptBlock = { id: string; props: Excerpt };
/** Opens the window where a block changes the part it shows. */
export const ExcerptContext = createContext<(block: ExcerptBlock) => void>(
  () => {},
);

const kanban = createReactBlockSpec(
  {
    type: "kanban",
    propSchema: { kanban: { default: "" } },
    content: "none",
  },
  {
    render: function KanbanBlock({ block, editor }) {
      const { board, people, readOnly, onOpenBoard } = useStudio();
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
      const { api, readOnly, setMode, theme } = useStudio();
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
            <Drawing
              theme={theme}
              {...drawing}
              label={`Diagrama: ${text.slice(0, 200)}`}
            />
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

const trecho = createReactBlockSpec(
  {
    type: "trecho",
    propSchema: {
      pecas: { default: "" },
      titulo: { default: "" },
      /** Empty is the board this document belongs to. */
      quadro: { default: "" },
    },
    content: "none",
  },
  {
    render: function ExcerptBlock({ block }) {
      const { api, setMode, theme, readOnly, onOpenBoard } = useStudio();
      const change = useContext(ExcerptContext);
      const [error, setError] = useState("");
      const [shown, setShown] = useState<{
        elements: ExcalidrawElement[];
        files: BinaryFiles;
        version: number;
      } | null>(null);
      const { pecas: pieces, quadro: other } = block.props;
      useEffect(() => {
        if (!other) return;
        let alive = true;
        const ids = new Set(pieces.split(",").filter(Boolean));
        loadBoard(other)
          .then(({ snapshot: { scene, files } }) => {
            if (!alive) return;
            setError("");
            setShown({
              elements: ids.size
                ? withParts(scene.elements, ids)
                : [...scene.elements],
              files,
              version: -1,
            });
          })
          .catch(() => {
            if (alive)
              setError("Este quadro foi apagado ou não é aberto para você.");
          });
        return () => {
          alive = false;
        };
      }, [other, pieces]);
      useEffect(() => {
        if (!api || other) return;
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
      }, [api, pieces, other]);
      return (
        <figure className="doc-figure" contentEditable={false}>
          {shown?.elements.length ? (
            <Drawing
              theme={theme}
              elements={shown.elements}
              files={shown.files}
              label={block.props.titulo || "Trecho do quadro"}
            />
          ) : (
            (shown || error) && (
              <p className="panel-hint">
                {error || "Este trecho não está mais no quadro."}
              </p>
            )
          )}
          <figcaption>
            <span className="truncate">
              {block.props.titulo || "Trecho do quadro"}
            </span>
            {!readOnly && <button onClick={() => change(block)}>Trocar</button>}
            <button
              disabled={!shown?.elements.length}
              onClick={() => {
                if (other) return onOpenBoard(other);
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
