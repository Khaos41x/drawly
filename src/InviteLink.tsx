import { useEffect, useRef, useState } from "react";
import { Check, Link } from "lucide-react";
import { friendlyError } from "./lib/supabase";

/** A link that lasts until its owner replaces it. */
export function InviteLink({
  label,
  load,
}: {
  label: string;
  load: (renew: boolean) => Promise<string>;
}) {
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const first = useRef(load);
  useEffect(() => {
    let alive = true;
    first
      .current(false)
      .then((value) => alive && setLink(value))
      .catch((cause: unknown) => alive && setError(friendlyError(cause)));
    return () => {
      alive = false;
    };
  }, []);
  const copy = () =>
    navigator.clipboard
      .writeText(link)
      .then(() => setCopied(true))
      .catch(() =>
        setError("Não foi possível copiar. Selecione o link e copie."),
      );
  const renew = async () => {
    setBusy(true);
    setError("");
    try {
      setLink(await load(true));
      setCopied(false);
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };
  return (
    <>
      <div className="space-link">
        <input
          aria-label={label}
          readOnly
          value={link.replace(/^https?:\/\//, "")}
          placeholder="Preparando link…"
          onFocus={(event) => event.target.select()}
        />
        <button disabled={!link || busy} onClick={() => void copy()}>
          {copied ? <Check size={16} /> : <Link size={16} />}
          <span aria-live="polite">{copied ? "Copiado" : "Copiar link"}</span>
        </button>
      </div>
      <div className="space-link-note">
        <span>
          {confirming
            ? "O link atual para de funcionar."
            : "Vale até você trocar."}
        </span>
        <button
          className="text-button"
          disabled={!link || busy}
          onBlur={() => setConfirming(false)}
          onClick={() => (confirming ? void renew() : setConfirming(true))}
        >
          {confirming ? "Confirmar troca" : "Trocar link"}
        </button>
      </div>
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
    </>
  );
}
