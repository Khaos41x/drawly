import { CaptureUpdateAction, reconcileElements } from "@excalidraw/excalidraw";
import type {
  ExcalidrawImperativeAPI,
  AppState,
  BinaryFiles,
  Collaborator,
  SocketId,
} from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { client } from "./supabase";
import { loadBoard } from "./cloud";
import { colorOf } from "./people";
import type { Snapshot } from "./model";

export { collaborationEnabled } from "./features";
export type Permission = "proprietario" | "editor" | "visualizador";
export type Member = {
  id: string;
  nome: string;
  permissao: Permission;
  pela_pasta: boolean;
};
export type Room = {
  permissao: Permission;
  colaborativo: boolean;
  canal_versao: string;
  participantes: Member[];
};
export type RoomState = { room: Room | null; online: string[]; error: string };
export async function collaborationRpc<T>(
  name: string,
  args: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw error;
  return (Array.isArray(data) ? data[0] : data) as T;
}
const stamp = (e: ExcalidrawElement) => `${e.version}:${e.versionNonce}`;
/** Messages of the document and the comments, carried by the board's room. */
const topics = [
  "doc",
  "doc-cursor",
  "doc-laser",
  "documento",
  "comentarios",
] as const;
export type Topic = (typeof topics)[number];
/** The outline around what another person selected on the board. */
export const selectionFrom = (ids: unknown): Record<string, true> =>
  Array.isArray(ids)
    ? Object.fromEntries(
        ids
          .filter((id): id is string => typeof id === "string")
          .slice(0, 200)
          .map((id) => [id, true]),
      )
    : {};
type Listener = (payload: Record<string, unknown> | null) => void;

export class Collaboration {
  private api: ExcalidrawImperativeAPI | null = null;
  private room: Room | null = null;
  private channel: RealtimeChannel | null = null;
  private seen = new Map<string, string>();
  private queued = new Map<string, ExcalidrawElement>();
  private listeners = new Set<() => void>();
  private topicListeners = new Map<Topic, Set<Listener>>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private interval: ReturnType<typeof setInterval> | undefined;
  private patchTimer: ReturnType<typeof setTimeout> | undefined;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;
  private sending = false;
  private refreshing = false;
  private stopped = false;
  private cursorAt = 0;
  private place = { x: 0, y: 0 };
  private selected = "";
  private selectionTimer: ReturnType<typeof setTimeout> | undefined;
  private revision = 0;
  private reloadFailures = 0;
  private durableFiles = new Set<string>();
  private availableFiles = new Set<string>();
  private state: RoomState = { room: null, online: [], error: "" };
  private appSignature = "";
  private collaborators = new Map<SocketId, Collaborator>();
  readonly sessionId = crypto.randomUUID();
  constructor(
    readonly boardId: string,
    readonly userId: string,
    initial: Snapshot,
    revision: number,
    private onDurable: (revision: number) => void,
    private onDenied: () => void,
  ) {
    initial.scene.elements.forEach((e) => this.seen.set(e.id, stamp(e)));
    this.revision = revision;
    Object.keys(initial.files).forEach((id) => {
      this.durableFiles.add(id);
      this.availableFiles.add(id);
    });
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getState = () => this.state;
  private notify(patch: Partial<RoomState>) {
    if (this.stopped) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  /** Runs with null after every (re)connection: something may have been missed. */
  listen(topic: Topic, fn: Listener) {
    const set = this.topicListeners.get(topic) ?? new Set();
    this.topicListeners.set(topic, set.add(fn));
    return () => {
      set.delete(fn);
    };
  }
  private tell(topic: Topic, payload: Record<string, unknown> | null) {
    this.topicListeners.get(topic)?.forEach((fn) => fn(payload));
  }
  async send(topic: Topic, payload: Record<string, unknown>) {
    if (
      !this.channel ||
      this.stopped ||
      this.room?.permissao === "visualizador"
    )
      return;
    await this.channel.httpSend(topic, { ...payload, session: this.sessionId });
  }
  attach = (api: ExcalidrawImperativeAPI) => {
    this.api = api;
  };
  async start() {
    await this.refresh();
    if (this.stopped) return;
    this.interval = setInterval(() => void this.refresh(), 10000);
    window.addEventListener("online", this.reconnect);
  }
  private reconnect = () => {
    void this.refresh(true);
  };
  async refresh(force = false) {
    if (this.refreshing || this.stopped) return;
    this.refreshing = true;
    try {
      const room = await collaborationRpc<Room>("drawly_sala", {
        p_id: this.boardId,
      });
      if (this.stopped) return;
      const changed = room.canal_versao !== this.room?.canal_versao || force;
      const permissionChanged = room.permissao !== this.room?.permissao;
      this.room = room;
      this.notify({ room, error: "" });
      if (permissionChanged)
        this.api?.updateScene({
          appState: { viewModeEnabled: room.permissao === "visualizador" },
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      if (changed && room.colaborativo) await this.join();
    } catch (error) {
      if ((error as { code?: string }).code === "42501") {
        this.room = null;
        this.queued.clear();
        await this.disconnect();
        this.api?.updateScene({
          appState: { viewModeEnabled: true },
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        this.onDenied();
        this.notify({
          room: null,
          online: [],
          error: "Seu acesso foi revogado. O rascunho local foi preservado.",
        });
      } else
        this.notify({
          error:
            "Colaboração sem conexão. Alterações locais continuam protegidas.",
        });
    } finally {
      this.refreshing = false;
    }
  }
  private async disconnect() {
    const channel = this.channel;
    this.channel = null;
    if (channel) await client().removeChannel(channel);
    this.collaborators.clear();
    this.api?.updateScene({
      collaborators: new Map(),
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }
  private async join() {
    await this.disconnect();
    if (this.stopped || !this.room) return;
    await client().realtime.setAuth();
    if (this.stopped) return;
    const channel = client().channel(
      `drawly:${this.boardId}:${this.room.canal_versao}`,
      { config: { private: true, presence: { key: this.sessionId } } },
    );
    this.channel = channel;
    channel
      .on("broadcast", { event: "patch" }, ({ payload }) => {
        if (
          this.stopped ||
          this.channel !== channel ||
          payload?.session === this.sessionId ||
          !Array.isArray(payload?.elements)
        )
          return;
        this.apply(payload.elements);
      })
      .on("broadcast", { event: "cursor" }, ({ payload }) => {
        if (
          this.stopped ||
          this.channel !== channel ||
          payload?.session === this.sessionId ||
          !this.room?.participantes.some((p) => p.id === payload?.user)
        )
          return;
        if (
          !Number.isFinite(payload?.pointer?.x) ||
          !Number.isFinite(payload?.pointer?.y)
        )
          return;
        const member = this.room.participantes.find(
          (p) => p.id === payload.user,
        )!;
        this.collaborators.set(payload.session as SocketId, {
          id: payload.user,
          username: member.nome,
          pointer: {
            x: payload.pointer.x,
            y: payload.pointer.y,
            tool: "pointer",
          },
          button: payload.button === "down" ? "down" : "up",
          selectedElementIds: selectionFrom(payload.selected),
          color: this.colorFor(member.id),
        });
        this.api?.updateScene({
          collaborators: new Map(this.collaborators),
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      })
      .on("broadcast", { event: "refresh" }, () => {
        void this.refresh();
      })
      .on("broadcast", { event: "persisted" }, ({ payload }) => {
        if (Number(payload?.revisao) > this.revision) this.scheduleReload();
      })
      .on("presence", { event: "sync" }, () => {
        if (this.stopped || this.channel !== channel) return;
        const presence = channel.presenceState<{ user: string }>();
        const sessions = Object.keys(presence);
        for (const [key, entries] of Object.entries(presence)) {
          const user = entries[0]?.user;
          const member = this.room?.participantes.find((p) => p.id === user);
          if (
            key !== this.sessionId &&
            member &&
            !this.collaborators.has(key as SocketId)
          )
            this.collaborators.set(key as SocketId, {
              id: member.id,
              username: member.nome,
              color: this.colorFor(member.id),
            });
        }
        for (const key of this.collaborators.keys())
          if (!sessions.includes(key)) this.collaborators.delete(key);
        this.api?.updateScene({
          collaborators: new Map(this.collaborators),
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        this.notify({
          online: [
            ...new Set(
              Object.values(presence)
                .flat()
                .map((p) => p.user),
            ),
          ],
        });
      });
    for (const topic of topics)
      channel.on("broadcast", { event: topic }, ({ payload }) => {
        if (
          !this.stopped &&
          this.channel === channel &&
          payload?.session !== this.sessionId
        )
          this.tell(topic, payload ?? {});
      });
    channel.subscribe((status) => {
      if (this.stopped || this.channel !== channel) return;
      if (status === "SUBSCRIBED") {
        topics.forEach((topic) => this.tell(topic, null));
        void channel.track({ user: this.userId });
        this.scheduleReload();
        void this.flush();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT")
        this.notify({ error: "Reconectando colaboração…" });
    });
  }
  private scheduleReload() {
    if (this.refreshTimer || this.stopped) return;
    this.refreshTimer = this.later(() => {
      this.refreshTimer = undefined;
      void this.reload();
    }, 500);
  }
  private async reload() {
    try {
      const result = await loadBoard(this.boardId, this.api?.getFiles());
      if (this.stopped) return;
      this.revision = Math.max(this.revision, result.board.revisao);
      this.reloadFailures = 0;
      Object.keys(result.snapshot.files).forEach((id) =>
        this.durableFiles.add(id),
      );
      this.api?.addFiles(Object.values(result.snapshot.files));
      this.apply(result.snapshot.scene.elements);
      this.onDurable(this.revision);
    } catch (error) {
      if ((error as { code?: string }).code === "42501") void this.refresh();
      else if (!this.stopped && this.reloadFailures < 5) {
        this.reloadFailures += 1;
        this.notify({ error: "Aguardando recuperar a cena e suas imagens…" });
        this.refreshTimer = this.later(
          () => {
            this.refreshTimer = undefined;
            void this.reload();
          },
          Math.min(10000, 500 * 2 ** this.reloadFailures),
        );
      }
    }
  }
  private apply(remote: readonly ExcalidrawElement[]) {
    if (!this.api || this.stopped || remote.length > 20000) return;
    if (
      remote.some(
        (e) =>
          !e ||
          typeof e.id !== "string" ||
          !Number.isFinite(e.version) ||
          !Number.isFinite(e.versionNonce),
      )
    )
      return;
    const local = this.api.getSceneElementsIncludingDeleted();
    const merged = reconcileElements(
      local as Parameters<typeof reconcileElements>[0],
      remote as Parameters<typeof reconcileElements>[1],
      this.api.getAppState(),
    );
    const changed =
      merged.length !== local.length ||
      merged.some(
        (e, i) => e.id !== local[i]?.id || stamp(e) !== stamp(local[i]),
      );
    if (!changed) return;
    merged.forEach((e) => this.seen.set(e.id, stamp(e)));
    this.api.updateScene({
      elements: merged,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }
  observe(
    elements: readonly ExcalidrawElement[],
    appState: AppState,
    files: BinaryFiles,
  ): boolean {
    if (this.stopped || this.room?.permissao === "visualizador") return false;
    let changed = false;
    for (const e of elements)
      if (this.seen.get(e.id) !== stamp(e)) {
        this.seen.set(e.id, stamp(e));
        if (e.type !== "image" || (e.fileId && this.durableFiles.has(e.fileId)))
          this.queued.set(e.id, e);
        changed = true;
      }
    for (const id of Object.keys(files))
      if (!this.availableFiles.has(id)) {
        this.availableFiles.add(id);
        if (!this.durableFiles.has(id)) changed = true;
      }
    const signature = JSON.stringify([
      appState.viewBackgroundColor,
      appState.gridSize,
      appState.gridModeEnabled,
    ]);
    if (this.appSignature && signature !== this.appSignature) changed = true;
    this.appSignature = signature;
    if (changed) this.scheduleFlush();
    return changed;
  }
  /** The same color as in the document, the comments and the avatars. */
  private colorFor(id: string) {
    const color = colorOf(
      id,
      this.room?.participantes.map((person) => person.id),
    );
    return { background: color, stroke: color };
  }
  sendInterval() {
    // About 40 transient deliveries/s per room at full activity, including
    // sender fan-out. Other rooms and durable events also consume Free quotas.
    const n = Math.max(2, this.state.online.length);
    return Math.max(150, n * n * 50);
  }
  private scheduleFlush() {
    if (this.patchTimer || this.stopped) return;
    this.patchTimer = this.later(() => {
      this.patchTimer = undefined;
      void this.flush();
    }, this.sendInterval());
  }
  private async flush() {
    if (
      this.sending ||
      !this.channel ||
      !this.queued.size ||
      this.stopped ||
      !navigator.onLine
    )
      return;
    this.sending = true;
    const entries = [...this.queued.entries()].slice(0, 100);
    const payload = {
      session: this.sessionId,
      elements: entries.map(([, e]) => e),
    };
    try {
      // REST rechecks private authorization for every request. Do not change to
      // WebSocket send(), whose cached write grant outlives permission changes.
      if (JSON.stringify(payload).length > 180000) {
        for (const [id, e] of entries)
          if (this.queued.get(id) === e) this.queued.delete(id);
        // Very large elements travel in the durable save, never a retry loop.
        return;
      }
      await this.channel.httpSend("patch", payload);
      for (const [id, e] of entries)
        if (this.queued.get(id) === e) this.queued.delete(id);
    } catch {
      void this.refresh();
    } finally {
      this.sending = false;
      if (this.queued.size && !this.stopped) this.scheduleFlush();
    }
  }
  pointer = (payload: {
    pointer: { x: number; y: number };
    button: "down" | "up";
  }) => {
    if (
      !this.channel ||
      this.stopped ||
      this.room?.permissao === "visualizador" ||
      Date.now() - this.cursorAt < this.sendInterval() ||
      !navigator.onLine
    )
      return;
    this.place = { x: payload.pointer.x, y: payload.pointer.y };
    this.sendCursor(payload.button);
  };
  private sendCursor(button: "down" | "up") {
    this.cursorAt = Date.now();
    void this.channel
      ?.httpSend("cursor", {
        session: this.sessionId,
        user: this.userId,
        pointer: this.place,
        button,
        selected: this.selected ? this.selected.split(",") : [],
      })
      .catch(() => undefined);
  }
  /** The others see what this person selected, even with the mouse still. */
  select({ selectedElementIds }: AppState) {
    if (this.stopped || this.room?.permissao === "visualizador") return;
    const selected = Object.keys(selectedElementIds)
      .filter((id) => selectedElementIds[id])
      .slice(0, 200)
      .join();
    if (selected === this.selected) return;
    this.selected = selected;
    this.selectionTimer ??= this.later(() => {
      this.selectionTimer = undefined;
      if (this.channel && !this.stopped && navigator.onLine)
        this.sendCursor("up");
    }, this.sendInterval());
  }
  private later(fn: () => void, delay: number) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      fn();
    }, delay);
    this.timers.add(timer);
    return timer;
  }
  async stop() {
    this.stopped = true;
    clearInterval(this.interval);
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    window.removeEventListener("online", this.reconnect);
    await this.disconnect();
    this.listeners.clear();
    this.queued.clear();
  }
}
