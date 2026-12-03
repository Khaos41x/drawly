import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowDownToLine,
  ArrowRight,
  Cloud,
  FilePenLine,
  Folder,
  FolderOpen,
  FolderPlus,
  Github,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { configured, friendlyError, supabase } from "./lib/supabase";
import {
  createBoard,
  createFolder,
  deleteBoard,
  deleteFolder,
  listWorkspace,
  renameFolder,
  saveBoard,
  updateBoard,
} from "./lib/cloud";
import type { Board, Folder as FolderModel } from "./lib/model";

const Editor = lazy(() => import("./Editor"));
type Action = {
  kind:
    | "new"
    | "rename"
    | "move"
    | "delete"
    | "folder-new"
    | "folder-rename"
    | "folder-delete";
  board?: Board;
  folder?: FolderModel;
};
function initialTheme(): "light" | "dark" {
  try {
    return localStorage.getItem("cloud-theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(configured);
  const [authError, setAuthError] = useState("");
  const [theme, setTheme] = useState(initialTheme);
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem("cloud-theme", theme);
    } catch {
      /* Theme still works without storage. */
    }
  }, [theme]);
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!alive) return;
        setSession(data.session);
        setChecking(false);
        if (error) setAuthError(friendlyError(error));
      })
      .catch((error: unknown) => {
        if (alive) {
          setAuthError(friendlyError(error));
          setChecking(false);
        }
      });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setChecking(false);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  const toggleTheme = () =>
    setTheme((current) => (current === "light" ? "dark" : "light"));
  const themeButton = (
    <button
      className="icon-button"
      onClick={toggleTheme}
      aria-label={theme === "light" ? "Usar tema escuro" : "Usar tema claro"}
    >
      {theme === "light" ? <Moon size={19} /> : <Sun size={19} />}
    </button>
  );
  if (checking)
    return (
      <main className="center-state">
        <LoaderCircle className="spin" />
        <p>Verificando sua sessão…</p>
      </main>
    );
  if (!session)
    return (
      <Login
        configured={configured}
        error={authError}
        onError={setAuthError}
        themeButton={themeButton}
      />
    );
  if (active)
    return (
      <Suspense
        fallback={
          <main className="center-state">
            <LoaderCircle className="spin" />
            <p>Abrindo editor…</p>
          </main>
        }
      >
        <Editor
          key={active}
          id={active}
          userId={session.user.id}
          theme={theme}
          onBack={() => setActive(null)}
          onOpen={setActive}
          onThemeChange={setTheme}
        />
      </Suspense>
    );
  return (
    <Workspace
      key={session.user.id}
      session={session}
      onOpen={setActive}
      themeButton={themeButton}
    />
  );
}

function Login({
  configured: ready,
  error,
  onError,
  themeButton,
}: {
  configured: boolean;
  error: string;
  onError: (value: string) => void;
  themeButton: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const login = async () => {
    if (!supabase) return;
    setBusy(true);
    onError("");
    const { error: loginError } = await supabase.auth.signInWithOAuth({
      provider: "github",
      options: {
        redirectTo: new URL(import.meta.env.BASE_URL, window.location.origin)
          .href,
      },
    });
    if (loginError) {
      onError(friendlyError(loginError));
      setBusy(false);
    }
  };
  return (
    <div className="login-page">
      <header className="public-header">
        <Brand />
        {themeButton}
      </header>
      <main className="login-content">
        <section className="login-copy">
          <h1>
            Suas ideias.
            <br />
            Sempre com você.
          </h1>
          <p>
            Desenhe com a liberdade do Excalidraw.
            <br className="desktop-only" /> Salve seus quadros na nuvem e
            continue de onde parou, em qualquer computador.
          </p>
          <button
            className="login-button"
            onClick={() => void login()}
            disabled={busy || !ready}
          >
            {busy ? (
              <LoaderCircle className="spin" size={20} />
            ) : (
              <Github size={20} />
            )}
            {busy ? "Abrindo o GitHub…" : "Entrar com GitHub"}
            {!busy && <ArrowRight size={19} />}
          </button>
          <small>
            Seu primeiro acesso cria uma conta. Seus quadros são privados.
          </small>
          {!ready && (
            <div className="notice" role="status">
              A conexão com a nuvem ainda não foi configurada. Consulte as
              instruções de instalação do projeto.
            </div>
          )}
          {error && (
            <div className="notice error" role="alert">
              {error}
            </div>
          )}
        </section>
        <section
          className="idea-preview"
          aria-label="Ilustração de um quadro digital"
        >
          <div className="preview-toolbar">
            <span />
            <span />
            <span />
            <i>Um lugar para suas próximas ideias</i>
          </div>
          <div className="preview-sheet">
            <span className="preview-caption">Tudo começa com um rabisco.</span>
            <div className="sketch-box">
              <span>uma ideia</span>
              <small>pequena, por enquanto</small>
            </div>
            <span className="sketch-arrow" aria-hidden="true">
              ↘
            </span>
            <div className="sketch-note">
              desenhar
              <br />
              experimentar
              <br />
              conectar
            </div>
            <div className="sketch-cloud">
              <Cloud size={29} />
              <span>salvo na nuvem</span>
            </div>
            <span className="preview-footer">
              Mais espaço para criar. Menos preocupação em perder.
            </span>
          </div>
        </section>
      </main>
      <footer className="public-footer">
        <span>Feito com o editor open source Excalidraw.</span>
        <span>Um quadro de cada vez.</span>
      </footer>
    </div>
  );
}

function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <FilePenLine size={23} />
      </span>
      <span>
        Excalidraw <em>Cloud</em>
      </span>
    </div>
  );
}

function FolderActions({
  folder,
  onAction,
}: {
  folder: FolderModel;
  onAction: (action: Action) => void;
}) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const openAction = (kind: "folder-rename" | "folder-delete") => {
    menu.current?.hidePopover();
    onAction({ kind, folder });
  };
  return (
    <>
      <button
        className="folder-menu icon-button"
        popoverTarget={id}
        aria-label={`Ações da pasta ${folder.nome}`}
        aria-haspopup="menu"
        title="Ações da pasta"
        onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          if (menu.current) {
            menu.current.style.left = `${Math.max(8, Math.min(bounds.right - 208, window.innerWidth - 216))}px`;
            menu.current.style.top = `${Math.max(8, Math.min(bounds.bottom + 5, window.innerHeight - 112))}px`;
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            event.currentTarget.click();
          }
        }}
      >
        <MoreHorizontal size={17} aria-hidden="true" />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        className="folder-actions-popover"
        aria-label={`Ações da pasta ${folder.nome}`}
        onToggle={(event) => {
          if (event.currentTarget.matches(":popover-open"))
            event.currentTarget
              .querySelector<HTMLButtonElement>("button")
              ?.focus();
        }}
        onKeyDown={(event) => {
          const buttons = Array.from(
            event.currentTarget.querySelectorAll("button"),
          );
          const index = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? buttons.length - 1
                  : (index +
                      (event.key === "ArrowDown" ? 1 : -1) +
                      buttons.length) %
                    buttons.length;
            buttons[next]?.focus();
          }
        }}
      >
        <button
          role="menuitem"
          className="text-button"
          onClick={() => openAction("folder-rename")}
        >
          <Pencil size={15} aria-hidden="true" /> Renomear
        </button>
        <button
          role="menuitem"
          className="text-button danger-text"
          onClick={() => openAction("folder-delete")}
        >
          <Trash2 size={15} aria-hidden="true" /> Excluir pasta
        </button>
      </div>
    </>
  );
}

function Workspace({
  session,
  onOpen,
  themeButton,
}: {
  session: Session;
  onOpen: (id: string) => void;
  themeButton: React.ReactNode;
}) {
  const [boards, setBoards] = useState<Board[]>([]);
  const [folders, setFolders] = useState<FolderModel[]>([]);
  const [selected, setSelected] = useState("all");
  const [search, setSearch] = useState("");
  const selectFolder = (id: string) => {
    setSelected(id);
    setSearch("");
  };
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const load = async () => {
    setLoading(true);
    try {
      const workspace = await listWorkspace();
      setBoards(workspace.boards);
      setFolders(workspace.folders);
      setError("");
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    let cancelled = false;
    void listWorkspace()
      .then((workspace) => {
        if (!cancelled) {
          setBoards(workspace.boards);
          setFolders(workspace.folders);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(friendlyError(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const selectedFolder = folders.find((folder) => folder.id === selected);
  const title = selectedFolder?.nome || "Meus quadros";
  const visible = boards.filter(
    (board) =>
      (selected === "all" || board.pasta_id === selected) &&
      board.titulo
        .toLocaleLowerCase("pt-BR")
        .includes(search.toLocaleLowerCase("pt-BR")),
  );
  const submit = async (value: string, folderId: string | null) => {
    if (!action) return;
    setBusy(true);
    try {
      if (action.kind === "new") {
        const board = await createBoard(
          value,
          selected !== "all" ? selected : null,
        );
        setAction(null);
        onOpen(board.id);
        return;
      }
      if (action.kind === "rename" && action.board)
        await updateBoard(action.board, value, action.board.pasta_id);
      if (action.kind === "move" && action.board)
        await updateBoard(action.board, action.board.titulo, folderId);
      if (action.kind === "delete" && action.board)
        await deleteBoard(action.board);
      if (action.kind === "folder-new") {
        const folder = await createFolder(value);
        selectFolder(folder.id);
      }
      if (action.kind === "folder-rename" && action.folder)
        await renameFolder(action.folder.id, value);
      if (action.kind === "folder-delete" && action.folder) {
        await deleteFolder(action.folder.id);
        selectFolder("all");
      }
      setAction(null);
      await load();
    } finally {
      setBusy(false);
    }
  };
  const importFile = async (file: File) => {
    setBusy(true);
    setError("");
    let created: Board | null = null;
    try {
      const { importScene } = await import("./lib/scene");
      const snapshot = await importScene(file);
      created = await createBoard(
        file.name.replace(/\.excalidraw$|\.json$/i, "").slice(0, 200) ||
          "Quadro importado",
        selected !== "all" ? selected : null,
      );
      await saveBoard(created, snapshot, crypto.randomUUID());
      onOpen(created.id);
    } catch (cause) {
      await load();
      setError(
        `${friendlyError(cause)}${created ? " Um quadro vazio pode ter sido criado; o arquivo original permanece com você para tentar novamente." : ""}`,
      );
    } finally {
      setBusy(false);
      if (importInput.current) importInput.current.value = "";
    }
  };
  const logout = async () => {
    if (!supabase) return;
    setLoggingOut(true);
    const result = await supabase.auth.signOut();
    if (result.error) setError(friendlyError(result.error));
    setLoggingOut(false);
  };
  const name =
    session.user.user_metadata.full_name ||
    session.user.user_metadata.user_name ||
    "Sua conta";
  return (
    <div className="workspace">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Organização dos quadros">
          <button
            className={selected === "all" ? "nav-item selected" : "nav-item"}
            aria-current={selected === "all" ? "page" : undefined}
            onClick={() => selectFolder("all")}
          >
            <LayoutGrid size={18} />
            Todos os quadros<span>{boards.length}</span>
          </button>
          <div className="sidebar-label">
            <span>PASTAS</span>
            <button
              className="icon-button"
              aria-label="Nova pasta"
              onClick={() => setAction({ kind: "folder-new" })}
            >
              <FolderPlus size={17} />
            </button>
          </div>
          <div className="folder-navigation">
            {folders.map((folder) => (
              <div className="folder-row" key={folder.id}>
                <button
                  aria-current={selected === folder.id ? "page" : undefined}
                  className={
                    selected === folder.id ? "nav-item selected" : "nav-item"
                  }
                  onClick={() => selectFolder(folder.id)}
                >
                  <Folder size={18} />
                  <span className="truncate">{folder.nome}</span>
                </button>
                <FolderActions folder={folder} onAction={setAction} />
              </div>
            ))}
            {!folders.length && (
              <p className="sidebar-hint">
                Organize suas ideias
                <br />
                em pastas.
              </p>
            )}
          </div>
        </nav>
        <div className="sidebar-bottom">
          <Cloud size={19} />
          <p>
            Um espaço só seu.
            <br />
            <span>Quadros privados na nuvem.</span>
          </p>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="workspace-header">
          <span className="mobile-brand">Excalidraw Cloud</span>
          <span className="workspace-location">Seus quadros</span>
          <div className="header-spacer" />
          {themeButton}
          <span className="account-name" title={name}>
            <span className="account-avatar" aria-hidden="true">
              {String(name).trim().slice(0, 1).toLocaleUpperCase("pt-BR")}
            </span>
            <span className="truncate">{name}</span>
          </span>
          <button
            className="icon-button"
            aria-label="Sair da conta"
            disabled={loggingOut}
            onClick={() => void logout()}
          >
            <LogOut size={18} />
          </button>
        </header>
        <main className="board-main">
          <div className="page-heading">
            <div>
              <h1>{title}</h1>
              <p>
                {selectedFolder
                  ? "Os quadros desta pasta, em um só lugar."
                  : "Guarde suas ideias. Volte quando quiser."}
              </p>
            </div>
            <button onClick={() => setAction({ kind: "new" })} disabled={busy}>
              <Plus size={18} />
              Novo quadro
            </button>
          </div>
          <div className="mobile-folders">
            <select
              aria-label="Escolher pasta"
              value={selected}
              onChange={(event) => selectFolder(event.target.value)}
            >
              <option value="all">Todos os quadros</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.nome}
                </option>
              ))}
            </select>
            {selectedFolder && (
              <FolderActions folder={selectedFolder} onAction={setAction} />
            )}
            <button
              className="secondary"
              onClick={() => setAction({ kind: "folder-new" })}
            >
              <FolderPlus size={17} />
              Nova pasta
            </button>
          </div>
          <div className="list-toolbar">
            <label className="search-field">
              <Search size={17} />
              <input
                placeholder="Buscar nos seus quadros"
                aria-label="Buscar quadros"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <div className="list-actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => importInput.current?.click()}
              >
                {busy ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <ArrowDownToLine size={17} />
                )}
                Importar
              </button>
              <input
                ref={importInput}
                type="file"
                hidden
                accept=".excalidraw,.json"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void importFile(file);
                }}
              />
            </div>
          </div>
          {error && (
            <div className="notice error" role="alert">
              <span>{error}</span>
              <button className="text-button" onClick={() => void load()}>
                Atualizar lista
              </button>
            </div>
          )}
          {loading ? (
            <div className="center-state inline-state">
              <LoaderCircle className="spin" />
              <p>Buscando seus quadros…</p>
            </div>
          ) : visible.length ? (
            <div className="board-grid">
              {visible.map((board) => (
                <article key={board.id} className="board-card">
                  <button
                    className="board-open"
                    disabled={board.estado === "excluindo"}
                    onClick={() => onOpen(board.id)}
                    aria-label={`Abrir ${board.titulo}`}
                  >
                    <span className="board-open-top" aria-hidden="true">
                      <FilePenLine size={23} strokeWidth={1.5} />
                      <ArrowRight size={17} />
                    </span>
                    <span className="board-name" title={board.titulo}>
                      {board.titulo}
                    </span>
                    <span className="board-folder truncate">
                      {board.estado === "excluindo" ? (
                        "Exclusão pendente"
                      ) : (
                        <>
                          <Folder size={13} aria-hidden="true" />
                          <span className="truncate">
                            {folders.find(
                              (folder) => folder.id === board.pasta_id,
                            )?.nome || "Fora de pastas"}
                          </span>
                        </>
                      )}
                    </span>
                  </button>
                  <div className="board-card-body">
                    <time
                      dateTime={board.atualizado_em}
                      title="Última alteração"
                    >
                      {new Date(board.atualizado_em).toLocaleDateString(
                        "pt-BR",
                        { day: "2-digit", month: "short" },
                      )}
                    </time>
                    <div className="card-actions">
                      {board.estado === "ativo" && (
                        <>
                          <button
                            className="icon-button"
                            title="Renomear quadro"
                            aria-label={`Renomear ${board.titulo}`}
                            onClick={() => setAction({ kind: "rename", board })}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            className="icon-button"
                            title="Mover para pasta"
                            aria-label={`Mover ${board.titulo}`}
                            onClick={() => setAction({ kind: "move", board })}
                          >
                            <FolderOpen size={15} />
                          </button>
                        </>
                      )}
                      <button
                        className="icon-button danger-text"
                        title={
                          board.estado === "excluindo"
                            ? "Concluir exclusão"
                            : "Excluir quadro"
                        }
                        aria-label={`${board.estado === "excluindo" ? "Concluir exclusão de" : "Excluir"} ${board.titulo}`}
                        onClick={() => setAction({ kind: "delete", board })}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-paper">
                <FilePenLine size={37} strokeWidth={1.25} />
                <span />
              </div>
              <h2>
                {search
                  ? "Nenhum quadro encontrado"
                  : selectedFolder
                    ? "Esta pasta ainda está vazia"
                    : "Dê espaço à próxima ideia"}
              </h2>
              <p>
                {search
                  ? "Experimente buscar por outro título."
                  : selectedFolder
                    ? "Crie um quadro aqui ou mova um dos seus quadros para esta pasta."
                    : "Um rascunho, um mapa, um plano. Seu primeiro quadro pode ser o começo de qualquer coisa."}
              </p>
              {!search && (
                <button onClick={() => setAction({ kind: "new" })}>
                  <Plus size={17} />
                  Criar um quadro
                </button>
              )}
            </div>
          )}
          <footer className="workspace-footer">
            <Cloud size={14} />
            <span>
              Seus quadros sincronizados ficam disponíveis em outros
              dispositivos.
            </span>
          </footer>
        </main>
      </div>
      {action && (
        <ActionDialog
          key={`${action.kind}-${action.board?.id || action.folder?.id || ""}`}
          action={action}
          folders={folders}
          busy={busy}
          onCancel={() => setAction(null)}
          onSubmit={submit}
        />
      )}
    </div>
  );
}

function ActionDialog({
  action,
  folders,
  busy,
  onCancel,
  onSubmit,
}: {
  action: Action;
  folders: FolderModel[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (value: string, folder: string | null) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(
    action.board?.titulo ||
      action.folder?.nome ||
      (action.kind === "new" ? "Sem título" : ""),
  );
  const [folderId, setFolderId] = useState(action.board?.pasta_id || "");
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const deleting = action.kind === "delete" || action.kind === "folder-delete";
  const title: Record<Action["kind"], string> = {
    new: "Um novo quadro",
    rename: "Renomear quadro",
    move: "Mover quadro",
    delete: "Excluir este quadro?",
    "folder-new": "Nova pasta",
    "folder-rename": "Renomear pasta",
    "folder-delete": "Excluir esta pasta?",
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      await onSubmit(value.trim(), folderId || null);
    } catch (cause) {
      setError(friendlyError(cause));
    }
  };
  return (
    <dialog
      ref={dialog}
      className="action-dialog"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <form onSubmit={(event) => void submit(event)}>
        <div className="dialog-heading">
          <h2>{title[action.kind]}</h2>
          <button
            className="icon-button"
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Fechar"
          >
            <X size={19} />
          </button>
        </div>
        {deleting ? (
          <p>
            {action.kind === "delete" ? (
              <>
                O quadro <strong>{action.board?.titulo}</strong> e suas imagens
                serão removidos permanentemente. Esta ação não pode ser
                desfeita.
              </>
            ) : (
              <>
                A pasta <strong>{action.folder?.nome}</strong> será removida.
                Seus quadros serão preservados em “Todos os quadros”.
              </>
            )}
          </p>
        ) : action.kind === "move" ? (
          <label>
            Pasta
            <select
              autoFocus
              value={folderId}
              onChange={(event) => setFolderId(event.target.value)}
            >
              <option value="">Nenhuma pasta</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.nome}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label>
            {action.kind.startsWith("folder")
              ? "Nome da pasta"
              : "Título do quadro"}
            <input
              autoFocus
              required
              maxLength={action.kind.startsWith("folder") ? 100 : 200}
              value={value}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
        )}
        {error && (
          <div className="notice error" role="alert">
            {error}
          </div>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            className={deleting ? "danger" : ""}
            disabled={
              busy || (!deleting && action.kind !== "move" && !value.trim())
            }
          >
            {busy && <LoaderCircle size={16} className="spin" />}
            {busy
              ? "Aguarde…"
              : deleting
                ? "Excluir"
                : action.kind === "new"
                  ? "Criar quadro"
                  : "Salvar"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
