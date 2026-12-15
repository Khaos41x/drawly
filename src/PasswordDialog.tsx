import { useState } from "react";
import { Dialog } from "./Dialog";
import { authError, validatePassword } from "./lib/auth";
import { client } from "./lib/supabase";

export function PasswordDialog({
  email,
  onClose,
}: {
  email: string;
  onClose: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const invalid = validatePassword(password, confirmation);
    setError(invalid);
    if (invalid) return;
    setBusy(true);
    const result = await client().auth.updateUser({ password });
    setBusy(false);
    if (result.error) setError(authError(result.error));
    else setDone(true);
  };
  return (
    <Dialog title="Alterar senha" busy={busy} onClose={onClose}>
      {done ? (
        <>
          <p role="status">Senha alterada. Use-a no próximo acesso.</p>
          <div className="dialog-actions">
            <button onClick={onClose}>Concluir</button>
          </div>
        </>
      ) : (
        <form onSubmit={(event) => void submit(event)}>
          <input type="hidden" autoComplete="username" value={email} readOnly />
          <label>
            Nova senha
            <input
              type="password"
              autoFocus
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <small>Pelo menos 10 caracteres.</small>
          </label>
          <label>
            Confirmar nova senha
            <input
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </label>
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
              onClick={onClose}
            >
              Cancelar
            </button>
            <button disabled={busy}>Alterar senha</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
