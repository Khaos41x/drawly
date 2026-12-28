import { Art } from "./Art";
import { useState } from "react";
import { Brand } from "./Brand";
import { client } from "./lib/supabase";
export function AcceptInvite({
  token,
  onDone,
}: {
  token: string;
  onDone: (id: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function accept() {
    setBusy(true);
    setError("");
    try {
      const { data, error: cause } = await client().rpc(
        "drawly_aceitar_convite",
        { p_token: token },
      );
      if (cause) throw cause;
      onDone(data as string);
    } catch {
      setError(
        "Este convite não vale mais ou já foi usado. Peça um novo ao dono do quadro.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="center-state">
      <Brand />
      <Art name="convite" width={260} />
      <h1>Guardaram uma cadeira para você</h1>
      <p>
        Aceite para abrir o quadro com a sua conta. O dono vê o seu nome e pode
        mudar ou tirar o seu acesso.
      </p>
      <button disabled={busy} onClick={() => void accept()}>
        {busy ? "Verificando convite…" : "Aceitar convite"}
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
