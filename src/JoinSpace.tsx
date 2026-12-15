import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Brand } from "./Brand";
import { joinSpace, type SpaceInvite } from "./lib/space";
import { friendlyError } from "./lib/supabase";

export function JoinSpace({
  code,
  invite,
  failure,
  onDone,
}: {
  code: string;
  /** undefined while loading, null when the link is no longer valid. */
  invite: SpaceInvite | null | undefined;
  /** The invite could not be read, for example without connection. */
  failure: string;
  onDone: (folder: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (invite === undefined)
    return (
      <main className="center-state">
        <LoaderCircle className="spin" />
        <p>Abrindo convite…</p>
      </main>
    );
  return (
    <main className="center-state join-space">
      <Brand />
      <h1>
        {invite
          ? invite.nome
          : failure
            ? "Não foi possível abrir o convite"
            : "Este link não vale mais"}
      </h1>
      <p>
        {invite
          ? `${invite.dono} convidou você para desenhar neste Space. Todos veem seu nome e os quadros que você criar aqui.`
          : failure || "Peça um novo a quem convidou você."}
      </p>
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      {invite && (
        <button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError("");
            joinSpace(code)
              .then(onDone)
              .catch((cause: unknown) => {
                setError(friendlyError(cause));
                setBusy(false);
              });
          }}
        >
          {busy && <LoaderCircle size={16} className="spin" />}
          Entrar no Space
        </button>
      )}
      <button
        className={invite ? "text-button" : ""}
        disabled={busy}
        onClick={() => onDone(null)}
      >
        {invite ? "Agora não" : "Ir para meus quadros"}
      </button>
    </main>
  );
}
