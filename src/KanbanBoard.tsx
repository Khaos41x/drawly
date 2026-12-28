import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlignLeft,
  ArrowLeft,
  ArrowRight,
  CopyPlus,
  Frame,
  LoaderCircle,
  MoreHorizontal,
  PanelTop,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { ActionMenu, openMenuHere } from "./ActionMenu";
import { Avatar } from "./Avatar";
import { CardDialog } from "./CardDialog";
import {
  addCard,
  addColumn,
  moveCard,
  moveColumn,
  removeCard,
  removeColumn,
  renameColumn,
  useKanban,
  type Card,
  type Change,
  type Column,
} from "./lib/kanban";
import { colorOf } from "./lib/people";
import { fold } from "./lib/search";

export type Person = { id: string; nome: string };
export type BoardLink = { id: string; titulo: string };

const daysTo = (date: string) =>
  Math.round(
    (new Date(`${date}T00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) /
      86_400_000,
  );
function dueLabel(date: string) {
  const days = daysTo(date);
  if (days === 0) return "hoje";
  if (days === 1) return "amanhã";
  if (days === -1) return "ontem";
  return new Date(`${date}T00:00`).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "short",
  });
}

/**
 * Carries a copy of `source` under the pointer. Near an edge the board rolls,
 * and `over` hears where the pointer is, even when only the board moved.
 */
function carry(
  event: React.PointerEvent<HTMLElement>,
  source: HTMLElement,
  board: HTMLElement,
  over: (x: number, y: number) => void,
  end: (dropped: boolean, moved: boolean) => void,
) {
  const bounds = source.getBoundingClientRect();
  const start = { x: event.clientX, y: event.clientY };
  const at = { ...start };
  const touch = event.pointerType !== "mouse";
  let ghost: HTMLElement | null = null;
  let frame = 0;
  const roll = () => {
    const box = board.getBoundingClientRect();
    const push = (point: number, from: number, to: number) =>
      point < from + 48
        ? -Math.min(14, (from + 48 - point) / 4)
        : point > to - 48
          ? Math.min(14, (point - to + 48) / 4)
          : 0;
    const list = document
      .elementFromPoint(at.x, at.y)
      ?.closest("[data-column]")
      ?.querySelector(".kanban-cards");
    const before = board.scrollLeft + (list?.scrollTop ?? 0);
    board.scrollLeft += push(at.x, box.left, box.right);
    if (list) {
      const area = list.getBoundingClientRect();
      list.scrollTop += push(at.y, area.top, area.bottom);
    }
    if (before !== board.scrollLeft + (list?.scrollTop ?? 0)) over(at.x, at.y);
    frame = requestAnimationFrame(roll);
  };
  const lift = () => {
    ghost = source.cloneNode(true) as HTMLElement;
    ghost.classList.add("ghost");
    // The board may be drawn at another scale inside a canvas.
    Object.assign(ghost.style, {
      width: `${source.offsetWidth}px`,
      height: `${source.offsetHeight}px`,
      left: `${bounds.left}px`,
      top: `${bounds.top}px`,
      scale: String(bounds.width / source.offsetWidth),
    });
    document.body.append(ghost);
    board.classList.add("carrying");
    if (touch) navigator.vibrate?.(8);
    over(at.x, at.y);
    frame = requestAnimationFrame(roll);
  };
  const hold = touch ? setTimeout(lift, 260) : undefined;
  const move = (next: PointerEvent) => {
    at.x = next.clientX;
    at.y = next.clientY;
    const dx = at.x - start.x;
    const dy = at.y - start.y;
    if (!ghost) {
      if (Math.hypot(dx, dy) < 5) return;
      if (touch) return stop(false);
      lift();
    }
    next.preventDefault();
    ghost!.style.translate = `${dx}px ${dy}px`;
    over(at.x, at.y);
  };
  const stop = (dropped: boolean) => {
    clearTimeout(hold);
    cancelAnimationFrame(frame);
    ghost?.remove();
    board.classList.remove("carrying");
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", drop);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("keydown", escape, true);
    source.removeEventListener("touchmove", still);
    end(dropped && !!ghost, !!ghost);
  };
  const drop = () => stop(true);
  const cancel = () => stop(false);
  const escape = (key: KeyboardEvent) => {
    if (key.key !== "Escape" || !ghost) return;
    key.stopPropagation();
    stop(false);
  };
  // Once lifted, the finger moves the card and not the page.
  const still = (touchEvent: TouchEvent) => {
    if (ghost) touchEvent.preventDefault();
  };
  window.addEventListener("pointermove", move, { passive: false });
  window.addEventListener("pointerup", drop);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("keydown", escape, true);
  source.addEventListener("touchmove", still, { passive: false });
}

/** The same Kanban in its page, in a drawing and in a document. */
export function KanbanBoard({
  id,
  userId,
  people,
  boards = [],
  readOnly,
  only,
  highlight,
  onOpenBoard,
}: {
  id: string;
  userId: string;
  people: Person[];
  boards?: BoardLink[];
  readOnly?: boolean;
  /** Shows only this person's cards. */
  only?: string;
  /** Word being searched. */
  highlight?: string;
  onOpenBoard?: (id: string) => void;
}) {
  const { kanban, loading, error, apply } = useKanban(id);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ column: string; at: number } | null>(
    null,
  );
  const [naming, setNaming] = useState<string | null>(null);
  const [gone, setGone] = useState<{ text: string; back: Change } | null>(null);
  const [target, setTarget] = useState<{
    column: string;
    before: string | null;
    height: number;
    card: string;
  } | null>(null);
  const [lifted, setLifted] = useState<{ id: string; to: number } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setGone(null), 7000);
    return () => clearTimeout(timer);
  }, [gone]);

  if (loading)
    return (
      <div className="kanban-empty">
        <LoaderCircle className="spin" aria-label="Abrindo Kanban" />
      </div>
    );
  if (!kanban)
    return (
      <div className="kanban-empty" role="status">
        {error || "Este Kanban não existe mais, ou você não tem acesso a ele."}
      </div>
    );
  const saved = kanban.conteudo.colunas;
  const lift = lifted && saved.find((column) => column.id === lifted.id);
  const columns = lift
    ? saved.filter((column) => column !== lift).toSpliced(lifted.to, 0, lift)
    : saved;
  const card = columns
    .flatMap((column) => column.cartoes)
    .find((item) => item.id === editing);
  const room = people.map((person) => person.id);
  const faceOf = (person: Person) =>
    person.id === userId ? undefined : colorOf(person.id, room);
  const needle = highlight && fold(highlight);

  const remove = (item: Card, column: Column) => {
    apply(removeCard(item.id));
    setEditing(null);
    setGone({
      text: "Cartão excluído",
      back: addCard(column.id, item, column.cartoes.indexOf(item)),
    });
  };
  const removeWhole = (column: Column, index: number) => {
    apply(removeColumn(column.id));
    if (column.cartoes.length)
      setGone({
        text: `Coluna “${column.nome}” excluída`,
        back: addColumn(column, index),
      });
  };
  const dragCard = (event: React.PointerEvent<HTMLElement>, item: Card) => {
    dragged.current = false;
    if (
      readOnly ||
      event.button ||
      (event.target as Element).closest("button, a")
    )
      return;
    const source = event.currentTarget;
    const height = source.offsetHeight;
    let place: { column: string; before: string | null } | null = null;
    carry(
      event,
      source,
      board.current!,
      (x, y) => {
        const under = document
          .elementFromPoint(x, y)
          ?.closest<HTMLElement>("[data-column]");
        if (!under || !board.current?.contains(under)) return;
        const after = [
          ...under.querySelectorAll<HTMLElement>("[data-card]"),
        ].find((element) => {
          const box = element.getBoundingClientRect();
          return (
            element.dataset.card !== item.id && y < box.top + box.height / 2
          );
        });
        const next = {
          column: under.dataset.column!,
          before: after?.dataset.card ?? null,
        };
        if (next.column === place?.column && next.before === place.before)
          return;
        place = next;
        setTarget({ ...next, height, card: item.id });
      },
      (dropped, moved) => {
        dragged.current = moved;
        if (dropped && place)
          apply(moveCard(item.id, place.column, place.before));
        setTarget(null);
      },
    );
  };
  const dragColumn = (
    event: React.PointerEvent<HTMLElement>,
    column: Column,
  ) => {
    if (
      readOnly ||
      event.button ||
      (event.target as Element).closest("button, input")
    )
      return;
    let to = saved.indexOf(column);
    carry(
      event,
      event.currentTarget.closest<HTMLElement>("[data-column]")!,
      board.current!,
      (x) => {
        const others = [
          ...board.current!.querySelectorAll<HTMLElement>("[data-column]"),
        ].filter((element) => element.dataset.column !== column.id);
        const next = others.filter((element) => {
          const box = element.getBoundingClientRect();
          return x > box.left + box.width / 2;
        }).length;
        to = next;
        setLifted((now) =>
          now?.to === next && now.id === column.id
            ? now
            : { id: column.id, to: next },
        );
      },
      (dropped) => {
        if (dropped) apply(moveColumn(column.id, to));
        setLifted(null);
      },
    );
  };
  const field = (column: Column) => (
    <NewCard
      onAdd={(titulo) => {
        const at = Math.min(adding!.at, column.cartoes.length);
        apply(
          addCard(
            column.id,
            {
              id: crypto.randomUUID(),
              titulo,
              ...(only ? { pessoa: only } : {}),
            },
            at,
          ),
        );
        setAdding({ column: column.id, at: at + 1 });
      }}
      onClose={() => setAdding(null)}
    />
  );

  return (
    <div className="kanban" ref={board}>
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      {columns.map((column, index) => {
        const cards = only
          ? column.cartoes.filter((item) => item.pessoa === only)
          : column.cartoes;
        const here = adding?.column === column.id ? adding.at : -1;
        return (
          <section
            key={column.id}
            className={
              lifted?.id === column.id
                ? "kanban-column lifted"
                : "kanban-column"
            }
            data-column={column.id}
            aria-label={column.nome}
          >
            <header
              onPointerDown={(event) => dragColumn(event, column)}
              onContextMenu={openMenuHere}
            >
              {naming === column.id ? (
                <input
                  autoFocus
                  defaultValue={column.nome}
                  maxLength={60}
                  aria-label="Nome da coluna"
                  onFocus={(event) => event.target.select()}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                    if (event.key === "Escape") setNaming(null);
                  }}
                  onBlur={(event) => {
                    const name = event.target.value.trim();
                    if (name && name !== column.nome)
                      apply(renameColumn(column.id, name));
                    setNaming(null);
                  }}
                />
              ) : (
                <h3
                  className="truncate"
                  title={column.nome}
                  onDoubleClick={() => !readOnly && setNaming(column.id)}
                >
                  {column.nome}
                </h3>
              )}
              <span>{cards.length}</span>
              {!readOnly && (
                <>
                  <ActionMenu
                    className="icon-button"
                    label={`Ações da coluna ${column.nome}`}
                    items={[
                      {
                        icon: Pencil,
                        label: "Renomear",
                        onSelect: () => setNaming(column.id),
                      },
                      ...(index
                        ? [
                            {
                              icon: ArrowLeft,
                              label: "Mover para a esquerda",
                              onSelect: () =>
                                apply(moveColumn(column.id, index - 1)),
                            },
                          ]
                        : []),
                      ...(index < columns.length - 1
                        ? [
                            {
                              icon: ArrowRight,
                              label: "Mover para a direita",
                              onSelect: () =>
                                apply(moveColumn(column.id, index + 1)),
                            },
                          ]
                        : []),
                      {
                        icon: Trash2,
                        label: "Excluir coluna",
                        danger: true,
                        onSelect: () => removeWhole(column, index),
                      },
                    ]}
                  >
                    <MoreHorizontal size={16} aria-hidden="true" />
                  </ActionMenu>
                  <button
                    className="icon-button"
                    aria-label={`Novo item no topo de ${column.nome}`}
                    title="Novo no topo"
                    onClick={() => setAdding({ column: column.id, at: 0 })}
                  >
                    <Plus size={16} aria-hidden="true" />
                  </button>
                </>
              )}
            </header>
            <div className="kanban-cards">
              {here === 0 && cards.length > 0 && field(column)}
              {cards.map((item, position) => {
                const person = people.find((one) => one.id === item.pessoa);
                const link = boards.find((one) => one.id === item.quadro);
                return (
                  <div
                    key={item.id}
                    className="kanban-slot"
                    onContextMenu={openMenuHere}
                  >
                    {target?.column === column.id &&
                      target.before === item.id && (
                        <div
                          className="kanban-gap"
                          style={{ height: target.height }}
                        />
                      )}
                    <article
                      className={[
                        "kanban-card",
                        item.cor,
                        target?.card === item.id && "lifted",
                        needle && fold(item.titulo).includes(needle) && "found",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      data-card={item.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`Abrir cartão ${item.titulo}`}
                      onPointerDown={(event) => dragCard(event, item)}
                      onClick={() => !dragged.current && setEditing(item.id)}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === "Enter") {
                          event.preventDefault();
                          setEditing(item.id);
                        }
                        if (event.key === "Delete" && !readOnly)
                          remove(item, column);
                      }}
                    >
                      <p>{item.titulo}</p>
                      {(item.prazo || link || person || item.descricao) && (
                        <footer>
                          {item.prazo && (
                            <span
                              className={
                                daysTo(item.prazo) <= 0 ? "due now" : "due"
                              }
                            >
                              {dueLabel(item.prazo)}
                            </span>
                          )}
                          {item.descricao && (
                            <AlignLeft
                              size={14}
                              role="img"
                              aria-label="Tem detalhes"
                            />
                          )}
                          {link && (
                            <button
                              className="kanban-link"
                              disabled={!onOpenBoard}
                              onClick={(event) => {
                                event.stopPropagation();
                                onOpenBoard?.(link.id);
                              }}
                            >
                              <Frame size={13} aria-hidden="true" />
                              <span className="truncate">{link.titulo}</span>
                            </button>
                          )}
                          {person && (
                            <Avatar name={person.nome} color={faceOf(person)} />
                          )}
                        </footer>
                      )}
                    </article>
                    {!readOnly && (
                      <span className="kanban-more">
                        <ActionMenu
                          className="icon-button"
                          label={`Ações do cartão ${item.titulo}`}
                          items={[
                            {
                              icon: PanelTop,
                              label: "Abrir",
                              onSelect: () => setEditing(item.id),
                            },
                            ...columns
                              .filter((other) => other !== column)
                              .slice(0, 6)
                              .map((other) => ({
                                icon: ArrowRight,
                                label: `Mover para ${other.nome}`,
                                onSelect: () =>
                                  apply(moveCard(item.id, other.id, null)),
                              })),
                            ...(only
                              ? []
                              : [
                                  {
                                    icon: Plus,
                                    label: "Novo abaixo",
                                    onSelect: () =>
                                      setAdding({
                                        column: column.id,
                                        at: position + 1,
                                      }),
                                  },
                                ]),
                            {
                              icon: CopyPlus,
                              label: "Duplicar",
                              onSelect: () =>
                                apply(
                                  addCard(
                                    column.id,
                                    { ...item, id: crypto.randomUUID() },
                                    column.cartoes.indexOf(item) + 1,
                                  ),
                                ),
                            },
                            {
                              icon: Trash2,
                              label: "Excluir",
                              danger: true,
                              onSelect: () => remove(item, column),
                            },
                          ]}
                        >
                          <MoreHorizontal size={16} aria-hidden="true" />
                        </ActionMenu>
                      </span>
                    )}
                    {here === position + 1 &&
                      position + 1 < cards.length &&
                      field(column)}
                  </div>
                );
              })}
              {target?.column === column.id && !target.before && (
                <div className="kanban-gap" style={{ height: target.height }} />
              )}
              {here >= cards.length && field(column)}
            </div>
            {!readOnly && (
              <button
                className="text-button kanban-add"
                onClick={() =>
                  setAdding({ column: column.id, at: column.cartoes.length })
                }
              >
                <Plus size={16} aria-hidden="true" /> Cartão
              </button>
            )}
          </section>
        );
      })}
      {!readOnly && (
        <button
          className="text-button kanban-new-column"
          onClick={() => {
            const column = {
              id: crypto.randomUUID(),
              nome: "Nova coluna",
              cartoes: [],
            };
            apply(addColumn(column));
            setNaming(column.id);
          }}
        >
          <Plus size={16} aria-hidden="true" />
          Coluna
        </button>
      )}
      {card && (
        <CardDialog
          key={card.id}
          card={card}
          columns={columns}
          people={people}
          boards={boards}
          readOnly={readOnly}
          faceOf={faceOf}
          onChange={apply}
          onDelete={() =>
            remove(
              card,
              columns.find((column) => column.cartoes.includes(card))!,
            )
          }
          onClose={() => setEditing(null)}
        />
      )}
      {gone &&
        createPortal(
          <div className="snack" role="status">
            {gone.text}
            <button
              onClick={() => {
                apply(gone.back);
                setGone(null);
              }}
            >
              Desfazer
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}

function NewCard({
  onAdd,
  onClose,
}: {
  onAdd: (title: string) => void;
  onClose: () => void;
}) {
  const send = (field: HTMLTextAreaElement) => {
    const title = field.value.trim();
    if (title) onAdd(title.slice(0, 300));
    field.value = "";
    return !!title;
  };
  return (
    <textarea
      autoFocus
      rows={1}
      className="kanban-field"
      placeholder="O que precisa ser feito?"
      aria-label="Título do novo cartão"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          if (!send(event.currentTarget)) onClose();
        }
      }}
      onBlur={(event) => {
        send(event.currentTarget);
        onClose();
      }}
    />
  );
}
