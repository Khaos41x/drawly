import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Select } from "./Select";
import {
  closePage,
  pageAddress,
  pageOf,
  pageShows,
  publishPage,
  type PageLink,
  type PageShows,
} from "./lib/page";
import { friendlyError } from "./lib/supabase";
import { when } from "./lib/when";

const options = Object.entries(pageShows).map(([value, label]) => ({
  value: value as PageShows,
  label,
}));

/** A copy of the board that anyone with the link can read. */
export function PublicLink({
  id,
  onPrepare,
  onSettled,
}: {
  id: string;
  onPrepare: () => Promise<boolean>;
  onSettled: () => void;
}) {
  const [link, setLink] = useState<PageLink | null>();
  const [shows, setShows] = useState<PageShows>("os_dois");
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    pageOf(id)
      .then((found) => {
        if (!alive) return;
        setLink(found);
        if (found) setShows(found.mostra);
      })
      .catch((cause: unknown) => alive && setError(friendlyError(cause)));
    return () => {
      alive = false;
    };
  }, [id]);
  const run = async (name: string, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(name);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy("");
    }
  };
  const copy = async (found: PageLink) => {
    await navigator.clipboard.writeText(pageAddress(found)).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };
  const publish = (next: PageShows) =>
    run("publicar", async () => {
      try {
        if (!(await onPrepare()))
          throw new Error("Espere o quadro terminar de salvar.");
        const found = await publishPage(id, next);
        setLink(found);
        setShows(found.mostra);
        if (!link) await copy(found);
      } finally {
        onSettled();
      }
    });
  return (
    <section className="public-link">
      <h3>Link para ler</h3>
      {link === undefined && !error && <small role="status">Carregando…</small>}
      {link === null && (
        <>
          <div className="share-row">
            <Select
              label="O que o link mostra"
              value={shows}
              disabled={!!busy}
              options={options}
              onChange={setShows}
            />
            <button
              className="secondary"
              disabled={!!busy}
              onClick={() => void publish(shows)}
            >
              {busy ? "Criando…" : "Criar link"}
            </button>
          </div>
          <small>
            Quem tiver o link lê uma cópia, sem conta. Comentários e nomes da
            equipe ficam de fora.
          </small>
        </>
      )}
      {link && (
        <>
          <div className="share-link">
            <input
              aria-label="Link para ler"
              readOnly
              value={pageAddress(link)}
              onFocus={(event) => event.target.select()}
            />
            <button
              className="text-button"
              aria-label="Copiar link para ler"
              onClick={() => void copy(link)}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
          <div className="share-row">
            <Select
              label="O que o link mostra"
              value={shows}
              disabled={!!busy}
              options={options}
              onChange={(next) => void publish(next)}
            />
            <button
              className="text-button"
              disabled={!!busy}
              onClick={() => void publish(shows)}
            >
              {busy === "publicar" ? "Atualizando…" : "Atualizar"}
            </button>
            <button
              className="text-button danger-text"
              disabled={!!busy}
              onClick={() =>
                void run("desligar", async () => {
                  await closePage(id);
                  setLink(null);
                  setCopied(false);
                })
              }
            >
              Desligar
            </button>
          </div>
          <small role="status">
            Cópia de {when(link.publicado_em)}. O que mudar depois só aparece
            quando você atualizar.
          </small>
        </>
      )}
      {error && (
        <p role="alert" className="notice error">
          {error}
        </p>
      )}
    </section>
  );
}
