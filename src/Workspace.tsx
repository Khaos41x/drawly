import { useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowDownToLine,
  ChevronsUpDown,
  Folder,
  FolderInput,
  FolderPlus,
  KeyRound,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { ActionDialog, type Action } from "./ActionDialog";
import { ActionMenu, type MenuItem } from "./ActionMenu";
import { Avatar } from "./Avatar";
import { BoardPreview } from "./BoardPreview";
import { Brand } from "./Brand";
import { FolderPeople } from "./FolderPeople";
import { Friends } from "./Friends";
import { PasswordDialog } from "./PasswordDialog";
import { useFriends } from "./lib/friends";
import { spaceLink } from "./lib/space";
import type { useWorkspace } from "./useWorkspace";
import {
  createBoard,
  createFolder,
  deleteBoard,
  deleteFolder,
  renameFolder,
  saveBoard,
  updateBoard,
} from "./lib/cloud";
import { collaborationEnabled } from "./lib/features";
import { friendlyError, supabase } from "./lib/supabase";
import type { Board, Folder as FolderModel } from "./lib/model";

function changedAt(iso: string) {
  const date = new Date(iso);
  return date.toDateString() === new Date().toDateString()
    ? `Hoje, ${date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
    : date.toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
}

export function Workspace({
  session,
  workspace,
  selected,
  onSelect,
  onOpen,
  themeButton,
}: {
  session: Session;
  workspace: ReturnType<typeof useWorkspace>;
  selected: string;
  onSelect: (folder: string) => void;
  onOpen: (id: string) => void;
  themeButton: React.ReactNode;
}) {
  const { boards, folders, loading, error, setError, presence, reload } =
    workspace;
  const userId = session.user.id;
  const [search, setSearch] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [people, setPeople] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const name: string =
    session.user.user_metadata.full_name ||
    session.user.user_metadata.user_name ||
    "Sua conta";
  const email = session.user.email || "";

  const friends = useFriends(workspace.friendNews);
  const requests = friends.friends?.pedidos.length ?? 0;
  const friendStudying = !!friends.friends?.ranking.some(
    (person) => person.estudando && person.id !== userId,
  );
  const showFriends = selected === "friends" && collaborationEnabled;
  const folder = folders.find((item) => item.id === selected);
  const peopleFolder = folders.find((item) => item.id === people);
  const folderId = folder?.id ?? null;
  const sharedFolders = folders.filter((item) => item.membros);
  const ownFolders = folders.filter((item) => !item.membros);
  const visible = boards.filter(
    (board) =>
      (!folderId || board.pasta_id === folderId) &&
      board.titulo
        .toLocaleLowerCase("pt-BR")
        .includes(search.trim().toLocaleLowerCase("pt-BR")),
  );
  const online = (item: FolderModel) =>
    new Set((presence[item.id] || []).map((entry) => entry.user));
  const friendsIn = (board: Board) => {
    const item = folders.find((value) => value.id === board.pasta_id);
    const here = new Set(
      (presence[item?.id ?? ""] || [])
        .filter((entry) => entry.quadro === board.id)
        .map((entry) => entry.user),
    );
    return (item?.membros || []).filter(
      (member) => member.id !== userId && here.has(member.id),
    );
  };
  const selectFolder = (id: string) => {
    onSelect(id);
    setSearch("");
  };

  const newBoard = async () => {
    setBusy(true);
    setError("");
    try {
      onOpen((await createBoard("Sem título", folderId)).id);
    } catch (cause) {
      setError(friendlyError(cause));
      setBusy(false);
    }
  };
  const submit = async (value: string, destination: string | null) => {
    if (!action) return;
    if (action.kind === "rename")
      await updateBoard(action.board, value, action.board.pasta_id);
    if (action.kind === "move")
      await updateBoard(action.board, action.board.titulo, destination);
    if (action.kind === "delete") await deleteBoard(action.board);
    if (action.kind === "folder-rename")
      await renameFolder(action.folder.id, value);
    if (action.kind === "folder-delete") {
      await deleteFolder(action.folder.id);
      selectFolder("all");
    }
    if (action.kind === "folder-new") {
      const created = await createFolder(value);
      if (action.shared) await spaceLink(created.id);
      await reload();
      selectFolder(created.id);
      if (action.shared) setPeople(created.id);
    } else await reload();
    setAction(null);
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
        folderId,
      );
      await saveBoard(created, snapshot, crypto.randomUUID());
      onOpen(created.id);
    } catch (cause) {
      await reload();
      setError(
        `${friendlyError(cause)}${created ? " Um quadro vazio pode ter sido criado; o arquivo original permanece com você para tentar novamente." : ""}`,
      );
    } finally {
      setBusy(false);
      if (importInput.current) importInput.current.value = "";
    }
  };
  const logout = async () => {
    const result = await supabase?.auth.signOut();
    if (result?.error) setError(friendlyError(result.error));
  };

  const folderItems = (item: FolderModel): MenuItem[] => {
    const owner = item.proprietario_id === userId;
    const items: MenuItem[] = [];
    if (collaborationEnabled)
      items.push({
        icon: owner ? UserPlus : Users,
        label: owner ? "Convidar pessoas" : "Pessoas",
        onSelect: () => setPeople(item.id),
      });
    if (owner)
      items.push(
        {
          icon: Pencil,
          label: "Renomear",
          onSelect: () => setAction({ kind: "folder-rename", folder: item }),
        },
        {
          icon: Trash2,
          label: item.membros ? "Excluir Space" : "Excluir pasta",
          danger: true,
          onSelect: () => setAction({ kind: "folder-delete", folder: item }),
        },
      );
    return items;
  };
  const boardItems = (board: Board): MenuItem[] => {
    const remove: MenuItem = {
      icon: Trash2,
      label: board.estado === "excluindo" ? "Concluir exclusão" : "Excluir",
      danger: true,
      onSelect: () => setAction({ kind: "delete", board }),
    };
    if (board.estado === "excluindo") return [remove];
    return [
      {
        icon: Pencil,
        label: "Renomear",
        onSelect: () => setAction({ kind: "rename", board }),
      },
      {
        icon: FolderInput,
        label: "Mover para pasta",
        onSelect: () => setAction({ kind: "move", board }),
      },
      remove,
    ];
  };
  const folderRow = (item: FolderModel) => {
    const friends = [...online(item)].filter((id) => id !== userId).length;
    const Icon = item.membros ? Users : Folder;
    return (
      <div className="folder-row" key={item.id}>
        <button
          aria-current={selected === item.id ? "page" : undefined}
          className={selected === item.id ? "nav-item selected" : "nav-item"}
          onClick={() => selectFolder(item.id)}
        >
          <Icon size={17} aria-hidden="true" />
          <span className="truncate">{item.nome}</span>
          {friends > 0 && (
            <span
              className="online-dot"
              role="img"
              aria-label={`${friends} online`}
            />
          )}
        </button>
        <ActionMenu
          className="folder-menu icon-button"
          label={`Ações de ${item.nome}`}
          items={folderItems(item)}
        >
          <MoreHorizontal size={17} aria-hidden="true" />
        </ActionMenu>
      </div>
    );
  };
  const accountMenu = (className: string, children: React.ReactNode) => (
    <ActionMenu
      className={className}
      label="Menu da conta"
      header={
        <div className="menu-header">
          <strong className="truncate">{name}</strong>
          <span className="truncate">{email}</span>
        </div>
      }
      items={[
        {
          icon: KeyRound,
          label: "Alterar senha",
          onSelect: () => setChangingPassword(true),
        },
        { icon: LogOut, label: "Sair", onSelect: () => void logout() },
      ]}
    >
      {children}
    </ActionMenu>
  );

  return (
    <div className="workspace">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Organização dos quadros">
          <button
            className={
              !folder && !showFriends ? "nav-item selected" : "nav-item"
            }
            aria-current={!folder && !showFriends ? "page" : undefined}
            onClick={() => selectFolder("all")}
          >
            <LayoutGrid size={17} aria-hidden="true" />
            Todos os quadros
            <span className="nav-count">{boards.length}</span>
          </button>
          {collaborationEnabled && (
            <>
              <button
                className={showFriends ? "nav-item selected" : "nav-item"}
                aria-current={showFriends ? "page" : undefined}
                onClick={() => selectFolder("friends")}
              >
                <Trophy size={17} aria-hidden="true" />
                Amigos
                {requests > 0 ? (
                  <span
                    className="nav-count"
                    aria-label={`${requests} pedidos de amizade`}
                  >
                    {requests}
                  </span>
                ) : (
                  friendStudying && (
                    <span
                      className="online-dot"
                      role="img"
                      aria-label="Há amigos estudando"
                    />
                  )
                )}
              </button>
              <div className="sidebar-label">
                <h2>Spaces</h2>
                <button
                  className="icon-button"
                  aria-label="Novo Space"
                  title="Novo Space"
                  onClick={() =>
                    setAction({ kind: "folder-new", shared: true })
                  }
                >
                  <Plus size={16} />
                </button>
              </div>
              {sharedFolders.map(folderRow)}
              {!sharedFolders.length && !loading && (
                <p className="sidebar-hint">
                  Crie um Space e desenhe com seus amigos.
                </p>
              )}
            </>
          )}
          <div className="sidebar-label">
            <h2>Pastas</h2>
            <button
              className="icon-button"
              aria-label="Nova pasta"
              title="Nova pasta"
              onClick={() => setAction({ kind: "folder-new", shared: false })}
            >
              <Plus size={16} />
            </button>
          </div>
          {ownFolders.map(folderRow)}
          {!ownFolders.length && !loading && (
            <p className="sidebar-hint">Só você vê estas pastas.</p>
          )}
        </nav>
        {accountMenu(
          "account-button",
          <>
            <Avatar name={name} />
            <span className="truncate">{name}</span>
            <ChevronsUpDown size={14} aria-hidden="true" />
          </>,
        )}
      </aside>
      <main className="board-main">
        <div className="mobile-header">
          <Brand />
          {themeButton}
          {accountMenu("icon-button", <Avatar name={name} />)}
        </div>
        <div className="mobile-folders">
          <select
            aria-label="Escolher Space ou pasta"
            value={showFriends ? "friends" : (folderId ?? "all")}
            onChange={(event) => selectFolder(event.target.value)}
          >
            <option value="all">Todos os quadros</option>
            {collaborationEnabled && (
              <option value="friends">
                {requests ? `Amigos (${requests})` : "Amigos"}
              </option>
            )}
            {sharedFolders.length > 0 && (
              <optgroup label="Spaces">
                {sharedFolders.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                  </option>
                ))}
              </optgroup>
            )}
            {ownFolders.length > 0 && (
              <optgroup label="Pastas">
                {ownFolders.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          {folder && (
            <ActionMenu
              className="secondary"
              label={`Ações de ${folder.nome}`}
              items={folderItems(folder)}
            >
              <MoreHorizontal size={17} aria-hidden="true" />
            </ActionMenu>
          )}
          <button
            className="secondary"
            aria-label={collaborationEnabled ? "Novo Space" : "Nova pasta"}
            onClick={() =>
              setAction({ kind: "folder-new", shared: collaborationEnabled })
            }
          >
            <FolderPlus size={17} />
          </button>
        </div>
        {showFriends ? (
          <Friends userId={userId} data={friends} themeButton={themeButton} />
        ) : (
          <>
            <header className="page-heading">
              <div className="page-title">
                <h1>{folder?.nome || "Todos os quadros"}</h1>
                {folder && collaborationEnabled && (
                  <button
                    className="folder-people"
                    aria-label={`Pessoas em ${folder.nome}`}
                    onClick={() => setPeople(folder.id)}
                  >
                    {folder.membros ? (
                      <>
                        <span className="avatar-stack">
                          {folder.membros.slice(0, 5).map((member) => (
                            <Avatar
                              key={member.id}
                              name={member.nome}
                              offline={
                                member.id !== userId &&
                                !online(folder).has(member.id)
                              }
                            />
                          ))}
                        </span>
                        {folder.membros.length === 1
                          ? "Convidar"
                          : `${folder.membros.length} pessoas`}
                      </>
                    ) : (
                      <>
                        <UserPlus size={15} aria-hidden="true" />
                        Compartilhar
                      </>
                    )}
                  </button>
                )}
              </div>
              <div className="page-actions">
                <label className="search-field">
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="search"
                    placeholder="Buscar"
                    aria-label="Buscar quadros"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </label>
                <span className="desktop-theme">{themeButton}</span>
                <button
                  className="icon-button"
                  aria-label="Importar arquivo do Excalidraw"
                  title="Importar arquivo do Excalidraw"
                  disabled={busy}
                  onClick={() => importInput.current?.click()}
                >
                  <ArrowDownToLine size={18} />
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
                <button onClick={() => void newBoard()} disabled={busy}>
                  {busy ? (
                    <LoaderCircle size={17} className="spin" />
                  ) : (
                    <Plus size={17} />
                  )}
                  Novo quadro
                </button>
              </div>
            </header>
            {error && (
              <div className="notice error" role="alert">
                <span>{error}</span>
                <button className="text-button" onClick={() => void reload()}>
                  Tentar de novo
                </button>
              </div>
            )}
            {loading ? (
              <div
                className="board-grid"
                role="status"
                aria-label="Buscando quadros"
              >
                {[0, 1, 2].map((item) => (
                  <div key={item} className="board-preview loading" />
                ))}
              </div>
            ) : visible.length ? (
              <div className="board-grid">
                {visible.map((board) => {
                  const friends = friendsIn(board);
                  const location = folders.find(
                    (item) => item.id === board.pasta_id,
                  );
                  const author =
                    board.proprietario_id !== userId &&
                    location?.membros?.find(
                      (member) => member.id === board.proprietario_id,
                    )?.nome;
                  const deleting = board.estado === "excluindo";
                  return (
                    <article key={board.id} className="board-card">
                      <button
                        className="board-open"
                        disabled={deleting}
                        onClick={() => onOpen(board.id)}
                        aria-label={`Abrir ${board.titulo}`}
                      >
                        <BoardPreview id={board.id} revision={board.revisao} />
                      </button>
                      {friends.length > 0 && (
                        <div className="board-live">
                          {friends.slice(0, 3).map((friend) => (
                            <Avatar key={friend.id} name={friend.nome} />
                          ))}
                          <span className="truncate">
                            {friends.length === 1
                              ? `${friends[0].nome} está aqui`
                              : `${friends.length} pessoas aqui`}
                          </span>
                        </div>
                      )}
                      <div className="board-info">
                        <div>
                          <h3 className="truncate" title={board.titulo}>
                            {board.titulo}
                          </h3>
                          <p className="truncate">
                            {deleting
                              ? "Exclusão pendente"
                              : [
                                  changedAt(board.atualizado_em),
                                  author && `por ${author}`,
                                  !folder && location?.nome,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                          </p>
                        </div>
                        {board.proprietario_id === userId && (
                          <ActionMenu
                            className="icon-button"
                            label={`Ações do quadro ${board.titulo}`}
                            items={boardItems(board)}
                          >
                            <MoreHorizontal size={17} aria-hidden="true" />
                          </ActionMenu>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                <h2>
                  {search
                    ? "Nenhum quadro encontrado"
                    : folder
                      ? "Nenhum quadro aqui ainda"
                      : "Comece com um quadro em branco"}
                </h2>
                <p>
                  {search
                    ? "Tente outro nome."
                    : folder?.membros
                      ? "Crie o primeiro. Quem está no Space vê na hora."
                      : folder
                        ? "Crie um quadro ou mova um dos seus para cá."
                        : "Ele é salvo sozinho e abre em qualquer computador."}
                </p>
                {!search && (
                  <button onClick={() => void newBoard()} disabled={busy}>
                    Novo quadro
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </main>
      {action && (
        <ActionDialog
          action={action}
          folders={folders}
          onCancel={() => setAction(null)}
          onSubmit={submit}
        />
      )}
      {peopleFolder && !action && (
        <FolderPeople
          key={peopleFolder.id}
          folder={peopleFolder}
          userId={userId}
          online={online(peopleFolder).add(userId)}
          onChanged={reload}
          onClose={() => setPeople("")}
        />
      )}
      {changingPassword && (
        <PasswordDialog
          email={email}
          onClose={() => setChangingPassword(false)}
        />
      )}
    </div>
  );
}
