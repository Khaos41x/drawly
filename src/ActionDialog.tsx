import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Dialog } from "./Dialog";
import { friendlyError } from "./lib/supabase";
import { Select } from "./Select";
import type { KanbanInfo } from "./lib/kanban";
import type { Board, Folder } from "./lib/model";

export type Action =
  | { kind: "rename" | "move" | "delete"; board: Board }
  | { kind: "folder-rename" | "folder-delete"; folder: Folder }
  | { kind: "folder-new"; shared: boolean }
  | {
      kind: "kanban-rename" | "kanban-move" | "kanban-delete";
      kanban: KanbanInfo;
    };

const titles: Record<Action["kind"], string> = {
  rename: "Renomear quadro",
  move: "Mover quadro",
  delete: "Excluir este quadro?",
  "kanban-rename": "Renomear Kanban",
  "kanban-move": "Mover Kanban",
  "kanban-delete": "Excluir este Kanban?",
  "folder-new": "Nova pasta",
  "folder-rename": "Renomear pasta",
  "folder-delete": "Excluir esta pasta?",
};

const spaceTitles: Partial<Record<Action["kind"], string>> = {
  "folder-new": "Novo Space",
  "folder-rename": "Renomear Space",
  "folder-delete": "Excluir este Space?",
};

export function ActionDialog({
  action,
  folders,
  onCancel,
  onSubmit,
}: {
  action: Action;
  folders: Folder[];
  onCancel: () => void;
  onSubmit: (value: string, folder: string | null) => Promise<void>;
}) {
  const board =
    "board" in action
      ? action.board
      : "kanban" in action
        ? action.kanban
        : null;
  const folder = "folder" in action ? action.folder : null;
  const [value, setValue] = useState(board?.titulo || folder?.nome || "");
  const [folderId, setFolderId] = useState(board?.pasta_id || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const space =
    action.kind === "folder-new" ? action.shared : !!folder?.membros;
  const deleting = action.kind.endsWith("delete");
  const moving = action.kind.endsWith("move");
  const target = folders.find((item) => item.id === folderId);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit(value.trim(), folderId || null);
    } catch (cause) {
      setError(friendlyError(cause));
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={(space && spaceTitles[action.kind]) || titles[action.kind]}
      busy={busy}
      onClose={onCancel}
    >
      <form onSubmit={(event) => void submit(event)}>
        {action.kind === "delete" ? (
          <p>
            <strong>{board?.titulo}</strong> e suas imagens serão removidos
            permanentemente. Esta ação não pode ser desfeita.
          </p>
        ) : action.kind === "kanban-delete" ? (
          <p>
            <strong>{board?.titulo}</strong> e seus cartões somem daqui e dos
            quadros em que aparecem. Esta ação não pode ser desfeita.
          </p>
        ) : action.kind === "folder-delete" ? (
          <p>
            <strong>{folder?.nome}</strong> deixará de existir.{" "}
            {folder?.membros
              ? "Cada pessoa continua com os quadros que criou, em “Todos os quadros”."
              : "Seus quadros serão preservados em “Todos os quadros”."}
          </p>
        ) : moving ? (
          <div className="field">
            <span>Pasta ou Space</span>
            <Select
              label="Pasta ou Space"
              value={folderId}
              options={[
                { value: "", label: "Nenhuma pasta" },
                ...folders.map((item) => ({
                  value: item.id,
                  label: item.nome,
                })),
              ]}
              onChange={setFolderId}
            />
            {target?.membros && (
              <small>
                Todos neste Space poderão ver e editar{" "}
                {action.kind === "move" ? "o quadro" : "o Kanban"}.
              </small>
            )}
          </div>
        ) : (
          <label>
            {action.kind === "rename"
              ? "Nome do quadro"
              : action.kind === "kanban-rename"
                ? "Nome do Kanban"
                : space
                  ? "Nome do Space"
                  : "Nome da pasta"}
            <input
              autoFocus
              required
              maxLength={board ? 200 : 100}
              value={value}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
        )}
        {error && (
          <div className="notice error" role="alert">
            {error}
          </div>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            className={deleting ? "danger" : ""}
            disabled={busy || (!deleting && !moving && !value.trim())}
          >
            {busy && <LoaderCircle size={16} className="spin" />}
            {deleting
              ? "Excluir"
              : action.kind === "folder-new"
                ? space
                  ? "Criar Space"
                  : "Criar pasta"
                : moving
                  ? "Mover"
                  : "Salvar"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
