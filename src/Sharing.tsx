import { useContext, useEffect, useState, useSyncExternalStore } from "react";
import { SharingContext } from "./sharingContext";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  Globe,
  Link2,
  Share2,
  UserMinus,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";
import { PublicLink } from "./PublicLink";
import { friendlyError } from "./lib/supabase";
import {
  collaborationEnabled,
  collaborationRpc,
  type Room,
  type Permission,
} from "./lib/collaboration";
const initialState = { room: null, online: [], error: "" };
const emptySubscribe = () => () => {};
const emptyState = () => initialState;
type Way = "ler" | "visualizador" | "editor";
const ways: [Way, string, string, LucideIcon][] = [
  ["ler", "Só ler", "Uma página para qualquer pessoa, sem conta", Globe],
  ["visualizador", "Ver ao vivo", "Entra com a conta e não muda nada", Eye],
  [
    "editor",
    "Editar junto",
    "Entra com a conta e desenha com você",
    UsersRound,
  ],
];
type Invite = {
  id: string;
  permissao: string;
  expira_em: string;
  revogado: boolean;
  aceito_por: string | null;
};
export function ShareControls({ onPrint }: { onPrint?: () => void }) {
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
      {open && (
        <ShareDialog
          config={config}
          live={state.room}
          onPrint={onPrint}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
function ShareDialog({
  config,
  live,
  onPrint,
  onClose,
}: {
  config: React.ContextType<typeof SharingContext>;
  /** Changes when someone accepts an invite with this window open. */
  live: Room | null;
  onPrint?: () => void;
  onClose: () => void;
}) {
  const [room, setRoom] = useState<Room | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [way, setWay] = useState<Way>("ler");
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
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps
  async function action(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
      await config.controller?.refresh();
    } catch (cause) {
      setError(friendlyError(cause));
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
          p_permissao: way,
        });
        const url = new URL(import.meta.env.BASE_URL, location.origin);
        url.hash = `invite=${token}`;
        setLink(url.href);
        // Some browsers only copy from a click: the button stays there.
        setCopied(
          await navigator.clipboard.writeText(url.href).then(
            () => true,
            () => false,
          ),
        );
        config.onEnabled();
      } finally {
        config.onSettled();
      }
    });
  }
  const setAccess = (id: string, value: Permission | null) =>
    void action(() =>
      collaborationRpc("drawly_alterar_acesso", {
        p_id: config.id,
        p_perfil: id,
        p_permissao: value,
      }),
    );
  const pending = invites.filter(
    (item) =>
      !item.revogado &&
      !item.aceito_por &&
      new Date(item.expira_em) > new Date(),
  );
  return (
    <Dialog title="Compartilhar" className="share-dialog" onClose={onClose}>
      {owner && (
        <section>
          <div
            className="share-ways"
            role="radiogroup"
            aria-label="O que a pessoa pode fazer"
          >
            {ways.map(([value, label, hint, Icon]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="share-way"
                  value={value}
                  checked={way === value}
                  disabled={busy}
                  onChange={() => {
                    setWay(value);
                    setLink("");
                    setCopied(false);
                  }}
                />
                <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
                <span>
                  <strong>{label}</strong>
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </div>
          {way === "ler" ? (
            <PublicLink
              id={config.id}
              onPrepare={config.onPrepare}
              onSettled={config.onSettled}
            />
          ) : link ? (
            <div className="share-link">
              <input
                aria-label="Link do convite"
                readOnly
                value={link}
                onFocus={(event) => event.target.select()}
              />
              <button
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
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? "Copiado" : "Copiar"}
              </button>
            </div>
          ) : (
            <button
              className="share-create"
              disabled={busy}
              onClick={() => void invite()}
            >
              <Link2 size={16} aria-hidden="true" />
              {busy ? "Criando…" : "Criar convite"}
            </button>
          )}
          {way !== "ler" && (
            <small>
              {link
                ? way === "editor"
                  ? "Quem abrir este convite pode editar."
                  : "Quem abrir este convite só pode ver."
                : ""}{" "}
              Serve para uma pessoa e vale por 24 horas.
            </small>
          )}
        </section>
      )}
      {error && (
        <p role="alert" className="notice error">
          {error}
        </p>
      )}
      <section>
        <h3>Quem tem acesso</h3>
        {!room && !error && <small role="status">Carregando…</small>}
        {room?.participantes.map((person) => {
          const role =
            person.permissao === "proprietario"
              ? "Dono"
              : person.pela_pasta
                ? "Edita pelo Space"
                : person.permissao === "editor"
                  ? "Pode editar"
                  : "Pode ver";
          return (
            <div key={person.id} className="share-member">
              <Avatar id={person.id} name={person.nome} />
              <span>
                {person.nome}
                {person.id === config.userId && <small> (você)</small>}
              </span>
              {owner && person.id !== config.ownerId && !person.pela_pasta ? (
                <ActionMenu
                  className="text-button"
                  label={`Acesso de ${person.nome}: ${role}`}
                  disabled={busy}
                  items={[
                    {
                      label: "Pode editar",
                      checked: person.permissao === "editor",
                      onSelect: () => setAccess(person.id, "editor"),
                    },
                    {
                      label: "Pode ver",
                      checked: person.permissao === "visualizador",
                      onSelect: () => setAccess(person.id, "visualizador"),
                    },
                    {
                      icon: UserMinus,
                      label: "Tirar acesso",
                      danger: true,
                      onSelect: () => setAccess(person.id, null),
                    },
                  ]}
                >
                  {role}
                  <ChevronDown size={14} aria-hidden="true" />
                </ActionMenu>
              ) : (
                <small>{role}</small>
              )}
            </div>
          );
        })}
      </section>
      {owner && pending.length > 0 && (
        <section>
          <h3>Convites esperando</h3>
          {pending.map((item) => (
            <div className="share-member" key={item.id}>
              <span className="share-waiting" aria-hidden="true">
                <Link2 size={14} />
              </span>
              <span>
                {item.permissao === "editor" ? "Para editar" : "Para ver"}
                <small>
                  {" "}
                  até{" "}
                  {new Date(item.expira_em).toLocaleString("pt-BR", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              </span>
              <button
                className="text-button"
                disabled={busy}
                onClick={() =>
                  void action(() =>
                    collaborationRpc("drawly_revogar_convite", {
                      p_id: item.id,
                    }),
                  )
                }
              >
                Cancelar
              </button>
            </div>
          ))}
        </section>
      )}
      {onPrint && (
        <button
          className="text-button share-print"
          onClick={() => {
            onClose();
            // After the dialog leaves, or it would be in the page.
            setTimeout(onPrint, 60);
          }}
        >
          <Download size={16} aria-hidden="true" /> Baixar documento em PDF
        </button>
      )}
    </Dialog>
  );
}
