import {
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { SharingContext } from "./sharingContext";
import { EditorChromeContext } from "./editorChromeContext";
import { Copy, Moon, Share2, Sun, X } from "lucide-react";
import {
  collaborationEnabled,
  collaborationRpc,
  type Room,
  type Permission,
} from "./lib/collaboration";
const initialState = { room: null, online: [], error: "" };
const emptySubscribe = () => () => {};
const emptyState = () => initialState;
type Invite = {
  id: string;
  permissao: string;
  expira_em: string;
  revogado: boolean;
  aceito_por: string | null;
};
export function ThemeToggle() {
  const { theme, onToggleTheme } = useContext(EditorChromeContext);
  const label = theme === "dark" ? "Usar tema claro" : "Usar tema escuro";
  return (
    <button
      className="chrome-button theme-toggle"
      data-tool
      aria-label={label}
      title={label}
      onClick={onToggleTheme}
    >
      {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}
export function ShareControls() {
  const config = useContext(SharingContext);
  const state = useSyncExternalStore(
    config.controller?.subscribe || emptySubscribe,
    config.controller?.getState || emptyState,
  );
  const [open, setOpen] = useState(false);
  if (!collaborationEnabled) return null;
  const members =
    state.room?.participantes.filter((p) => state.online.includes(p.id)) || [];
  return (
    <div className="sharing-controls">
      <span
        className="sharing-avatars sr-only"
        aria-label={`${members.length} participantes online`}
      />
      <button
        className="chrome-button"
        aria-label="Compartilhar"
        onClick={() => setOpen(true)}
      >
        <Share2 size={16} />
        <span>Compartilhar</span>
      </button>
      {state.error && (
        <span className="sharing-warning" role="status">
          {state.error}
        </span>
      )}
      {open && <ShareDialog config={config} onClose={() => setOpen(false)} />}
    </div>
  );
}
function ShareDialog({
  config,
  onClose,
}: {
  config: React.ContextType<typeof SharingContext>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [permission, setPermission] = useState<"editor" | "visualizador">(
    "editor",
  );
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const owner = config.userId === config.ownerId;
  async function load() {
    const value = await collaborationRpc<Room>("drawly_sala", {
      p_id: config.id,
    });
    setRoom(value);
    if (owner) {
      const { client } = await import("./lib/supabase");
      const result = await client()
        .from("convites_quadro")
        .select("id,permissao,expira_em,revogado,aceito_por")
        .eq("quadro_id", config.id)
        .order("criado_em", { ascending: false })
        .limit(30);
      if (result.error) throw result.error;
      setInvites(result.data);
    }
  }
  useEffect(() => {
    ref.current?.showModal();
    let alive = true;
    void Promise.resolve()
      .then(load)
      .catch(() => {
        if (alive)
          setError(
            "Não foi possível consultar os acessos. Tente abrir novamente.",
          );
      });
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function action(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
      await config.controller?.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível alterar o compartilhamento. Verifique sua conexão e tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function invite() {
    await action(async () => {
      if (!(await config.onPrepare()))
        throw new Error(
          "Aguarde a sincronização atual antes de gerar o convite.",
        );
      try {
        const bytes = crypto.getRandomValues(new Uint8Array(32));
        const token = Array.from(bytes, (x) =>
          x.toString(16).padStart(2, "0"),
        ).join("");
        await collaborationRpc("drawly_criar_convite", {
          p_id: config.id,
          p_token: token,
          p_permissao: permission,
        });
        const url = new URL(import.meta.env.BASE_URL, location.origin);
        url.hash = `invite=${token}`;
        setLink(url.href);
        setCopied(false);
        config.onEnabled();
      } finally {
        config.onSettled();
      }
    });
  }
  return (
    <dialog
      ref={ref}
      className="share-dialog"
      aria-labelledby="share-title"
      onCancel={onClose}
      onClose={onClose}
    >
      <div className="share-dialog-heading">
        <h2 id="share-title">Compartilhar quadro</h2>
        <button
          className="icon-button"
          aria-label="Fechar compartilhamento"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <p>Somente pessoas autenticadas com acesso poderão abrir este quadro.</p>
      {owner && (
        <section>
          <label htmlFor="invite-permission">Permissão do convite</label>
          <div className="share-invite-row">
            <select
              id="invite-permission"
              value={permission}
              onChange={(e) =>
                setPermission(e.target.value as typeof permission)
              }
              disabled={busy}
            >
              <option value="editor">Pode editar</option>
              <option value="visualizador">Pode visualizar</option>
            </select>
            <button disabled={busy} onClick={() => void invite()}>
              Gerar convite
            </button>
          </div>
          <small>
            Uso único. Expira em 24 horas. Envie apenas à pessoa desejada.
          </small>
          {link && (
            <div className="share-link">
              <input aria-label="Link do convite" readOnly value={link} />
              <button
                className="secondary"
                aria-label="Copiar convite"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(link)
                    .then(() => setCopied(true))
                    .catch(() =>
                      setError("Copie o endereço no campo do convite."),
                    )
                }
              >
                <Copy size={16} />
                {copied ? "Copiado" : "Copiar"}
              </button>
            </div>
          )}
        </section>
      )}
      <section>
        <h3>Pessoas com acesso</h3>
        {!room && !error && <p>Carregando…</p>}
        {room?.participantes.map((p) => (
          <div key={p.id} className="share-member">
            <span>{p.nome}</span>
            {owner && p.id !== config.ownerId && !p.pela_pasta ? (
              <>
                <select
                  aria-label={`Permissão de ${p.nome}`}
                  value={p.permissao}
                  disabled={busy}
                  onChange={(e) =>
                    void action(async () => {
                      await collaborationRpc("drawly_alterar_acesso", {
                        p_id: config.id,
                        p_perfil: p.id,
                        p_permissao: e.target.value as Permission,
                      });
                    })
                  }
                >
                  <option value="editor">Editor</option>
                  <option value="visualizador">Visualizador</option>
                </select>
                <button
                  className="text-button danger-text"
                  disabled={busy}
                  onClick={() =>
                    void action(async () => {
                      await collaborationRpc("drawly_alterar_acesso", {
                        p_id: config.id,
                        p_perfil: p.id,
                        p_permissao: null,
                      });
                    })
                  }
                >
                  Revogar
                </button>
              </>
            ) : (
              <small>
                {p.permissao === "proprietario"
                  ? "Proprietário"
                  : p.pela_pasta
                    ? "Pelo Space"
                    : p.permissao === "editor"
                      ? "Editor"
                      : "Visualizador"}
              </small>
            )}
          </div>
        ))}
      </section>
      {owner &&
        invites.some(
          (i) =>
            !i.revogado && !i.aceito_por && new Date(i.expira_em) > new Date(),
        ) && (
          <section>
            <h3>Convites pendentes</h3>
            {invites
              .filter(
                (i) =>
                  !i.revogado &&
                  !i.aceito_por &&
                  new Date(i.expira_em) > new Date(),
              )
              .map((i) => (
                <div className="share-member" key={i.id}>
                  <small>
                    {i.permissao === "editor" ? "Editor" : "Visualizador"} · até{" "}
                    {new Date(i.expira_em).toLocaleString("pt-BR")}
                  </small>
                  <button
                    className="text-button danger-text"
                    disabled={busy}
                    onClick={() =>
                      void action(async () => {
                        await collaborationRpc("drawly_revogar_convite", {
                          p_id: i.id,
                        });
                      })
                    }
                  >
                    Revogar convite
                  </button>
                </div>
              ))}
          </section>
        )}
      {error && (
        <p role="alert" className="notice error">
          {error}
        </p>
      )}
    </dialog>
  );
}
