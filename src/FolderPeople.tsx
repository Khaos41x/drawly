import { useState } from "react";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";
import { InviteLink } from "./InviteLink";
import { removeFromFolder } from "./lib/cloud";
import { spaceLink } from "./lib/space";
import { friendlyError } from "./lib/supabase";
import type { Folder } from "./lib/model";

export function FolderPeople({
  folder,
  userId,
  online,
  onChanged,
  onClose,
}: {
  folder: Folder;
  userId: string;
  online: Set<string>;
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState("");
  const owner = folder.proprietario_id === userId;
  const isSpace = !!folder.membros;
  const run = async (change: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await change();
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
      setConfirming("");
    }
  };
  return (
    <Dialog title={folder.nome} busy={busy} onClose={onClose}>
      {!isSpace ? (
        <>
          <p>
            Transforme esta pasta em um Space: quem abrir o link entra, vê, cria
            e edita os quadros dela.
          </p>
          <div className="dialog-actions">
            <button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await spaceLink(folder.id);
                  await onChanged();
                })
              }
            >
              Criar link
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            {owner
              ? "Quem abrir o link entra no Space, vê, cria e edita os quadros."
              : "Todos aqui veem, criam e editam os quadros."}
          </p>
          {owner && (
            // Removing someone replaces the link, so it is read again.
            <InviteLink
              key={folder.membros?.length}
              label="Link do Space"
              load={(renew) => spaceLink(folder.id, renew)}
            />
          )}
        </>
      )}
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      {folder.membros && (
        <ul className="people-list">
          {folder.membros.map((member) => (
            <li key={member.id}>
              <Avatar
                id={member.id}
                name={member.nome}
                offline={!online.has(member.id)}
              />
              <span className="people-name">
                <span className="truncate">
                  {member.nome}
                  {member.id === userId && " (você)"}
                </span>
                <small>
                  {member.dono ? "Criou o Space" : "Pode editar"}
                  {online.has(member.id) && member.id !== userId && " · online"}
                </small>
              </span>
              {!member.dono && (owner || member.id === userId) && (
                <button
                  className="text-button danger-text"
                  disabled={busy}
                  onBlur={() => setConfirming("")}
                  onClick={() => {
                    if (confirming !== member.id) setConfirming(member.id);
                    else
                      void run(async () => {
                        await removeFromFolder(folder.id, member.id);
                        await onChanged();
                      });
                  }}
                >
                  {confirming === member.id
                    ? "Confirmar"
                    : member.id === userId
                      ? "Sair do Space"
                      : "Remover"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
