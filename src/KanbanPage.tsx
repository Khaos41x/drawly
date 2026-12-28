import { useState } from "react";
import { ChevronLeft, MoreHorizontal, Pencil } from "lucide-react";
import { ActionMenu, type MenuItem } from "./ActionMenu";
import { Avatar } from "./Avatar";
import { KanbanBoard, type BoardLink, type Person } from "./KanbanBoard";
import { PhoneKanban } from "./PhoneKanban";
import { usePhone } from "./lib/phone";
import { putAway, rename, useKanban, type KanbanInfo } from "./lib/kanban";
import { colorOf } from "./lib/people";

export function KanbanPage({
  id,
  userId,
  place,
  people,
  boards,
  highlight,
  fresh,
  itemsOf,
  onOpenBoard,
  onBack,
}: {
  id: string;
  userId: string;
  place?: string;
  people: Person[];
  boards: BoardLink[];
  highlight?: string;
  /** Just created: starts by its name. */
  fresh?: boolean;
  itemsOf: (kanban: KanbanInfo) => MenuItem[];
  onOpenBoard: (id: string) => void;
  onBack: () => void;
}) {
  const { kanban, apply } = useKanban(id);
  const phone = usePhone();
  const [only, setOnly] = useState("");
  const [naming, setNaming] = useState(!!fresh);
  const total =
    kanban?.conteudo.colunas.reduce(
      (sum, item) => sum + item.cartoes.length,
      0,
    ) ?? 0;
  const born = boards.find((item) => item.id === kanban?.quadro_id);
  return (
    <div className="kanban-page">
      <button className="text-button phone-back" onClick={onBack}>
        <ChevronLeft size={20} aria-hidden="true" />
        Kanban
      </button>
      <header className="page-heading">
        <div className="page-title">
          {naming && kanban ? (
            <input
              className="title-field"
              autoFocus
              defaultValue={kanban.titulo}
              maxLength={200}
              aria-label="Nome do Kanban"
              onFocus={(event) => event.target.select()}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              onBlur={(event) => {
                const name = event.target.value.trim();
                if (name && name !== kanban.titulo) apply(rename(name));
                setNaming(false);
              }}
            />
          ) : (
            <h1 onDoubleClick={() => setNaming(true)}>
              {kanban?.titulo ?? "Kanban"}
            </h1>
          )}
          {kanban && (
            <p className="page-note">
              {[place, total === 1 ? "1 cartão" : `${total} cartões`]
                .filter(Boolean)
                .join(" · ")}
              {born && (
                <>
                  {" · "}
                  <button
                    className="inline-link"
                    onClick={() => onOpenBoard(born.id)}
                  >
                    também em {born.titulo}
                  </button>
                </>
              )}
            </p>
          )}
        </div>
        {kanban && (
          <div className="page-actions">
            {people.length > 1 && (
              <div
                className="people-filter"
                role="group"
                aria-label="Ver só os cartões de"
              >
                {people.map((person) => (
                  <button
                    key={person.id}
                    aria-label={person.nome}
                    aria-pressed={only === person.id}
                    title={person.nome}
                    onClick={() => setOnly(only === person.id ? "" : person.id)}
                  >
                    <Avatar
                      name={person.nome}
                      color={
                        person.id === userId
                          ? undefined
                          : colorOf(
                              person.id,
                              people.map((item) => item.id),
                            )
                      }
                    />
                  </button>
                ))}
              </div>
            )}
            <ActionMenu
              className="icon-button"
              label="Ações do Kanban"
              items={[
                {
                  icon: Pencil,
                  label: "Renomear",
                  onSelect: () => setNaming(true),
                },
                ...itemsOf({
                  ...kanban,
                  arquivado: kanban.conteudo.arquivado,
                }).slice(1),
              ]}
            >
              <MoreHorizontal size={18} aria-hidden="true" />
            </ActionMenu>
          </div>
        )}
      </header>
      {kanban?.conteudo.arquivado && (
        <div className="notice">
          Este Kanban está arquivado.
          <button className="text-button" onClick={() => apply(putAway(false))}>
            Trazer de volta
          </button>
        </div>
      )}
      <KanbanBoard
        id={id}
        userId={userId}
        people={people}
        boards={boards}
        only={only}
        highlight={highlight}
        onOpenBoard={onOpenBoard}
      />
      {phone && kanban && (
        <PhoneKanban columns={kanban.conteudo.colunas} apply={apply} />
      )}
    </div>
  );
}
