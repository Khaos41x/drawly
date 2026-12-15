import { useState } from "react";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";
import { addToFolder, removeFromFolder } from "./lib/cloud";
import { friendlyError } from "./lib/supabase";
import type { Folder } from "./lib/model";

export function FolderPeople({
  folder,
  userId,
  userName,
  online,
  onChanged,
  onClose,
}: {
  folder: Folder;
  userId: string;
  userName: string;
  online: Set<string>;
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState("");
  const owner = folder.proprietario_id === userId;
  const members = folder.membros || [
    { id: userId, nome: userName, dono: true },
  ];
  const run = async (change: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await change();
      await onChanged();
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
      setConfirming("");
    }
  };
  return (
    <Dialog title={folder.nome} busy={busy} onClose={onClose}>
      <p>Quem está aqui vê, cria e edita os quadros desta pasta.</p>
      {owner && (
        <form
          className="people-add"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await addToFolder(folder.id, email);
              setEmail("");
            });
          }}
        >
          <input
            type="email"
            autoFocus
            required
            placeholder="E-mail da conta no Drawly"
            aria-label="E-mail de quem você quer adicionar"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button disabled={busy || !email.trim()}>Adicionar</button>
        </form>
      )}
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      <ul className="people-list">
        {members.map((member) => (
          <li key={member.id}>
            <Avatar name={member.nome} offline={!online.has(member.id)} />
            <span className="people-name">
              <span className="truncate">
                {member.nome}
                {member.id === userId && " (você)"}
              </span>
              <small>
                {member.dono ? "Criou a pasta" : "Pode editar"}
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
                  else void run(() => removeFromFolder(folder.id, member.id));
                }}
              >
                {confirming === member.id
                  ? "Confirmar"
                  : member.id === userId
                    ? "Sair da pasta"
                    : "Remover"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
