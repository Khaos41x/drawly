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
        "Este convite expirou, foi revogado ou já foi utilizado. Peça um novo convite ao proprietário.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="center-state">
      <Brand />
      <h1>Você recebeu um convite</h1>
      <p>
        Aceite para abrir o quadro compartilhado com sua conta atual. O
        proprietário poderá consultar seu nome de exibição e administrar seu
        acesso.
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
