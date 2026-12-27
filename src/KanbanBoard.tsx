import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Frame,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";
import {
  addCard,
  addColumn,
  editCard,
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

export type Person = { id: string; nome: string };
export type BoardLink = { id: string; titulo: string };

function dueLabel(date: string) {
  const due = new Date(`${date}T00:00`);
  const today = new Date().setHours(0, 0, 0, 0);
  const days = Math.round((due.getTime() - today) / 86_400_000);
  if (days === 0) return "hoje";
  if (days === 1) return "amanhã";
  if (days === -1) return "ontem";
  return due.toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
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
  const [adding, setAdding] = useState<{ column: string; at?: number } | null>(
    null,
  );
  const [naming, setNaming] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Column | null>(null);
  const [target, setTarget] = useState<{
    column: string;
    before: string | null;
    height: number;
    card: string;
  } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);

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
  const columns = kanban.conteudo.colunas;
  const card = columns
    .flatMap((column) => column.cartoes)
    .find((item) => item.id === editing);

  const drag = (event: React.PointerEvent<HTMLElement>, item: Card) => {
    if (
      readOnly ||
      event.button ||
      (event.target as Element).closest("button, a")
    )
      return;
    const source = event.currentTarget;
    const bounds = source.getBoundingClientRect();
    const start = { x: event.clientX, y: event.clientY };
    const touch = event.pointerType !== "mouse";
    let ghost: HTMLElement | null = null;
    let place: { column: string; before: string | null } | null = null;
    dragged.current = false;
    const lift = () => {
      dragged.current = true;
      ghost = source.cloneNode(true) as HTMLElement;
      ghost.className += " ghost";
      // The board may be drawn at another scale inside a canvas.
      const scale = bounds.width / source.offsetWidth;
      Object.assign(ghost.style, {
        width: `${source.offsetWidth}px`,
        left: `${bounds.left}px`,
        top: `${bounds.top}px`,
        scale: String(scale),
      });
      document.body.append(ghost);
      navigator.vibrate?.(8);
    };
    const hold = touch ? setTimeout(lift, 260) : undefined;
    const move = (next: PointerEvent) => {
      const dx = next.clientX - start.x;
      const dy = next.clientY - start.y;
      if (!ghost) {
        if (Math.hypot(dx, dy) < 5) return;
        if (touch) return end();
        lift();
      }
      next.preventDefault();
      ghost!.style.translate = `${dx}px ${dy}px`;
      const under = document
        .elementFromPoint(next.clientX, next.clientY)
        ?.closest<HTMLElement>("[data-column]");
      if (!under || !board.current?.contains(under)) return;
      const cards = [...under.querySelectorAll<HTMLElement>("[data-card]")];
      const after = cards.find((element) => {
        const box = element.getBoundingClientRect();
        return (
          element.dataset.card !== item.id &&
          next.clientY < box.top + box.height / 2
        );
      });
      place = {
        column: under.dataset.column!,
        before: after?.dataset.card ?? null,
      };
      setTarget({ ...place, height: source.offsetHeight, card: item.id });
    };
    const end = () => {
      clearTimeout(hold);
      ghost?.remove();
      setTarget(null);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", end);
      source.removeEventListener("touchmove", still);
    };
    const drop = () => {
      if (ghost && place) apply(moveCard(item.id, place.column, place.before));
      end();
    };
    // Once lifted, the finger moves the card and not the page.
    const still = (touchEvent: TouchEvent) => {
      if (ghost) touchEvent.preventDefault();
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", end);
    source.addEventListener("touchmove", still, { passive: false });
  };
  const room = people.map((person) => person.id);
  const needle = highlight?.toLocaleLowerCase("pt-BR");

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
        return (
          <section
            key={column.id}
            className="kanban-column"
            data-column={column.id}
            aria-label={column.nome}
          >
            <header>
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
                  onDoubleClick={() => !readOnly && setNaming(column.id)}
                >
                  {column.nome}
                </h3>
              )}
              <span>{column.cartoes.length}</span>
              {!readOnly && (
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
                            onSelect: () => apply(moveColumn(column.id, -1)),
                          },
                        ]
                      : []),
                    ...(index < columns.length - 1
                      ? [
                          {
                            icon: ArrowRight,
                            label: "Mover para a direita",
                            onSelect: () => apply(moveColumn(column.id, 1)),
                          },
                        ]
                      : []),
                    {
                      icon: Trash2,
                      label: "Excluir coluna",
                      danger: true,
                      onSelect: () =>
                        column.cartoes.length
                          ? setRemoving(column)
                          : apply(removeColumn(column.id)),
                    },
                  ]}
                >
                  <MoreHorizontal size={16} aria-hidden="true" />
                </ActionMenu>
              )}
            </header>
            <div className="kanban-cards">
              {cards.map((item, position) => {
                const person = people.find((one) => one.id === item.pessoa);
                const link = boards.find((one) => one.id === item.quadro);
                return (
                  <div key={item.id} className="kanban-slot">
                    {target?.column === column.id &&
                      target.before === item.id && (
                        <div
                          className="kanban-gap"
                          style={{ height: target.height }}
                        />
                      )}
                    <article
                      className={
                        target?.card === item.id
                          ? "kanban-card lifted"
                          : needle &&
                              item.titulo
                                .toLocaleLowerCase("pt-BR")
                                .includes(needle)
                            ? "kanban-card found"
                            : "kanban-card"
                      }
                      data-card={item.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`Abrir cartão ${item.titulo}`}
                      onPointerDown={(event) => drag(event, item)}
                      onClick={() => !dragged.current && setEditing(item.id)}
                      onKeyDown={(event) => {
                        if (
                          event.key !== "Enter" ||
                          event.target !== event.currentTarget
                        )
                          return;
                        event.preventDefault();
                        setEditing(item.id);
                      }}
                    >
                      <p>{item.titulo}</p>
                      {(item.prazo || link || person || item.descricao) && (
                        <footer>
                          {item.prazo && <span>{dueLabel(item.prazo)}</span>}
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
                            <Avatar
                              name={person.nome}
                              color={
                                person.id === userId
                                  ? undefined
                                  : colorOf(person.id, room)
                              }
                            />
                          )}
                        </footer>
                      )}
                    </article>
                    {!readOnly && !only && (
                      <button
                        className="kanban-insert"
                        aria-label={`Novo cartão abaixo de ${item.titulo}`}
                        onClick={() =>
                          setAdding({ column: column.id, at: position + 1 })
                        }
                      >
                        <Plus size={13} />
                      </button>
                    )}
                    {adding?.column === column.id &&
                      adding.at === position + 1 && (
                        <NewCard
                          onAdd={(titulo) =>
                            apply(
                              addCard(
                                column.id,
                                { id: crypto.randomUUID(), titulo },
                                position + 1,
                              ),
                            )
                          }
                          onClose={() => setAdding(null)}
                        />
                      )}
                  </div>
                );
              })}
              {target?.column === column.id && !target.before && (
                <div className="kanban-gap" style={{ height: target.height }} />
              )}
              {adding?.column === column.id && adding.at === undefined ? (
                <NewCard
                  onAdd={(titulo) =>
                    apply(
                      addCard(column.id, {
                        id: crypto.randomUUID(),
                        titulo,
                        ...(only ? { pessoa: only } : {}),
                      }),
                    )
                  }
                  onClose={() => setAdding(null)}
                />
              ) : (
                !readOnly && (
                  <button
                    className="text-button kanban-add"
                    onClick={() => setAdding({ column: column.id })}
                  >
                    <Plus size={15} aria-hidden="true" /> Cartão
                  </button>
                )
              )}
            </div>
          </section>
        );
      })}
      {!readOnly && (
        <button
          className="secondary kanban-new-column"
          aria-label="Nova coluna"
          title="Nova coluna"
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
          <Plus size={17} />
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
          onChange={apply}
          onClose={() => setEditing(null)}
        />
      )}
      {removing && (
        <Dialog title="Excluir esta coluna?" onClose={() => setRemoving(null)}>
          <p>
            <strong>{removing.nome}</strong> tem {removing.cartoes.length}{" "}
            {removing.cartoes.length === 1 ? "cartão" : "cartões"}. Eles serão
            apagados junto.
          </p>
          <div className="dialog-actions">
            <button className="secondary" onClick={() => setRemoving(null)}>
              Cancelar
            </button>
            <button
              className="danger"
              onClick={() => {
                apply(removeColumn(removing.id));
                setRemoving(null);
              }}
            >
              Excluir
            </button>
          </div>
        </Dialog>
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
      rows={2}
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

function CardDialog({
  card,
  columns,
  people,
  boards,
  readOnly,
  onChange,
  onClose,
}: {
  card: Card;
  columns: Column[];
  people: Person[];
  boards: BoardLink[];
  readOnly?: boolean;
  onChange: (change: Change) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(card.titulo);
  const [text, setText] = useState(card.descricao ?? "");
  const column = columns.find((item) => item.cartoes.includes(card));
  const save = () => {
    const titulo = title.trim().slice(0, 300) || card.titulo;
    if (titulo !== card.titulo || text !== (card.descricao ?? ""))
      onChange(editCard(card.id, { titulo, descricao: text || undefined }));
  };
  const close = () => {
    save();
    onClose();
  };
  return (
    <Dialog title="Cartão" onClose={close}>
      <form
        className="card-form"
        onSubmit={(event) => {
          event.preventDefault();
          close();
        }}
      >
        <fieldset disabled={readOnly}>
          <label>
            Título
            <input
              value={title}
              maxLength={300}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label>
            Detalhes
            <textarea
              rows={4}
              maxLength={4000}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
          <div className="card-fields">
            <label>
              Coluna
              <select
                value={column?.id}
                onChange={(event) =>
                  onChange(moveCard(card.id, event.target.value, null))
                }
              >
                {columns.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Prazo
              <input
                type="date"
                value={card.prazo ?? ""}
                onChange={(event) =>
                  onChange(
                    editCard(card.id, {
                      prazo: event.target.value || undefined,
                    }),
                  )
                }
              />
            </label>
            <label>
              Pessoa
              <select
                value={card.pessoa ?? ""}
                onChange={(event) =>
                  onChange(
                    editCard(card.id, {
                      pessoa: event.target.value || undefined,
                    }),
                  )
                }
              >
                <option value="">Ninguém</option>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.nome}
                  </option>
                ))}
              </select>
            </label>
            {boards.length > 0 && (
              <label>
                Quadro
                <select
                  value={card.quadro ?? ""}
                  onChange={(event) =>
                    onChange(
                      editCard(card.id, {
                        quadro: event.target.value || undefined,
                      }),
                    )
                  }
                >
                  <option value="">Nenhum</option>
                  {boards.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.titulo}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="dialog-actions">
            {!readOnly && (
              <button
                type="button"
                className="text-button danger-text"
                onClick={() => {
                  onChange(removeCard(card.id));
                  onClose();
                }}
              >
                Excluir
              </button>
            )}
            <button>Pronto</button>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
