import { useEffect, useState } from "react";
import { Check, Link } from "lucide-react";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";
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
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState("");
  const owner = folder.proprietario_id === userId;
  const isSpace = !!folder.membros;
  const count = folder.membros?.length;
  // Removing someone replaces the link, so it is read again with the list.
  useEffect(() => {
    if (!owner || !isSpace) return;
    let alive = true;
    spaceLink(folder.id)
      .then((value) => alive && setLink(value))
      .catch((cause: unknown) => alive && setError(friendlyError(cause)));
    return () => {
      alive = false;
    };
  }, [folder.id, owner, isSpace, count]);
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
  const copy = () =>
    navigator.clipboard
      .writeText(link)
      .then(() => setCopied(true))
      .catch(() =>
        setError("Não foi possível copiar. Selecione o link e copie."),
      );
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
                  setLink(await spaceLink(folder.id));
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
            <>
              <div className="space-link">
                <input
                  aria-label="Link do Space"
                  readOnly
                  value={link.replace(/^https?:\/\//, "")}
                  placeholder="Preparando link…"
                  onFocus={(event) => event.target.select()}
                />
                <button disabled={!link || busy} onClick={() => void copy()}>
                  {copied ? <Check size={16} /> : <Link size={16} />}
                  <span aria-live="polite">
                    {copied ? "Copiado" : "Copiar link"}
                  </span>
                </button>
              </div>
              <div className="space-link-note">
                <span>
                  {confirming === "link"
                    ? "O link atual para de funcionar."
                    : "Vale até você trocar."}
                </span>
                <button
                  className="text-button"
                  disabled={!link || busy}
                  onBlur={() => setConfirming("")}
                  onClick={() => {
                    if (confirming !== "link") setConfirming("link");
                    else
                      void run(async () => {
                        setLink(await spaceLink(folder.id, true));
                        setCopied(false);
                      });
                  }}
                >
                  {confirming === "link" ? "Confirmar troca" : "Trocar link"}
                </button>
              </div>
            </>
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
              <Avatar name={member.nome} offline={!online.has(member.id)} />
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
                        setCopied(false);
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
