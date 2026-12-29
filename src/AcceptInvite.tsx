import { useEffect, useState } from "react";
import { Art, Waiting } from "./Art";
import { Brand } from "./Brand";
import { drawnFace, facePicture } from "./lib/faces";
import { rpc } from "./lib/cloud";

type Invite = {
  titulo: string;
  dono: string;
  dono_id: string;
  rosto: string | null;
  permissao: "editor" | "visualizador";
  /** Whoever is in the Space edits all of it, whatever the invite says. */
  pelo_space: boolean;
};
const over =
  "Este convite não vale mais ou já foi usado. Peça um novo ao dono do quadro.";

export function AcceptInvite({
  token,
  onDone,
}: {
  token: string;
  onDone: (id: string | null) => void;
}) {
  const [invite, setInvite] = useState<Invite | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    rpc<Invite | null>("drawly_convite_ver", { p_token: token })
      .then((found) => alive && setInvite(found))
      .catch(() => alive && setInvite(null));
    return () => {
      alive = false;
    };
  }, [token]);
  async function accept() {
    setBusy(true);
    setError("");
    try {
      onDone(await rpc<string>("drawly_aceitar_convite", { p_token: token }));
    } catch {
      setError(over);
    } finally {
      setBusy(false);
    }
  }
  if (invite === undefined)
    return (
      <main className="center-state">
        <Waiting>Abrindo o convite…</Waiting>
      </main>
    );
  if (!invite)
    return (
      <main className="center-state">
        <Art name="nada" width={260} />
        <h1>Convite encerrado</h1>
        <p>{over}</p>
        <button onClick={() => onDone(null)}>Ir para os meus quadros</button>
      </main>
    );
  const edits = invite.pelo_space || invite.permissao === "editor";
  return (
    <main className="center-state invite">
      <Brand />
      <Art name="convite" width={300} />
      <p className="invite-from">
        <img
          src={facePicture(invite.rosto ?? drawnFace(invite.dono_id))}
          width={28}
          height={28}
          alt=""
        />
        <span>
          <strong>{invite.dono}</strong> chamou você para{" "}
          {edits ? "desenhar junto" : "ver"}
        </span>
      </p>
      <h1>{invite.titulo}</h1>
      <p>
        {invite.pelo_space
          ? "Você já participa do Space deste quadro, então pode editar."
          : edits
            ? "Você vai poder mudar o quadro. Tudo aparece na hora para os dois."
            : "Você acompanha ao vivo e pode comentar, sem mudar nada."}
      </p>
      <button disabled={busy} onClick={() => void accept()}>
        {busy ? "Abrindo…" : "Abrir o quadro"}
      </button>
      <button
        className="text-button"
        disabled={busy}
        onClick={() => onDone(null)}
      >
        Agora não
      </button>
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
