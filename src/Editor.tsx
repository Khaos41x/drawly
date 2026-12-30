import { Art, Waiting } from "./Art";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CaptureUpdateAction,
  getSceneVersion,
  hashElementsVersion,
  reconcileElements,
  restoreElements,
  restoreAppState,
} from "@excalidraw/excalidraw";
import { EditorChromeContext } from "./editorChromeContext";
import { ActionDialog } from "./ActionDialog";
import { CloudIndicator } from "./EditorChrome";
import { NativeCanvas } from "./NativeCanvas";
import { Studio } from "./Studio";
import type { Target } from "./lib/search";
import { SharingContext } from "./sharingContext";
import { Collaboration, collaborationEnabled } from "./lib/collaboration";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { Copy, Download } from "lucide-react";
import type { Board, Draft, Snapshot } from "./lib/model";
import {
  createBoard,
  loadBoard,
  saveBoard,
  updateBoard,
  CloudError,
} from "./lib/cloud";
import { client, friendlyError } from "./lib/supabase";
import { captureScene, exportScene, fingerprint } from "./lib/scene";
import { discardDraft, readDrafts, writeDraft } from "./lib/cache";

const stampOf = (item: ExcalidrawElement) =>
  `${item.version}:${item.versionNonce}`;
const stampsOf = (snapshot: Snapshot) =>
  new Map(snapshot.scene.elements.map((item) => [item.id, stampOf(item)]));
type Status = "synced" | "pending" | "saving" | "error" | "conflict";
interface Props {
  id: string;
  userId: string;
  theme: "light" | "dark";
  /** The board joined a shared folder while this editor was open. */
  becameShared: boolean;
  /** What the search or a comment asked to see. */
  target: Target | null;
  onBack: () => void;
  onOpen: (id: string) => void;
  onThemeChange: (theme: "light" | "dark") => void;
}

export default function Editor({
  id,
  userId,
  theme,
  becameShared,
  target,
  onBack,
  onOpen,
  onThemeChange,
}: Props) {
  const [loaded, setLoaded] = useState<{
    board: Board;
    snapshot: Snapshot;
  } | null>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [offlineDrafts, setOfflineDrafts] = useState<Draft[]>([]);
  const [fatal, setFatal] = useState("");
  const [warning, setWarning] = useState("");
  const [status, setStatus] = useState<Status>("synced");
  const [message, setMessage] = useState("");
  const [savedAt, setSavedAt] = useState("");
  const [copying, setCopying] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const board = useRef<Board | null>(null);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const nativeApi = useRef<ExcalidrawImperativeAPI | null>(null);
  const collaboration = useRef<Collaboration | null>(null);
  const [controller, setController] = useState<Collaboration | null>(null);
  const ready = useCallback((api: ExcalidrawImperativeAPI | null) => {
    nativeApi.current = api;
    setApi(api);
    if (api) collaboration.current?.attach(api);
  }, []);

  const current = useRef<Snapshot | null>(null);
  const latestScene = useRef<{
    elements: readonly ExcalidrawElement[];
    appState: Partial<AppState>;
    files: BinaryFiles;
  } | null>(null);
  const currentSnapshot = useCallback(() => {
    const latest = latestScene.current;
    if (latest) {
      current.current = captureScene(
        latest.elements,
        latest.appState,
        latest.files,
        !!board.current?.colaborativo,
      );
      latestScene.current = null;
    }
    return current.current;
  }, []);
  const baseline = useRef("");
  /** Pieces as the cloud has them, to tell what changed on each side. */
  const inCloud = useRef(new Map<string, string>());
  // Snapshot and its canonical comparison value advance together. Snapshots
  // are detached by captureScene, so an unchanged snapshot needs no new scan.
  const comparison = useRef<{ snapshot: Snapshot | null; value: string }>({
    snapshot: null,
    value: "",
  });
  const currentFingerprint = useCallback(() => {
    const snapshot = currentSnapshot();
    if (!snapshot) return "";
    if (comparison.current.snapshot !== snapshot)
      comparison.current = { snapshot, value: fingerprint(snapshot) };
    return comparison.current.value;
  }, [currentSnapshot]);
  const inFlight = useRef(false);
  const sharingTransition = useRef(false);
  const dirty = useRef(false);
  const conflict = useRef(false);
  const alive = useRef(true);
  const relevantChange = useRef("");
  const [online, setOnline] = useState(navigator.onLine);
  const cloudTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const localTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const dirtySince = useRef(0);
  const recovered = useRef<Draft | null>(null);
  const retryAttempts = useRef(0);
  const pending = useRef<{
    operation: string;
    snapshot: Snapshot;
    fingerprint: string;
    board: Board;
  } | null>(null);
  const saveRef = useRef<() => Promise<boolean>>(async () => false);

  const cache = useCallback(
    async (snapshot: Snapshot, isPending: boolean) => {
      if (!board.current) return;
      try {
        await writeDraft({
          ...snapshot,
          userId,
          boardId: id,
          baseRevision: board.current.revisao,
          updatedAt: Date.now(),
          pending: isPending,
        });
      } catch {
        if (alive.current)
          setWarning(
            "O armazenamento deste navegador está indisponível. Exporte uma cópia se a nuvem falhar.",
          );
      }
    },
    [id, userId],
  );

  useEffect(() => {
    alive.current = true;
    let cancelled = false;
    void (async () => {
      let local: Draft[] = [];
      try {
        local = await readDrafts(userId, id);
      } catch {
        if (!cancelled)
          setWarning("Não foi possível verificar os rascunhos locais.");
      }
      try {
        const result = await loadBoard(id);
        if (cancelled) return;
        // Normalize legacy scenes once at the SDK boundary. Native restoration
        // is not an edit and must not create a new cloud revision by itself.
        result.snapshot = captureScene(
          restoreElements(result.snapshot.scene.elements, null, {
            repairBindings: true,
          }),
          restoreAppState(result.snapshot.scene.appState, null),
          result.snapshot.files,
          !!result.board.colaborativo,
        );
        board.current = result.board;
        current.current = result.snapshot;
        baseline.current = fingerprint(result.snapshot);
        inCloud.current = stampsOf(result.snapshot);
        comparison.current = {
          snapshot: result.snapshot,
          value: baseline.current,
        };
        setLoaded(result);
        setDrafts(local);
        setSavedAt(
          new Date(result.board.atualizado_em).toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
      } catch (error) {
        if (!cancelled) {
          setOfflineDrafts(local);
          setFatal(friendlyError(error));
        }
      }
    })();
    return () => {
      cancelled = true;
      alive.current = false;
      clearTimeout(cloudTimer.current);
      clearTimeout(localTimer.current);
      if (dirty.current && current.current)
        void cache(currentSnapshot()!, true);
    };
  }, [id, userId, cache, currentSnapshot]);

  const shared =
    !!loaded && (loaded.board.colaborativo === true || becameShared);
  useEffect(() => {
    if (!collaborationEnabled || !shared || !board.current || !current.current)
      return;
    board.current.colaborativo = true;
    const room = new Collaboration(
      id,
      userId,
      current.current,
      board.current.revisao,
      (revision) => {
        const api = nativeApi.current;
        if (api)
          latestScene.current = {
            elements: api.getSceneElementsIncludingDeleted(),
            appState: api.getAppState(),
            files: api.getFiles(),
          };
        if (board.current)
          board.current.revisao = Math.max(board.current.revisao, revision);
        if (dirty.current && !conflict.current && !inFlight.current) {
          clearTimeout(cloudTimer.current);
          cloudTimer.current = setTimeout(() => void saveRef.current(), 1000);
        }
      },
      () => {
        conflict.current = true;
        clearTimeout(cloudTimer.current);
        setStatus("conflict");
        setMessage(
          "Seu acesso foi revogado. Exporte seu rascunho para preservar as alterações locais.",
        );
      },
    );
    collaboration.current = room;
    if (nativeApi.current) room.attach(nativeApi.current);
    setController(room);
    void room.start();
    return () => {
      collaboration.current = null;
      void room.stop();
    };
  }, [shared, id, userId]);

  /**
   * The AI, or another tab, saved this personal board: what they did enters
   * here, together with what is not saved yet. False when nothing came.
   */
  const pull = useCallback(async (): Promise<boolean> => {
    const api = nativeApi.current;
    if (!api || !board.current || collaboration.current) return false;
    const mine = board.current;
    const result = await loadBoard(id, api.getFiles());
    if (
      !alive.current ||
      board.current !== mine ||
      inFlight.current ||
      result.board.colaborativo ||
      result.board.revisao <= mine.revisao
    )
      return false;
    const cloud = captureScene(
      restoreElements(result.snapshot.scene.elements, null, {
        repairBindings: true,
      }),
      restoreAppState(result.snapshot.scene.appState, null),
      result.snapshot.files,
      false,
    );
    const arrived = new Set(cloud.scene.elements.map((item) => item.id));
    const kept = api.getSceneElementsIncludingDeleted().filter(
      (item) =>
        arrived.has(item.id) ||
        // Gone from the cloud and not touched here: it was erased there.
        inCloud.current.get(item.id) !== stampOf(item),
    );
    const elements = reconcileElements(
      kept as Parameters<typeof reconcileElements>[0],
      cloud.scene.elements as Parameters<typeof reconcileElements>[1],
      api.getAppState(),
    );
    board.current = result.board;
    baseline.current = fingerprint(cloud);
    inCloud.current = stampsOf(cloud);
    pending.current = null;
    api.addFiles(Object.values(cloud.files));
    api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
    return true;
  }, [id]);
  useEffect(() => {
    if (!loaded || shared || drafts?.length) return;
    let busy = false;
    const look = async () => {
      if (
        busy ||
        document.hidden ||
        !navigator.onLine ||
        !board.current ||
        inFlight.current ||
        conflict.current
      )
        return;
      busy = true;
      try {
        const { data } = await client()
          .from("quadros")
          .select("revisao")
          .eq("id", id)
          .maybeSingle();
        if (data && data.revisao > (board.current?.revisao ?? 0)) await pull();
      } catch {
        /* The next look tries again. */
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(() => void look(), 5000);
    const back = () => void look();
    window.addEventListener("focus", back);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", back);
    };
  }, [id, loaded, shared, drafts, pull]);

  const save = useCallback(async (): Promise<boolean> => {
    // A pending request already owns its immutable snapshot. Re-entry must not
    // serialize the live scene or cancel its independent recovery-cache timer.
    if (inFlight.current || conflict.current || sharingTransition.current)
      return false;
    clearTimeout(cloudTimer.current);
    clearTimeout(localTimer.current);
    if (!board.current || !currentSnapshot()) return false;
    if (!current.current) return false;
    if (!dirty.current && !pending.current) return true;
    if (!pending.current && currentFingerprint() === baseline.current) {
      dirty.current = false;
      dirtySince.current = 0;
      setStatus("synced");
      await cache(currentSnapshot()!, false);
      return true;
    }
    if (!navigator.onLine) {
      await cache(currentSnapshot()!, true);
      setStatus("error");
      setMessage("Sem conexão. O rascunho está preservado neste navegador.");
      return false;
    }
    inFlight.current = true;
    dirtySince.current = Date.now();
    setStatus("saving");
    setMessage("");
    const request = pending.current || {
      operation: crypto.randomUUID(),
      snapshot: current.current,
      fingerprint: currentFingerprint(),
      board: { ...board.current },
    };
    pending.current = request;
    await cache(currentSnapshot()!, true);
    try {
      const result = await saveBoard(
        request.board,
        request.snapshot,
        request.operation,
      );
      board.current = result;
      baseline.current = request.fingerprint;
      inCloud.current = stampsOf(request.snapshot);
      pending.current = null;
      retryAttempts.current = 0;
      dirty.current = currentFingerprint() !== baseline.current;
      clearTimeout(localTimer.current);
      if (alive.current) {
        setStatus(dirty.current ? "pending" : "synced");
        setSavedAt(
          new Date().toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
      }
      await cache(current.current, dirty.current);
      if (recovered.current) {
        await discardDraft(recovered.current).catch(() => undefined);
        recovered.current = null;
      }
      // onChange can schedule a timer while RPC/cache awaits. Cancel the
      // latest timer immediately before replacing its handle (after all awaits).
      clearTimeout(cloudTimer.current);
      if (dirty.current)
        cloudTimer.current = setTimeout(() => void saveRef.current(), 1000);
      else dirtySince.current = 0;
      return !dirty.current;
    } catch (error) {
      if (
        board.current?.colaborativo &&
        error instanceof Error &&
        /^Uma imagem do desenho não está disponível/.test(error.message)
      )
        pending.current = null;
      if (
        error instanceof CloudError &&
        error.code === "40001" &&
        /Quadro compartilhado:/.test(error.message) &&
        board.current
      ) {
        board.current.colaborativo = true;
        pending.current = null;
        conflict.current = false;
        setLoaded((previous) =>
          previous
            ? { ...previous, board: { ...previous.board, colaborativo: true } }
            : previous,
        );
        clearTimeout(cloudTimer.current);
        cloudTimer.current = setTimeout(() => void saveRef.current(), 1000);
        setStatus("pending");
        return false;
      }
      // A retry must replace, rather than orphan, the timer queued during RPC.
      clearTimeout(cloudTimer.current);
      const isConflict = error instanceof CloudError && error.code === "40001";
      if (isConflict && !recovered.current) {
        inFlight.current = false;
        if (await pull().catch(() => false)) {
          clearTimeout(cloudTimer.current);
          cloudTimer.current = setTimeout(() => void saveRef.current(), 500);
          if (alive.current) setStatus("pending");
          return false;
        }
      }
      conflict.current = isConflict;
      if (alive.current) {
        setStatus(isConflict ? "conflict" : "error");
        setMessage(friendlyError(error));
      }
      if (
        !isConflict &&
        /fetch|network|timeout|temporar|conectar|conexão/i.test(
          friendlyError(error),
        ) &&
        retryAttempts.current < 5
      ) {
        retryAttempts.current += 1;
        cloudTimer.current = setTimeout(
          () => void saveRef.current(),
          Math.min(30000, 3000 * 2 ** (retryAttempts.current - 1)),
        );
      }
      return false;
    } finally {
      inFlight.current = false;
    }
  }, [cache, currentFingerprint, currentSnapshot, pull]);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty.current || inFlight.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const retry = () => {
      setOnline(true);
      if (dirty.current && !conflict.current) void saveRef.current();
    };
    const offline = () => setOnline(false);
    const visibility = () => {
      if (document.hidden && dirty.current && current.current)
        void cache(currentSnapshot()!, true);
    };
    const shortcut = (event: KeyboardEvent) => {
      // In the text, with Shift, it strikes the words through.
      const strike =
        event.shiftKey && (event.target as Element).closest?.(".bn-editor");
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "s" &&
        !strike
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        void saveRef.current();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("online", retry);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("keydown", shortcut, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("online", retry);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("keydown", shortcut, true);
    };
  }, [cache, currentSnapshot]);

  const change = useCallback(
    (
      elements: readonly ExcalidrawElement[],
      appState: AppState,
      files: BinaryFiles,
    ) => {
      collaboration.current?.select(appState);
      // These are the exported appState fields exported by the pinned official
      // package. Selection, pointer, zoom and tool changes do not serialize a scene.
      const signature = JSON.stringify([
        getSceneVersion(elements),
        hashElementsVersion(elements),
        appState.viewBackgroundColor,
        appState.gridSize,
        appState.gridStep,
        appState.gridModeEnabled,
        appState.lockedMultiSelections,
        // Native image decoding can finish without a new element version.
        // Track availability without serializing the image bytes on pointer events.
        Object.entries(files).map(([fileId, file]) => [
          fileId,
          file.dataURL.length,
        ]),
      ]);
      if (signature === relevantChange.current) return;
      relevantChange.current = signature;
      const localChange = collaboration.current?.observe(
        elements,
        appState,
        files,
      );
      latestScene.current = {
        elements,
        files,
        appState: {
          viewBackgroundColor: appState.viewBackgroundColor,
          gridSize: appState.gridSize,
          gridStep: appState.gridStep,
          gridModeEnabled: appState.gridModeEnabled,
          lockedMultiSelections: appState.lockedMultiSelections,
        },
      };
      if (collaboration.current && localChange === false) return;
      // Version/nonce and exported-state signature above gates real changes.
      // Canonical JSON comparison belongs at idle/save boundaries, not pointer frames.
      dirty.current = true;
      if (!dirtySince.current) dirtySince.current = Date.now();
      clearTimeout(localTimer.current);
      localTimer.current = setTimeout(() => {
        dirty.current =
          currentFingerprint() !== baseline.current || pending.current !== null;
        if (!inFlight.current && !conflict.current)
          setStatus(dirty.current ? "pending" : "synced");
        if (!dirty.current) dirtySince.current = 0;
        void cache(currentSnapshot()!, dirty.current);
      }, 400);
      // The acknowledgement/retry schedules the next cloud attempt. Keep the
      // local recovery timer above, but do not poll an in-flight request.
      if (conflict.current || inFlight.current || sharingTransition.current)
        return;
      setStatus("pending");
      clearTimeout(cloudTimer.current);
      cloudTimer.current = setTimeout(
        () => void saveRef.current(),
        Math.max(0, Math.min(2000, 15000 - (Date.now() - dirtySince.current))),
      );
    },
    [cache, currentFingerprint, currentSnapshot],
  );

  const recover = (draft: Draft) => {
    if (!loaded) return;
    latestScene.current = null;
    current.current = { scene: draft.scene, files: draft.files };
    recovered.current = draft;
    dirty.current = true;
    conflict.current = draft.baseRevision !== loaded.board.revisao;
    setStatus(conflict.current ? "conflict" : "pending");
    setLoaded({ board: loaded.board, snapshot: current.current });
    setDrafts([]);
  };
  const saveCopy = async () => {
    const snapshot = currentSnapshot();
    if (!board.current || !snapshot) return;
    const copiedFingerprint = currentFingerprint();
    setCopying(true);
    try {
      const created = await createBoard(
        `${board.current.titulo.slice(0, 185)} (cópia)`,
        null,
      );
      await saveBoard(created, snapshot, crypto.randomUUID());
      if (currentFingerprint() !== copiedFingerprint) {
        await cache(currentSnapshot()!, true);
        setMessage(
          "Uma cópia foi salva, mas você continuou editando durante o envio. As novas alterações permanecem neste rascunho; salve outra cópia ou exporte para preservá-las.",
        );
        return;
      }
      dirty.current = false;
      await cache(currentSnapshot()!, false);
      if (recovered.current) await discardDraft(recovered.current);
      onOpen(created.id);
    } catch (error) {
      setMessage(friendlyError(error));
    } finally {
      setCopying(false);
    }
  };
  const leave = async () => {
    if (inFlight.current) {
      setMessage("Aguarde a gravação em andamento antes de sair.");
      return;
    }
    if (dirty.current && !(await save())) {
      if (
        !window.confirm(
          "Há alterações ainda não sincronizadas. O rascunho ficará neste navegador. Deseja voltar à lista mesmo assim?",
        )
      )
        return;
    }
    onBack();
  };
  const download = useCallback(() => {
    const snapshot = currentSnapshot();
    if (!snapshot || !board.current) return;
    try {
      exportScene(snapshot, board.current.titulo);
    } catch (error) {
      setMessage(friendlyError(error));
    }
  }, [currentSnapshot]);

  const browserTitle = loaded?.board.titulo;
  useEffect(() => {
    document.title = browserTitle ? `${browserTitle} — Drawly` : "Drawly";
    return () => {
      document.title = "Drawly";
    };
  }, [browserTitle]);

  const rename = async (value: string) => {
    setRenaming(false);
    if (!board.current || value === board.current.titulo) return;
    setMessage("");
    while (inFlight.current)
      await new Promise((resolve) => setTimeout(resolve, 100));
    // What was drawn meanwhile can wait; a save that failed cannot.
    if (dirty.current && !(await save()) && pending.current) {
      setMessage("Aguarde a sincronização antes de renomear o quadro.");
      return;
    }
    inFlight.current = true;
    try {
      const result = await updateBoard(
        board.current,
        value,
        board.current.pasta_id,
      );
      board.current = result;
      setLoaded((previous) =>
        previous ? { ...previous, board: result } : previous,
      );
    } catch (error) {
      if (error instanceof CloudError && error.code === "40001") {
        conflict.current = true;
        setStatus("conflict");
      }
      setMessage(friendlyError(error));
    } finally {
      inFlight.current = false;
      if (dirty.current && !conflict.current)
        cloudTimer.current = setTimeout(() => void saveRef.current(), 1000);
    }
  };

  if (fatal)
    return (
      <main className="center-state">
        <Art name="conexao" width={260} />
        <h1>Não deu para abrir o quadro</h1>
        <p>{fatal}</p>
        {offlineDrafts.length > 0 && (
          <>
            <p>
              Seus rascunhos locais continuam disponíveis. Exporte uma cópia
              completa antes de tentar novamente.
            </p>
            <div className="recovery-list">
              {offlineDrafts.map((draft, index) => (
                <button
                  key={`${draft.updatedAt}-${index}`}
                  onClick={() => {
                    try {
                      exportScene(
                        draft,
                        `Rascunho ${new Date(draft.updatedAt).toLocaleDateString("pt-BR")}`,
                      );
                    } catch (error) {
                      setMessage(friendlyError(error));
                    }
                  }}
                >
                  <Download size={16} />
                  Exportar rascunho ·{" "}
                  {new Date(draft.updatedAt).toLocaleString("pt-BR")}
                </button>
              ))}
            </div>
          </>
        )}
        {message && <p role="alert">{message}</p>}
        <button onClick={onBack}>Voltar aos quadros</button>
      </main>
    );
  if (!loaded || drafts === null)
    return (
      <main className="center-state">
        <Waiting>Abrindo o quadro…</Waiting>
      </main>
    );
  if (drafts.length)
    return (
      <main className="center-state recovery">
        <Art name="salvo" width={240} />
        <h1>Há um rascunho neste navegador</h1>
        <p>
          Encontramos alterações ainda não sincronizadas de{" "}
          <strong>{loaded.board.titulo}</strong>. Escolha o que deseja abrir.
        </p>
        <div className="recovery-list">
          {drafts.map((draft, index) => (
            <button
              key={`${draft.updatedAt}-${index}`}
              onClick={() => recover(draft)}
            >
              Recuperar rascunho ·{" "}
              {new Date(draft.updatedAt).toLocaleString("pt-BR")}
              {draft.baseRevision !== loaded.board.revisao && (
                <small>
                  A nuvem tem outra revisão. Você poderá salvar uma cópia.
                </small>
              )}
            </button>
          ))}
        </div>
        <button className="secondary" onClick={() => setDrafts([])}>
          Abrir versão da nuvem
        </button>
        <button className="text-button" onClick={onBack}>
          Voltar
        </button>
      </main>
    );
  const statusText: Record<Status, string> = {
    synced: "Todas as alterações salvas.",
    pending: "Alterações pendentes",
    saving: "Salvando…",
    error: "Falha ao salvar",
    conflict: "Conflito de edição",
  };
  return (
    <SharingContext.Provider
      value={{
        id,
        userId,
        ownerId: loaded.board.proprietario_id,
        controller,
        onPrepare: async () => {
          if (inFlight.current || conflict.current) return false;
          if (dirty.current && !(await save())) return false;
          sharingTransition.current = true;
          clearTimeout(cloudTimer.current);
          return true;
        },
        onSettled: () => {
          sharingTransition.current = false;
          if (dirty.current && !conflict.current) {
            clearTimeout(cloudTimer.current);
            cloudTimer.current = setTimeout(() => void saveRef.current(), 1000);
          }
        },
        onEnabled: () => {
          if (board.current) board.current.colaborativo = true;
          setLoaded((previous) =>
            previous
              ? {
                  ...previous,
                  board: { ...previous.board, colaborativo: true },
                }
              : previous,
          );
        },
      }}
    >
      <EditorChromeContext.Provider
        value={{
          title: loaded.board.titulo,
          theme,
          onToggleTheme: () =>
            onThemeChange(theme === "dark" ? "light" : "dark"),
          canRename: loaded.board.proprietario_id === userId,
          status,
          online,
          savedAt,
          label: !online ? "Sem conexão" : statusText[status],
          message: message || warning,
          onBack: () => void leave(),
          onRename: () => setRenaming(true),
          onRetry: () => void save(),
        }}
      >
        <div className="editor-page">
          {renaming && (
            <ActionDialog
              action={{ kind: "rename", board: loaded.board }}
              folders={[]}
              onCancel={() => setRenaming(false)}
              onSubmit={rename}
            />
          )}
          <div className="cloud-mobile-sync">
            <CloudIndicator />
          </div>
          {(warning ||
            status === "conflict" ||
            (message && status !== "error")) && (
            <div className="editor-notice" role="alert">
              <span>
                {message ||
                  (status === "conflict"
                    ? "O rascunho e a nuvem têm revisões diferentes. Exporte ou salve uma cópia para preservar seu trabalho."
                    : warning)}
              </span>
              {status === "conflict" && (
                <button disabled={copying} onClick={() => void saveCopy()}>
                  <Copy size={15} />
                  {copying ? "Salvando cópia…" : "Salvar como novo quadro"}
                </button>
              )}
            </div>
          )}
          <Studio
            board={loaded.board}
            userId={userId}
            theme={theme}
            api={api}
            room={controller}
            target={target}
            onBack={() => void leave()}
            onRename={
              loaded.board.proprietario_id === userId
                ? (title) => void rename(title)
                : undefined
            }
            onOpenBoard={(next) => {
              if (dirty.current)
                void save().then((saved) => saved && onOpen(next));
              else onOpen(next);
            }}
          >
            <NativeCanvas
              initiallyReadOnly={loaded.board.proprietario_id !== userId}
              onReady={ready}
              collaboration={controller}
              snapshot={loaded.snapshot}
              theme={theme}
              title={loaded.board.titulo}
              onChange={change}
              onExport={download}
              onSave={save}
              onThemeChange={onThemeChange}
            />
          </Studio>
        </div>
      </EditorChromeContext.Provider>
    </SharingContext.Provider>
  );
}
