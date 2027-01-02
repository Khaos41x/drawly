import { FaceDialog } from "./FaceDialog";
import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  CopyPlus,
  ChevronDown,
  ChevronsUpDown,
  FileText,
  Folder,
  FolderInput,
  Frame,
  House,
  KeyRound,
  Smile,
  CircleHelp,
  LogOut,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SquareKanban,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { ActionDialog, type Action } from "./ActionDialog";
import { AiFace, Scene } from "./Art";
import { ActionMenu, type MenuItem } from "./ActionMenu";
import { AiPage } from "./AiPage";
import { Avatar } from "./Avatar";
import { Brand } from "./Brand";
import { FolderPeople } from "./FolderPeople";
import { Friends } from "./Friends";
import { Home } from "./Home";
import { InboxPage } from "./InboxPage";
import { KanbanList } from "./KanbanList";
import { KanbanPage } from "./KanbanPage";
import { PasswordDialog } from "./PasswordDialog";
import { SearchDialog } from "./SearchDialog";
import { useAiLink, useAiSettings } from "./lib/ai";
import { useInbox } from "./lib/comments";
import { createDocument } from "./lib/document";
import { useFriends } from "./lib/friends";
import {
  changeKanban,
  copyKanban,
  createKanban,
  deleteKanban,
  moveKanban,
  putAway,
  rename,
  type KanbanInfo,
} from "./lib/kanban";
import { startWith } from "./lib/phone";
import type { Found, Target } from "./lib/search";
import { PhoneHome } from "./PhoneHome";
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
  onOpen: (id: string, target?: Target) => void;
  themeButton: React.ReactNode;
}) {
  const {
    boards,
    folders,
    kanbans,
    loading,
    error,
    setError,
    presence,
    reload,
  } = workspace;
  const userId = session.user.id;
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [people, setPeople] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [changingFace, setChangingFace] = useState(false);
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
  const kanbanId = selected.startsWith("kanban:") ? selected.slice(7) : "";
  const kanban = kanbans.find((item) => item.id === kanbanId);
  const kanbanFolder = folders.find(
    (item) =>
      item.id ===
      (kanban?.pasta_id ??
        boards.find((board) => board.id === kanban?.quadro_id)?.pasta_id),
  );
  const showKanbans = selected === "kanban" || !!kanbanId;
  const showInbox = selected === "comments";
  const inbox = useInbox(workspace.commentNews);
  const unread = inbox.items?.filter((item) => item.novo).length ?? 0;
  const showAi = selected === "ia";
  const { computers } = useAiLink(userId);
  const aiOn = useAiSettings(userId).hasKey || computers.length > 0;
  const home = !folder && !showFriends && !showKanbans && !showInbox && !showAi;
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
  // The Kanban that was just created, and opens asking for its name.
  const [fresh, setFresh] = useState("");
  const selectFolder = (id: string) => {
    onSelect(id);
    setFresh("");
    setFound("");
  };
  const openKanban = (id: string) => selectFolder(`kanban:${id}`);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const openFound = (item: Found, term: string) => {
    setSearching(false);
    if (item.tipo === "kanban") {
      openKanban(item.alvo);
      setFound(term);
    } else if (item.quadro_id)
      onOpen(
        item.quadro_id,
        item.tipo === "comentario"
          ? { kind: "comment", id: item.alvo }
          : { kind: item.tipo === "documento" ? "document" : "text", term },
      );
  };

  const create = async (make: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await make();
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
    }
  };
  const newBoard = () =>
    create(async () => onOpen((await createBoard("Sem título", folderId)).id));
  /** On the phone a board starts from a sentence or a photo. */
  const begin = async ({ text, photo }: { text: string; photo?: string }) => {
    const title = photo ? "Do papel" : text;
    const { id } = await createBoard(
      title.length > 60 ? `${title.slice(0, 57).trimEnd()}…` : title,
      folderId,
    ).catch((cause: unknown) => {
      setError(friendlyError(cause));
      throw cause;
    });
    startWith({ board: id, text, photo });
    onOpen(id);
  };
  /** Asked on Otto's page: a new board, which he names himself. */
  const beginOtto = async (text: string, photo: string) => {
    try {
      const { id } = await createBoard("Sem título", null);
      startWith({ board: id, text, photo: photo || undefined });
      onOpen(id);
      return true;
    } catch (cause) {
      setError(friendlyError(cause));
      return false;
    }
  };
  const places = [
    {
      items: [
        { id: "all", label: "Início" },
        { id: "kanban", label: "Kanban" },
        {
          id: "comments",
          label: "Comentários",
          note: unread ? String(unread) : undefined,
        },
        ...(collaborationEnabled
          ? [
              {
                id: "friends",
                label: "Amigos",
                note: requests ? String(requests) : undefined,
              },
            ]
          : []),
        { id: "ia", label: "Otto", note: aiOn ? "ligado" : undefined },
      ],
    },
    ...[
      { title: "Spaces", items: sharedFolders },
      { title: "Pastas", items: ownFolders },
    ]
      .filter(({ items }) => items.length)
      .map(({ title, items }) => ({
        title,
        items: items.map((item) => ({ id: item.id, label: item.nome })),
      })),
    {
      items: [
        {
          id: "novo-space",
          label: collaborationEnabled ? "Novo Space" : "Nova pasta",
        },
      ],
    },
  ];
  const newDocument = () =>
    create(async () => onOpen(await createDocument("Sem título", folderId)));
  const newKanban = () =>
    create(async () => {
      const created = await createKanban("Novo Kanban", { pasta: folderId });
      await reload();
      openKanban(created.id);
      setFresh(created.id);
    });
  const submit = async (value: string, destination: string | null) => {
    if (!action) return;
    if (action.kind === "rename")
      await updateBoard(action.board, value, action.board.pasta_id);
    if (action.kind === "move")
      await updateBoard(action.board, action.board.titulo, destination);
    if (action.kind === "delete") await deleteBoard(action.board);
    if (action.kind === "kanban-rename")
      await changeKanban(action.kanban.id, rename(value));
    if (action.kind === "kanban-move")
      await moveKanban(action.kanban, destination);
    if (action.kind === "kanban-delete") {
      await deleteKanban(action.kanban.id);
      if (kanbanId) selectFolder("kanban");
    }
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
  const kanbanItems = (item: KanbanInfo): MenuItem[] => {
    const owner = item.proprietario_id === userId;
    const away = !!item.arquivado;
    return [
      {
        icon: Pencil,
        label: "Renomear",
        onSelect: () => setAction({ kind: "kanban-rename", kanban: item }),
      },
      {
        icon: CopyPlus,
        label: "Duplicar",
        onSelect: () =>
          void create(async () => {
            await copyKanban(item);
            await reload();
            if (kanbanId) selectFolder("kanban");
          }),
      },
      ...(owner
        ? [
            {
              icon: FolderInput,
              label: "Mover para pasta",
              onSelect: () => setAction({ kind: "kanban-move", kanban: item }),
            },
          ]
        : []),
      {
        icon: away ? ArchiveRestore : Archive,
        label: away ? "Trazer de volta" : "Arquivar",
        onSelect: () =>
          void create(async () => {
            await changeKanban(item.id, putAway(!away));
            await reload();
            if (kanbanId && !away) selectFolder("kanban");
          }),
      },
      ...(owner
        ? [
            {
              icon: Trash2,
              label: "Excluir",
              danger: true,
              onSelect: () =>
                setAction({ kind: "kanban-delete", kanban: item }),
            },
          ]
        : []),
    ];
  };
  const folderRow = (item: FolderModel) => {
    const here = online(item);
    const friends = (item.membros ?? []).filter(
      (member) => member.id !== userId && here.has(member.id),
    );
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
          {friends.length > 0 && (
            <span
              className="avatar-stack"
              role="img"
              aria-label={`${friends.length} online`}
            >
              {friends.slice(0, 3).map((person) => (
                <Avatar key={person.id} id={person.id} name={person.nome} />
              ))}
            </span>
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
          icon: Smile,
          label: "Trocar meu rosto",
          onSelect: () => setChangingFace(true),
        },
        {
          icon: KeyRound,
          label: "Alterar senha",
          onSelect: () => setChangingPassword(true),
        },
        {
          icon: CircleHelp,
          label: "Ajuda",
          onSelect: () => void window.open("/ajuda", "_blank", "noopener"),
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
        <button className="search-button" onClick={() => setSearching(true)}>
          <Search size={16} aria-hidden="true" />
          Buscar
          <kbd>Ctrl K</kbd>
        </button>
        <nav aria-label="Organização">
          <button
            className={home ? "nav-item selected" : "nav-item"}
            aria-current={home ? "page" : undefined}
            onClick={() => selectFolder("all")}
          >
            <House size={17} aria-hidden="true" />
            Início
          </button>
          <button
            className={showKanbans ? "nav-item selected" : "nav-item"}
            aria-current={showKanbans ? "page" : undefined}
            onClick={() => selectFolder("kanban")}
          >
            <SquareKanban size={17} aria-hidden="true" />
            Kanban
          </button>
          <button
            className={showInbox ? "nav-item selected" : "nav-item"}
            aria-current={showInbox ? "page" : undefined}
            onClick={() => selectFolder("comments")}
          >
            <MessageCircle size={17} aria-hidden="true" />
            Comentários
            {unread > 0 && (
              <strong className="nav-count" aria-label={`${unread} novos`}>
                {unread}
              </strong>
            )}
          </button>
          {collaborationEnabled && (
            <>
              <button
                className={showFriends ? "nav-item selected" : "nav-item"}
                aria-current={showFriends ? "page" : undefined}
                onClick={() => selectFolder("friends")}
              >
                <Users size={17} aria-hidden="true" />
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
            </>
          )}
          <button
            className={showAi ? "nav-item selected" : "nav-item"}
            aria-current={showAi ? "page" : undefined}
            onClick={() => selectFolder("ia")}
          >
            <AiFace size={20} />
            Otto
            {aiOn && (
              <span className="nav-count nav-on">
                <span className="online-dot" />
                ligado
              </span>
            )}
          </button>
          {collaborationEnabled && (
            <>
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
            <Avatar id={userId} name={name} />
            <span className="truncate">{name}</span>
            <ChevronsUpDown size={14} aria-hidden="true" />
          </>,
        )}
      </aside>
      <main className="board-main">
        <div className="mobile-header">
          <Brand />
          <button
            className="icon-button"
            aria-label="Buscar em tudo"
            onClick={() => setSearching(true)}
          >
            <Search size={19} />
          </button>
          {themeButton}
          {accountMenu("icon-button", <Avatar id={userId} name={name} />)}
        </div>
        {folder && (
          <div className="mobile-folders">
            <ActionMenu
              className="secondary"
              label={`Ações de ${folder.nome}`}
              items={folderItems(folder)}
            >
              <MoreHorizontal size={17} aria-hidden="true" />
            </ActionMenu>
          </div>
        )}
        {kanbanId && error && (
          <div className="notice error" role="alert">
            {error}
          </div>
        )}
        {showFriends ? (
          <Friends userId={userId} data={friends} themeButton={themeButton} />
        ) : showAi ? (
          <AiPage userId={userId} onOpenBoard={onOpen} onBegin={beginOtto} />
        ) : showInbox ? (
          <InboxPage
            inbox={inbox}
            onOpen={(board, thread) =>
              onOpen(board, { kind: "comment", id: thread })
            }
          />
        ) : kanbanId ? (
          <KanbanPage
            key={kanbanId}
            id={kanbanId}
            place={kanbanFolder?.nome}
            people={kanbanFolder?.membros ?? [{ id: userId, nome: name }]}
            boards={boards.filter((board) => board.estado === "ativo")}
            highlight={found}
            onOpenBoard={onOpen}
            onBack={() => selectFolder("kanban")}
            fresh={fresh === kanbanId}
            itemsOf={kanbanItems}
          />
        ) : (
          <>
            <header className="page-heading">
              <div className="page-title">
                <h1>{folder?.nome || (showKanbans ? "Kanban" : "Início")}</h1>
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
                              id={member.id}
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
                <span className="desktop-theme">{themeButton}</span>
                {!showKanbans && (
                  <button
                    className="text-button import-button"
                    title="Importar arquivo .excalidraw"
                    disabled={busy}
                    onClick={() => importInput.current?.click()}
                  >
                    <ArrowDownToLine size={17} aria-hidden="true" />
                    Importar
                  </button>
                )}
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
                {showKanbans ? (
                  <button onClick={() => void newKanban()} disabled={busy}>
                    <Plus size={17} aria-hidden="true" />
                    Novo Kanban
                  </button>
                ) : (
                  <ActionMenu
                    className="new-button"
                    label="Novo"
                    items={[
                      {
                        icon: Frame,
                        label: "Quadro",
                        onSelect: () => void newBoard(),
                      },
                      {
                        icon: FileText,
                        label: "Documento",
                        onSelect: () => void newDocument(),
                      },
                      {
                        icon: SquareKanban,
                        label: "Kanban",
                        onSelect: () => void newKanban(),
                      },
                    ]}
                  >
                    Novo
                    <ChevronDown size={16} aria-hidden="true" />
                  </ActionMenu>
                )}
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
            ) : showKanbans ? (
              kanbans.length ? (
                <KanbanList
                  kanbans={kanbans}
                  placeOf={(item) =>
                    boards.find((board) => board.id === item.quadro_id)
                      ?.titulo ??
                    folders.find((value) => value.id === item.pasta_id)?.nome
                  }
                  itemsOf={kanbanItems}
                  onOpen={openKanban}
                />
              ) : (
                <Scene art="kanban" title="O que falta fazer?">
                  <p>
                    Um Kanban criado aqui também entra nos seus quadros. Mudou
                    em um lugar, mudou no outro.
                  </p>
                  <button onClick={() => void newKanban()} disabled={busy}>
                    Novo Kanban
                  </button>
                </Scene>
              )
            ) : (
                folder
                  ? boards.some((board) => board.pasta_id === folder.id) ||
                    kanbans.some((item) => item.pasta_id === folder.id)
                  : boards.length + kanbans.length > 0
              ) ? (
              <Home
                key={folderId ?? "all"}
                boards={boards}
                kanbans={kanbans}
                folders={folders}
                folder={folder}
                userId={userId}
                userName={name}
                friendsIn={friendsIn}
                boardItems={boardItems}
                kanbanItems={kanbanItems}
                onOpen={onOpen}
                onOpenKanban={openKanban}
              />
            ) : (
              <Scene
                art={folder?.membros ? "junto" : folder ? "nada" : "primeiro"}
                title={folder ? "Nada aqui ainda" : "Pendure o primeiro quadro"}
              >
                <p>
                  {folder?.membros
                    ? "Crie o primeiro quadro. Quem está no Space vê na hora."
                    : folder
                      ? "Crie um quadro ou mova um dos seus para cá."
                      : "Um rabisco já basta para começar."}
                </p>
                <button onClick={() => void newBoard()} disabled={busy}>
                  Novo quadro
                </button>
              </Scene>
            )}
          </>
        )}
      </main>
      <div className={`phone-home ${kanbanId ? "in-kanban" : ""}`}>
        <PhoneHome
          current={selected}
          hint="O que vamos desenhar?"
          places={places}
          onGo={(id) =>
            id === "novo-space"
              ? setAction({ kind: "folder-new", shared: collaborationEnabled })
              : selectFolder(id)
          }
          onSay={(text) => void begin({ text }).catch(() => undefined)}
          onPhoto={(photo) =>
            begin({ text: "Passa este papel para o quadro", photo })
          }
        />
      </div>
      {searching && (
        <SearchDialog onOpen={openFound} onClose={() => setSearching(false)} />
      )}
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
      {changingFace && (
        <FaceDialog userId={userId} onClose={() => setChangingFace(false)} />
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
