import { useEffect, useState } from "react";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { Avatar } from "./Avatar";
import { CommentCard, NewComment } from "./CommentCard";
import type { Anchor, Thread } from "./lib/comments";
import { colorOf } from "./lib/people";
import { useStudio } from "./studioContext";

type BoardAnchor = Extract<Anchor, { x: number }>;
type View = { x: number; y: number; zoom: number };

function pieceAt(elements: readonly ExcalidrawElement[], x: number, y: number) {
  return elements
    .filter(
      (element) =>
        !element.isDeleted &&
        !(element.type === "text" && element.containerId) &&
        x >= element.x &&
        x <= element.x + element.width &&
        y >= element.y &&
        y <= element.y + element.height,
    )
    .sort((a, b) => a.width * a.height - b.width * b.height)[0];
}

/** Conversations pinned to the drawing; they follow the piece they talk about. */
export function CommentLayer({
  threads,
  onChanged,
}: {
  threads: Thread[];
  onChanged: () => void;
}) {
  const studio = useStudio();
  const { api, commenting, openThread, people, userId } = studio;
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 });
  const [, setScene] = useState(0);
  const [draft, setDraft] = useState<BoardAnchor | null>(null);
  useEffect(() => {
    if (!api) return;
    const read = () => {
      const { scrollX, scrollY, zoom } = api.getAppState();
      setView({ x: scrollX, y: scrollY, zoom: zoom.value });
    };
    read();
    let frame = 0;
    const follow = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    };
    const stopScroll = api.onScrollChange(follow);
    const stopSize = api.onStateChange(["width", "height"], follow);
    let version = -1;
    const stopChange = api.onChange((elements) => {
      const next = elements.reduce((sum, element) => sum + element.version, 0);
      if (next === version) return;
      version = next;
      setScene(next);
    });
    return () => {
      cancelAnimationFrame(frame);
      stopScroll();
      stopSize();
      stopChange();
    };
  }, [api]);
  if (!api) return null;
  const pieces = new Map(
    api.getSceneElements().map((element) => [element.id, element]),
  );
  const place = (anchor: BoardAnchor) => {
    const piece = anchor.elemento ? pieces.get(anchor.elemento) : undefined;
    const x = piece ? piece.x + (anchor.dx ?? 0) : anchor.x;
    const y = piece ? piece.y + (anchor.dy ?? 0) : anchor.y;
    return {
      left: (x + view.x) * view.zoom,
      top: (y + view.y) * view.zoom,
    };
  };
  const pinned = threads.filter(
    (thread) =>
      thread.ancora &&
      "x" in thread.ancora &&
      (!thread.resolvido_em || thread.id === openThread),
  );
  const room = people.map((person) => person.id);
  const { width, height } = api.getAppState();
  return (
    <div className="comment-layer">
      {commenting && (
        <div
          className="comment-catcher"
          onPointerDown={(event) => {
            event.preventDefault();
            const bounds = event.currentTarget.getBoundingClientRect();
            const x = (event.clientX - bounds.left) / view.zoom - view.x;
            const y = (event.clientY - bounds.top) / view.zoom - view.y;
            const piece = pieceAt(api.getSceneElements(), x, y);
            setDraft({
              x,
              y,
              ...(piece
                ? { elemento: piece.id, dx: x - piece.x, dy: y - piece.y }
                : {}),
            });
            studio.setCommenting(false);
          }}
        >
          <p>Toque onde quer comentar</p>
        </div>
      )}
      {pinned.map((thread) => {
        const spot = place(thread.ancora as BoardAnchor);
        // Far away conversations wait outside the page.
        if (
          spot.left < -400 ||
          spot.top < -400 ||
          spot.left > width + 60 ||
          spot.top > height + 60
        )
          return null;
        const open = openThread === thread.id;
        const mine = thread.autor_id === userId;
        const color = mine ? undefined : colorOf(thread.autor_id, room);
        return (
          <div
            key={thread.id}
            className={open ? "comment-pin open" : "comment-pin"}
            style={spot}
          >
            {open ? (
              <div
                className={
                  spot.left > width - 320 ? "comment-pop left" : "comment-pop"
                }
                onPointerDown={() => studio.setOpenThread(thread.id)}
              >
                <CommentCard thread={thread} onChanged={onChanged} />
              </div>
            ) : (
              <button
                className="comment-drop"
                style={{ background: color }}
                aria-label={`Conversa de ${thread.autor}`}
                onClick={() => studio.setOpenThread(thread.id)}
              >
                <Avatar name={thread.autor} color={color} />
                {thread.respostas.length > 0 && (
                  <span>{thread.respostas.length + 1}</span>
                )}
                {(thread.novo ||
                  thread.respostas.some((item) => item.novo)) && (
                  <i className="new-dot" />
                )}
              </button>
            )}
          </div>
        );
      })}
      {draft && (
        <div className="comment-pin open" style={place(draft)}>
          <div className="comment-pop">
            <NewComment
              anchor={draft}
              onDone={(id) => {
                setDraft(null);
                if (!id) return;
                studio.setOpenThread(id);
                onChanged();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
