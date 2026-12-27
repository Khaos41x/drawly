import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { hasUpdate } from "./lib/update";

const EVERY = 10 * 60 * 1000;

/** Tells tabs left open that a new version is out. Reloading is the person's call: they may be drawing. */
export function UpdateNotice() {
  const [outdated, setOutdated] = useState(false);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (outdated) return;
    let last = Date.now();
    const check = async () => {
      if (document.hidden || Date.now() - last < 60_000) return;
      last = Date.now();
      if (await hasUpdate()) setOutdated(true);
    };
    const timer = setInterval(check, EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [outdated]);
  return (
    <div className="timer-notice-area update-notice-area" role="status">
      {outdated && !closed && (
        <div className="timer-notice">
          <img src="/brand/drawly-icon.svg" alt="" width={38} height={38} />
          <div>
            <strong>Saiu uma versão nova</strong>
            <span>Atualize para continuar com tudo funcionando.</span>
          </div>
          <button type="button" onClick={() => location.reload()}>
            Atualizar
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Fechar aviso"
            onClick={() => setClosed(true)}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
