import { useEffect, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { ActionMenu, openMenuHere, type MenuItem } from "./ActionMenu";
import { loadKanban, type Column, type KanbanInfo } from "./lib/kanban";
import { when } from "./lib/when";

export function KanbanSketch({ id, version }: { id: string; version: string }) {
  const [columns, setColumns] = useState<Column[]>([]);
  useEffect(() => {
    let alive = true;
    loadKanban(id)
      .then((kanban) => {
        if (alive && kanban) setColumns(kanban.conteudo.colunas.slice(0, 3));
      })
      .catch(() => undefined); // The card stays usable without a picture.
    return () => {
      alive = false;
    };
  }, [id, version]);
  return (
    <span className="kanban-sketch" aria-hidden="true">
      {columns.map((column) => (
        <span key={column.id}>
          <small className="truncate">{column.nome}</small>
          {column.cartoes.slice(0, 4).map((card) => (
            <i key={card.id} className={card.cor}>
              {card.titulo}
            </i>
          ))}
        </span>
      ))}
    </span>
  );
}

export function KanbanList({
  kanbans,
  placeOf,
  itemsOf,
  onOpen,
}: {
  kanbans: KanbanInfo[];
  placeOf: (kanban: KanbanInfo) => string | undefined;
  itemsOf: (kanban: KanbanInfo) => MenuItem[];
  onOpen: (id: string) => void;
}) {
  const [away, setAway] = useState(false);
  const put = kanbans.filter((item) => item.arquivado).length;
  const shown = kanbans.filter(
    (item) => !!item.arquivado === (away && put > 0),
  );
  return (
    <>
      {put > 0 && (
        <div className="tabs kanban-tabs" role="group" aria-label="Mostrar">
          <button aria-pressed={!away} onClick={() => setAway(false)}>
            Ativos
          </button>
          <button aria-pressed={away} onClick={() => setAway(true)}>
            Arquivados
          </button>
        </div>
      )}
      {!shown.length && (
        <p className="list-empty">Todos os seus Kanbans estão arquivados.</p>
      )}
      <div className="board-grid kanban-grid">
        {shown.map((item) => (
          <article
            key={item.id}
            className="board-card"
            onContextMenu={openMenuHere}
          >
            <button
              className="board-open"
              aria-label={`Abrir ${item.titulo}`}
              onClick={() => onOpen(item.id)}
            >
              <span className="board-preview">
                <KanbanSketch id={item.id} version={item.atualizado_em} />
              </span>
            </button>
            <div className="board-info">
              <div>
                <h3 className="truncate" title={item.titulo}>
                  {item.titulo}
                </h3>
                <p className="truncate">
                  {[placeOf(item), when(item.atualizado_em)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <ActionMenu
                className="icon-button"
                label={`Ações de ${item.titulo}`}
                items={itemsOf(item)}
              >
                <MoreHorizontal size={17} aria-hidden="true" />
              </ActionMenu>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
