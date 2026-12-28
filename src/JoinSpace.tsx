import { Art, Waiting } from "./Art";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Brand } from "./Brand";
import { acceptInvite, type Invite } from "./lib/space";
import { friendlyError } from "./lib/supabase";

export function JoinSpace({
  code,
  invite,
  failure,
  onDone,
}: {
  code: string;
  /** undefined while loading, null when the link is no longer valid. */
  invite: Invite | null | undefined;
  /** The invite could not be read, for example without connection. */
  failure: string;
  onDone: (folder: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (invite === undefined)
    return (
      <main className="center-state">
        <Waiting>Abrindo convite…</Waiting>
      </main>
    );
  return (
    <main className="center-state join-space">
      <Brand />
      <Art name={invite ? "convite" : "conexao"} width={260} />
      <h1>
        {invite
          ? (invite.nome ?? `${invite.dono} quer adicionar você`)
          : failure
            ? "Não foi possível abrir o convite"
            : "Este link não vale mais"}
      </h1>
      <p>
        {invite
          ? !invite.nome
            ? "Cada pessoa passa a ver o tempo de estudo da outra no ranking."
            : `${invite.dono} convidou você para desenhar neste Space. Todos veem seu nome e os quadros que você criar aqui.`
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
            acceptInvite(code)
              .then(onDone)
              .catch((cause: unknown) => {
                setError(friendlyError(cause));
                setBusy(false);
              });
          }}
        >
          {busy && <LoaderCircle size={16} className="spin" />}
          {invite.nome ? "Entrar no Space" : "Aceitar amizade"}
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
