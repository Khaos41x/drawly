import { useCallback, useEffect, useRef, useState } from "react";
import { getSceneVersion, hashElementsVersion } from "@excalidraw/excalidraw";
import { EditorChromeContext } from "./editorChromeContext";
import { CloudIndicator } from "./EditorChrome";
import { NativeCanvas } from "./NativeCanvas";
import "@excalidraw/excalidraw/index.css";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { Cloud, CloudOff, Copy, Download, LoaderCircle } from "lucide-react";
import type { Board, Draft, Snapshot } from "./lib/model";
import {
  createBoard,
  loadBoard,
  saveBoard,
  updateBoard,
  CloudError,
} from "./lib/cloud";
import { friendlyError } from "./lib/supabase";
import { captureScene, exportScene, fingerprint } from "./lib/scene";
import { discardDraft, readDrafts, writeDraft } from "./lib/cache";

type Status = "synced" | "pending" | "saving" | "error" | "conflict";
interface Props {
  id: string;
  userId: string;
  theme: "light" | "dark";
  onBack: () => void;
  onOpen: (id: string) => void;
  onThemeChange: (theme: "light" | "dark") => void;
}
const assetsWindow = window as Window & { EXCALIDRAW_ASSET_PATH?: string };
assetsWindow.EXCALIDRAW_ASSET_PATH = `${import.meta.env.BASE_URL}excalidraw-assets/`;

export default function Editor({
  id,
  userId,
  theme,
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
  const board = useRef<Board | null>(null);
  const current = useRef<Snapshot | null>(null);
  const baseline = useRef("");
  const inFlight = useRef(false);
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
        board.current = result.board;
        current.current = result.snapshot;
        baseline.current = fingerprint(result.snapshot);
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
      if (dirty.current && current.current) void cache(current.current, true);
    };
  }, [id, userId, cache]);

  const save = useCallback(async (): Promise<boolean> => {
    clearTimeout(cloudTimer.current);
    clearTimeout(localTimer.current);
    if (!board.current || !current.current || conflict.current) return false;
    if (inFlight.current) return false;
    if (!dirty.current && !pending.current) return true;
    if (!navigator.onLine) {
      await cache(current.current, true);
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
      fingerprint: fingerprint(current.current),
      board: { ...board.current },
    };
    pending.current = request;
    await cache(current.current, true);
    try {
      const result = await saveBoard(
        request.board,
        request.snapshot,
        request.operation,
      );
      board.current = result;
      baseline.current = request.fingerprint;
      pending.current = null;
      retryAttempts.current = 0;
      dirty.current = fingerprint(current.current) !== baseline.current;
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
      if (dirty.current)
        cloudTimer.current = setTimeout(() => void saveRef.current(), 1000);
      else dirtySince.current = 0;
      return !dirty.current;
    } catch (error) {
      const isConflict = error instanceof CloudError && error.code === "40001";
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
  }, [cache]);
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
        void cache(current.current, true);
    };
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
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
  }, [cache]);

  const change = useCallback(
    (
      elements: readonly ExcalidrawElement[],
      appState: AppState,
      files: BinaryFiles,
    ) => {
      // These are the four appState fields exported by the pinned official
      // package. Selection, pointer, zoom and tool changes do not serialize a scene.
      const signature = JSON.stringify([
        getSceneVersion(elements),
        hashElementsVersion(elements),
        appState.viewBackgroundColor,
        appState.gridSize,
        appState.gridStep,
        appState.gridModeEnabled,
      ]);
      if (signature === relevantChange.current) return;
      relevantChange.current = signature;
      const snapshot = captureScene(elements, appState, files);
      const value = fingerprint(snapshot);
      if (current.current && fingerprint(current.current) === value) return;
      current.current = snapshot;
      dirty.current = value !== baseline.current || pending.current !== null;
      if (!dirty.current) {
        if (!inFlight.current) setStatus("synced");
        return;
      }
      if (!dirtySince.current) dirtySince.current = Date.now();
      clearTimeout(localTimer.current);
      localTimer.current = setTimeout(() => void cache(snapshot, true), 400);
      if (conflict.current) return;
      if (!inFlight.current) setStatus("pending");
      clearTimeout(cloudTimer.current);
      cloudTimer.current = setTimeout(
        () => void saveRef.current(),
        Math.max(0, Math.min(2000, 15000 - (Date.now() - dirtySince.current))),
      );
    },
    [cache],
  );

  const recover = (draft: Draft) => {
    if (!loaded) return;
    current.current = { scene: draft.scene, files: draft.files };
    recovered.current = draft;
    dirty.current = true;
    conflict.current = draft.baseRevision !== loaded.board.revisao;
    setStatus(conflict.current ? "conflict" : "pending");
    setLoaded({ board: loaded.board, snapshot: current.current });
    setDrafts([]);
  };
  const saveCopy = async () => {
    if (!board.current || !current.current) return;
    const snapshot = current.current;
    const copiedFingerprint = fingerprint(snapshot);
    setCopying(true);
    try {
      const created = await createBoard(
        `${board.current.titulo.slice(0, 185)} (cópia)`,
        null,
      );
      await saveBoard(created, snapshot, crypto.randomUUID());
      if (fingerprint(current.current) !== copiedFingerprint) {
        await cache(current.current, true);
        setMessage(
          "Uma cópia foi salva, mas você continuou editando durante o envio. As novas alterações permanecem neste rascunho; salve outra cópia ou exporte para preservá-las.",
        );
        return;
      }
      dirty.current = false;
      await cache(current.current, false);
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
    if (!current.current || !board.current) return;
    try {
      exportScene(current.current, board.current.titulo);
    } catch (error) {
      setMessage(friendlyError(error));
    }
  }, []);

  const browserTitle = loaded?.board.titulo;
  useEffect(() => {
    document.title = browserTitle
      ? `${browserTitle} — Excalidraw Cloud`
      : "Excalidraw Cloud";
    return () => {
      document.title = "Excalidraw Cloud";
    };
  }, [browserTitle]);

  const rename = async () => {
    if (!board.current || inFlight.current) return;
    const value = window.prompt("Nome do quadro", board.current.titulo)?.trim();
    if (!value || value === board.current.titulo) return;
    if (dirty.current && !(await save())) {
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
        <CloudOff size={36} />
        <h1>Não foi possível abrir o quadro</h1>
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
        <LoaderCircle className="spin" />
        <p>Recuperando desenho e imagens…</p>
      </main>
    );
  if (drafts.length)
    return (
      <main className="center-state recovery">
        <Cloud size={36} />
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
    <EditorChromeContext.Provider
      value={{
        title: loaded.board.titulo,
        status,
        online,
        savedAt,
        label: !online ? "Sem conexão" : statusText[status],
        message: message || warning,
        onBack: () => void leave(),
        onRename: () => void rename(),
        onRetry: () => void save(),
      }}
    >
      <div className="editor-page">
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
        <div className="editor-canvas">
          <NativeCanvas
            snapshot={loaded.snapshot}
            theme={theme}
            title={loaded.board.titulo}
            onChange={change}
            onExport={download}
            onSave={save}
            onThemeChange={onThemeChange}
          />
        </div>
      </div>
    </EditorChromeContext.Provider>
  );
}
