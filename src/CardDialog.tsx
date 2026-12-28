import { useState } from "react";
import {
  Ban,
  CalendarDays,
  Columns3,
  Frame,
  Palette,
  UserRound,
  X,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";
import { Select } from "./Select";
import type { BoardLink, Person } from "./KanbanBoard";
import {
  editCard,
  moveCard,
  noteColors,
  type Card,
  type Change,
  type Column,
  type NoteColor,
} from "./lib/kanban";

function Row({
  icon: Icon,
  name,
  children,
}: {
  icon: typeof Frame;
  name: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card-row">
      <span>
        <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
        {name}
      </span>
      {children}
    </div>
  );
}

/** Everything is saved while it is written; there is nothing to confirm. */
export function CardDialog({
  card,
  columns,
  people,
  boards,
  readOnly,
  faceOf,
  onChange,
  onDelete,
  onClose,
}: {
  card: Card;
  columns: Column[];
  people: Person[];
  boards: BoardLink[];
  readOnly?: boolean;
  faceOf: (person: Person) => string | undefined;
  onChange: (change: Change) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(card.titulo);
  const [text, setText] = useState(card.descricao ?? "");
  const column = columns.find((item) => item.cartoes.includes(card));
  const edit = (patch: Partial<Card>) => onChange(editCard(card.id, patch));
  const save = () => {
    const titulo = title.trim().slice(0, 300) || card.titulo;
    if (titulo !== card.titulo || text !== (card.descricao ?? ""))
      edit({ titulo, descricao: text || undefined });
  };
  const close = () => {
    save();
    onClose();
  };
  return (
    <Dialog
      title={column?.nome ?? "Cartão"}
      className="card-dialog"
      onClose={close}
    >
      <textarea
        className="card-title"
        rows={1}
        aria-label="Título"
        placeholder="Sem título"
        maxLength={300}
        readOnly={readOnly}
        value={title}
        onBlur={save}
        onChange={(event) => setTitle(event.target.value.replace(/\n/g, " "))}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          close();
        }}
      />
      <Row icon={Columns3} name="Coluna">
        <Select
          label="Coluna"
          value={column?.id ?? ""}
          disabled={readOnly}
          options={columns.map((item) => ({
            value: item.id,
            label: item.nome,
          }))}
          onChange={(id) => onChange(moveCard(card.id, id, null))}
        />
      </Row>
      <Row icon={UserRound} name="Pessoa">
        <Select
          label="Pessoa"
          value={card.pessoa ?? ""}
          disabled={readOnly}
          options={[
            { value: "", label: "Ninguém" },
            ...people.map((person) => ({
              value: person.id,
              label: person.nome,
              lead: <Avatar name={person.nome} color={faceOf(person)} />,
            })),
          ]}
          onChange={(id) => edit({ pessoa: id || undefined })}
        />
      </Row>
      <Row icon={CalendarDays} name="Prazo">
        <span className="card-date">
          <input
            type="date"
            aria-label="Prazo"
            className={card.prazo ? "" : "empty"}
            disabled={readOnly}
            value={card.prazo ?? ""}
            onClick={(event) => event.currentTarget.showPicker?.()}
            onChange={(event) =>
              edit({ prazo: event.target.value || undefined })
            }
          />
          {card.prazo && !readOnly && (
            <button
              type="button"
              className="icon-button"
              aria-label="Tirar o prazo"
              onClick={() => edit({ prazo: undefined })}
            >
              <X size={14} />
            </button>
          )}
        </span>
      </Row>
      {boards.length > 0 && (
        <Row icon={Frame} name="Quadro">
          <Select
            label="Quadro"
            value={card.quadro ?? ""}
            disabled={readOnly}
            options={[
              { value: "", label: "Nenhum" },
              ...boards.map((item) => ({ value: item.id, label: item.titulo })),
            ]}
            onChange={(id) => edit({ quadro: id || undefined })}
          />
        </Row>
      )}
      <Row icon={Palette} name="Cor">
        <span className="card-colors" role="group" aria-label="Cor do cartão">
          {(["", ...Object.keys(noteColors)] as ("" | NoteColor)[]).map(
            (color) => (
              <button
                key={color}
                type="button"
                className={`swatch ${color}`}
                aria-label={color ? noteColors[color] : "Sem cor"}
                title={color ? noteColors[color] : "Sem cor"}
                aria-pressed={(card.cor ?? "") === color}
                disabled={readOnly}
                onClick={() => edit({ cor: color || undefined })}
              >
                {!color && <Ban size={14} aria-hidden="true" />}
              </button>
            ),
          )}
        </span>
      </Row>
      <textarea
        className="card-text"
        rows={5}
        aria-label="Detalhes"
        placeholder={readOnly ? "" : "Escreva os detalhes…"}
        maxLength={4000}
        readOnly={readOnly}
        value={text}
        onBlur={save}
        onChange={(event) => setText(event.target.value)}
      />
      {!readOnly && (
        <div className="dialog-actions">
          <button
            type="button"
            className="text-button danger-text"
            onClick={onDelete}
          >
            Excluir
          </button>
          <button type="button" onClick={close}>
            Pronto
          </button>
        </div>
      )}
    </Dialog>
  );
}
