import { useState } from "react";
import { ChevronLeft, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";
import { KanbanBoard, type BoardLink, type Person } from "./KanbanBoard";
import { PhoneKanban } from "./PhoneKanban";
import { usePhone } from "./lib/phone";
import { deleteKanban, rename, useKanban } from "./lib/kanban";
import { colorOf } from "./lib/people";
import { friendlyError } from "./lib/supabase";

export function KanbanPage({
  id,
  userId,
  place,
  people,
  boards,
  highlight,
  onOpenBoard,
  onDeleted,
  onBack,
}: {
  id: string;
  userId: string;
  place?: string;
  people: Person[];
  boards: BoardLink[];
  highlight?: string;
  onOpenBoard: (id: string) => void;
  onDeleted: () => void;
  onBack: () => void;
}) {
  const { kanban, apply } = useKanban(id);
  const phone = usePhone();
  const [only, setOnly] = useState("");
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const [naming, setNaming] = useState(false);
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
                ...(kanban.proprietario_id === userId
                  ? [
                      {
                        icon: Trash2,
                        label: "Excluir Kanban",
                        danger: true,
                        onSelect: () => setRemoving(true),
                      },
                    ]
                  : []),
              ]}
            >
              <MoreHorizontal size={18} aria-hidden="true" />
            </ActionMenu>
          </div>
        )}
      </header>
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
      {removing && (
        <Dialog title="Excluir este Kanban?" onClose={() => setRemoving(false)}>
          <p>
            <strong>{kanban?.titulo}</strong> e seus cartões somem daqui e dos
            quadros em que aparecem.
          </p>
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <button className="secondary" onClick={() => setRemoving(false)}>
              Cancelar
            </button>
            <button
              className="danger"
              onClick={() =>
                void deleteKanban(id)
                  .then(onDeleted)
                  .catch((cause: unknown) => setError(friendlyError(cause)))
              }
            >
              Excluir
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
