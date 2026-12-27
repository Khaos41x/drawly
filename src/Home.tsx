import { useEffect, useState } from "react";
import {
  ArrowDownUp,
  FileText,
  Frame,
  LayoutGrid,
  List,
  MessageCircle,
  MoreHorizontal,
  SquareKanban,
} from "lucide-react";
import { ActionMenu, type MenuItem } from "./ActionMenu";
import { Avatar } from "./Avatar";
import { BoardPreview } from "./BoardPreview";
import { loadKanban, type Column, type KanbanInfo } from "./lib/kanban";
import type { Board, Folder } from "./lib/model";
import { colorOf } from "./lib/people";
import { lastBoard, savedSpot, usePhone } from "./lib/phone";
import { when } from "./lib/when";

type Item =
  | { kind: "quadro" | "documento"; board: Board; at: string; title: string }
  | { kind: "kanban"; kanban: KanbanInfo; at: string; title: string };
const icons = { quadro: Frame, documento: FileText, kanban: SquareKanban };
const tabs = {
  tudo: "Tudo",
  quadro: "Quadros",
  documento: "Documentos",
  kanban: "Kanban",
  meus: "Só meus",
};
const orders = { data: "Mais recentes", nome: "Nome" };
type Layout = "lista" | "cartoes";
const savedLayout = (): Layout => {
  try {
    return localStorage.getItem("drawly-lista") === "cartoes"
      ? "cartoes"
      : "lista";
  } catch {
    return "lista";
  }
};

function KanbanSketch({ id, version }: { id: string; version: string }) {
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
          {column.cartoes.slice(0, 3).map((card) => (
            <i key={card.id} className="truncate">
              {card.titulo}
            </i>
          ))}
        </span>
      ))}
    </span>
  );
}

export function Home({
  boards,
  kanbans,
  folders,
  folder,
  userId,
  userName,
  friendsIn,
  boardItems,
  onOpen,
  onOpenKanban,
}: {
  boards: Board[];
  kanbans: KanbanInfo[];
  folders: Folder[];
  folder?: Folder;
  userId: string;
  userName: string;
  friendsIn: (board: Board) => { id: string; nome: string }[];
  boardItems: (board: Board) => MenuItem[];
  onOpen: (id: string) => void;
  onOpenKanban: (id: string) => void;
}) {
  const [tab, setTab] = useState<keyof typeof tabs>("tudo");
  const [order, setOrder] = useState<keyof typeof orders>("data");
  const [layout, setLayoutState] = useState(savedLayout);
  const setLayout = (next: Layout) => {
    setLayoutState(next);
    try {
      localStorage.setItem("drawly-lista", next);
    } catch {
      /* The choice lasts until the page closes. */
    }
  };
  const placeOf = (kanban: KanbanInfo) =>
    kanban.pasta_id ??
    boards.find((board) => board.id === kanban.quadro_id)?.pasta_id;
  const items: Item[] = [
    ...boards.map((board): Item => ({
      kind: board.documento?.principal ? "documento" : "quadro",
      board,
      at: board.atualizado_em,
      title: board.titulo,
    })),
    ...kanbans.map((kanban): Item => ({
      kind: "kanban",
      kanban,
      at: kanban.atualizado_em,
      title: kanban.titulo,
    })),
  ]
    .filter(
      (item) =>
        !folder ||
        (item.kind === "kanban"
          ? placeOf(item.kanban)
          : item.board.pasta_id) === folder.id,
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  const visible = items
    .filter((item) =>
      tab === "tudo"
        ? true
        : tab === "meus"
          ? (item.kind === "kanban" ? item.kanban : item.board)
              .proprietario_id === userId
          : tab === "documento" && item.kind === "quadro"
            ? !!item.board.documento?.resumo
            : item.kind === tab,
    )
    .sort((a, b) =>
      order === "nome" ? a.title.localeCompare(b.title, "pt-BR") : 0,
    );

  const spaceOf = (item: Item) => {
    const id =
      item.kind === "kanban" ? placeOf(item.kanban) : item.board.pasta_id;
    return folders.find((value) => value.id === id);
  };
  const open = (item: Item) =>
    item.kind === "kanban"
      ? onOpenKanban(item.kanban.id)
      : onOpen(item.board.id);
  const key = (item: Item) =>
    item.kind === "kanban" ? item.kanban.id : item.board.id;
  const people = (item: Item) =>
    spaceOf(item)?.membros ??
    ((item.kind === "kanban" ? item.kanban : item.board).proprietario_id ===
    userId
      ? [{ id: userId, nome: userName }]
      : []);
  const face = (
    person: { id: string; nome: string },
    room: { id: string }[],
  ) => (
    <Avatar
      key={person.id}
      name={person.nome}
      color={
        person.id === userId
          ? undefined
          : colorOf(
              person.id,
              room.map((one) => one.id),
            )
      }
    />
  );
  const status = (item: Item) => {
    if (item.kind === "kanban") return when(item.at);
    if (item.board.estado === "excluindo") return "Exclusão pendente";
    const here = friendsIn(item.board);
    return here.length
      ? here.length === 1
        ? `${here[0].nome} está aqui agora`
        : `${here.length} pessoas aqui agora`
      : when(item.at);
  };
  const menu = (item: Item) =>
    item.kind !== "kanban" &&
    item.board.proprietario_id === userId && (
      <ActionMenu
        className="icon-button"
        label={`Ações de ${item.title}`}
        items={boardItems(item.board)}
      >
        <MoreHorizontal size={17} aria-hidden="true" />
      </ActionMenu>
    );
  const picture = (item: Item) =>
    item.kind === "quadro" ? (
      <BoardPreview id={item.board.id} revision={item.board.revisao} />
    ) : (
      <span className="board-preview text-preview">
        <strong>{item.title}</strong>
        {item.kind === "documento" ? (
          <span>
            {item.board.documento?.resumo.replace(item.title, "").trim() ||
              "Documento em branco"}
          </span>
        ) : (
          <KanbanSketch id={key(item)} version={item.at} />
        )}
      </span>
    );
  const cardOf = (item: Item) => {
    const here = item.kind === "kanban" ? [] : friendsIn(item.board);
    return (
      <article key={key(item)} className="board-card">
        <button
          className="board-open"
          disabled={item.kind !== "kanban" && item.board.estado === "excluindo"}
          onClick={() => open(item)}
          aria-label={`Abrir ${item.title}`}
        >
          {picture(item)}
        </button>
        <div className="board-info">
          <div>
            <h3 className="truncate" title={item.title}>
              {item.title}
            </h3>
            <p className="truncate">{status(item)}</p>
          </div>
          {here.length > 0 && (
            <span className="avatar-stack">
              {here.slice(0, 3).map((person) => face(person, people(item)))}
            </span>
          )}
          {menu(item)}
        </div>
      </article>
    );
  };

  const phone = usePhone();
  const last = phone && items.find((item) => key(item) === lastBoard());
  const stopped = last && savedSpot(key(last));
  const latest = last ? [last] : items.slice(0, 3);
  const recents = !folder && (!!last || items.length > 3);
  return (
    <>
      {recents && (
        <section className="recents" aria-label="Recentes">
          {stopped && (
            <p className="recent-stop truncate">Você parou em {stopped.name}</p>
          )}
          {latest.map(cardOf)}
        </section>
      )}
      <div className="list-heading">
        <div className="tabs" role="group" aria-label="Mostrar">
          {Object.entries(tabs).map(([value, label]) => (
            <button
              key={value}
              aria-pressed={tab === value}
              onClick={() => setTab(value as keyof typeof tabs)}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          className="icon-button"
          aria-label={`Ordem: ${orders[order]}. Trocar`}
          title={`Ordem: ${orders[order]}`}
          onClick={() => setOrder(order === "data" ? "nome" : "data")}
        >
          <ArrowDownUp size={16} />
        </button>
        <button
          className="icon-button"
          aria-label={
            layout === "lista" ? "Ver como miniaturas" : "Ver como lista"
          }
          title={layout === "lista" ? "Miniaturas" : "Lista"}
          onClick={() => setLayout(layout === "lista" ? "cartoes" : "lista")}
        >
          {layout === "lista" ? <LayoutGrid size={16} /> : <List size={16} />}
        </button>
      </div>
      {!visible.length ? (
        <p className="list-empty">Nada aqui ainda.</p>
      ) : layout === "cartoes" ? (
        <div className="board-grid">{visible.map(cardOf)}</div>
      ) : (
        <ul className="item-list">
          {visible.map((item) => {
            const Icon = icons[item.kind];
            const room = people(item);
            const comments =
              item.kind === "kanban" ? 0 : (item.board.comentarios ?? 0);
            return (
              <li key={key(item)}>
                <button
                  className="item-open"
                  disabled={
                    item.kind !== "kanban" && item.board.estado === "excluindo"
                  }
                  onClick={() => open(item)}
                >
                  <Icon size={17} aria-hidden="true" />
                  <strong className="truncate">{item.title}</strong>
                  {!folder && (
                    <span className="truncate item-place">
                      {spaceOf(item)?.nome}
                    </span>
                  )}
                  <span className="truncate item-when">{status(item)}</span>
                  <span className="item-comments">
                    {comments > 0 && (
                      <>
                        <MessageCircle size={14} aria-hidden="true" />
                        <span className="sr-only">Conversas abertas: </span>
                        {comments}
                      </>
                    )}
                  </span>
                  <span className="avatar-stack">
                    {room.slice(0, 4).map((person) => face(person, room))}
                  </span>
                </button>
                <span className="item-menu">{menu(item)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
