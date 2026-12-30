import { del, get, set } from "idb-keyval";
import {
  applyAwarenessUpdate,
  Awareness,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from "y-protocols/awareness";
import * as Y from "yjs";
import { Authors } from "./authors";
import { CloudError, createBoard, rpc } from "./cloud";
import type { Collaboration } from "./collaboration";
import { fold } from "./search";
import { client, friendlyError } from "./supabase";

export type Blocks = Record<string, unknown>[];
export type DocStatus = "loading" | "saved" | "saving" | "offline" | "error";

export const toBase64 = (bytes: Uint8Array) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768)
    text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
};
export const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

const saveDocument = (
  board: string,
  revision: number,
  state: string,
  blocks: Blocks,
  text: string,
  main = false,
) =>
  rpc<number>("drawly_documento_salvar", {
    p_quadro: board,
    p_revisao: revision,
    p_estado: state,
    p_blocos: blocks,
    p_texto: text,
    p_principal: main,
  });

export async function createDocument(title: string, folder: string | null) {
  const { id } = await createBoard(title, folder);
  await saveDocument(id, 0, "", [], "", true);
  return id;
}

/** Plain text of the blocks: search, previews and the AI read this. */
export function textOf(blocks: unknown): string {
  if (Array.isArray(blocks))
    return blocks.map(textOf).filter(Boolean).join("\n");
  if (!blocks || typeof blocks !== "object") return "";
  const block = blocks as Record<string, unknown>;
  const inline = (content: unknown): string =>
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content.map(inline).join("")
        : content && typeof content === "object"
          ? "text" in content
            ? String(content.text)
            : inline((content as { content?: unknown }).content)
          : "";
  const table = (block.content as { rows?: { cells: unknown[] }[] } | undefined)
    ?.rows;
  const own = table
    ? table.map((row) => row.cells.map(inline).join(" · ")).join("\n")
    : inline(block.content);
  return [own, textOf(block.children)].filter(Boolean).join("\n");
}

/** Letters to add, drop, change or swap until one word becomes the other. */
function typos(from: string, to: string): number {
  let before: number[] = [];
  let row = [...Array(to.length + 1).keys()];
  for (let i = 1; i <= from.length; i++) {
    const next = [i];
    for (let j = 1; j <= to.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (from[i - 1] === to[j - 1] ? 0 : 1),
      );
      if (i > 1 && from[i - 1] === to[j - 2] && from[i - 2] === to[j - 1])
        next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row;
    row = next;
  }
  return row[to.length];
}
/** The "/" menu search: ignores accents and forgives a slip of the finger. */
export function matchItems<T extends { title: string; aliases?: string[] }>(
  items: readonly T[],
  query: string,
): T[] {
  const wanted = fold(query.trim());
  if (!wanted) return [...items];
  const slips = wanted.length < 4 ? 0 : wanted.length < 7 ? 1 : 2;
  const rank = (item: T) => {
    const names = [item.title, ...(item.aliases ?? [])].map(fold);
    if (names[0].startsWith(wanted)) return 0;
    if (names.some((name) => ` ${name}`.includes(` ${wanted}`))) return 1;
    if (names.some((name) => name.includes(wanted))) return 2;
    const near = (name: string) =>
      [name, ...name.split(" ")].some((name) =>
        [-1, 0, 1].some(
          (extra) =>
            typos(wanted, name.slice(0, wanted.length + extra)) <= slips,
        ),
      );
    if (slips && near(names[0])) return 3;
    return slips && names.some(near) ? 4 : 5;
  };
  const ranked = items.map((item) => ({ item, at: rank(item) }));
  const best = Math.min(...ranked.map(({ at }) => at));
  // Guesses only when nothing matches what was typed.
  return ranked
    .filter(({ at }) => at < (best < 3 ? 3 : 5))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
}

/**
 * One document, shared by everyone who opens it. Edits merge by themselves
 * (Yjs), travel live through the board's room, and are saved with the expected
 * revision; whatever is not saved yet stays in this browser.
 */
export class DocumentSync {
  readonly doc = new Y.Doc();
  /** Where each person is writing. */
  readonly awareness = new Awareness(this.doc);
  /** False until the saved copy arrives: nothing may be written before. */
  ready = false;
  savedAt = "";
  private revision = 0;
  private outgoing: Uint8Array[] = [];
  private moved = false;
  private sending = false;
  private dirty = false;
  private saving = false;
  private stopped = false;
  private sendTimer: ReturnType<typeof setTimeout> | undefined;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private room: Collaboration | null = null;
  private leave: (() => void)[] = [];
  private listeners = new Set<() => void>();
  private readonly key: string;
  readonly fragment = this.doc.getXmlFragment("documento");
  readonly authors: Authors;
  private read: () => Blocks = () => [];
  /** The editor gives the readable form of the current content. */
  readWith(read: () => Blocks) {
    this.read = read;
  }
  state: { status: DocStatus; message: string } = {
    status: "loading",
    message: "",
  };

  constructor(
    readonly board: string,
    private readonly userId: string,
  ) {
    this.key = `drawly-doc:${userId}:${board}`;
    this.authors = new Authors(this.doc, this.fragment, userId);
    this.doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === "remote") return;
      this.dirty = true;
      this.outgoing.push(update);
      this.announce();
      this.schedule(1500);
    });
    this.awareness.on("update", (_: unknown, origin: unknown) => {
      if (origin === "remote") return;
      this.moved = true;
      this.announce();
    });
    window.addEventListener("online", this.retry);
    window.addEventListener("beforeunload", this.warn);
    window.addEventListener("pagehide", this.hide);
  }
  private announce() {
    this.sendTimer ??= setTimeout(() => void this.flush(), 120);
  }
  private hide = () => {
    this.awareness.setLocalStateField("cursor", null);
    void this.flush();
  };
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getState = () => this.state;
  private notify(status: DocStatus, message = "") {
    this.state = { status, message };
    this.listeners.forEach((fn) => fn());
  }
  private retry = () => {
    if (!this.ready) void this.load();
    else if (this.dirty) void this.save();
  };
  private warn = (event: BeforeUnloadEvent) => {
    if (this.dirty) event.preventDefault();
  };
  private schedule(delay: number) {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.save(), delay);
  }

  async load() {
    this.notify("loading");
    try {
      const { data, error } = await client()
        .from("documentos")
        .select("estado,revisao")
        .eq("quadro_id", this.board)
        .maybeSingle();
      if (error) throw new CloudError(error);
      if (data) {
        this.revision = Number(data.revisao);
        if (data.estado)
          Y.applyUpdate(this.doc, fromBase64(data.estado), "remote");
      }
      const draft = await get<Uint8Array>(this.key).catch(() => undefined);
      if (this.stopped) return;
      if (draft) Y.applyUpdate(this.doc, draft, "draft");
      this.ready = true;
      this.notify("saved");
    } catch (error) {
      if (!this.stopped) this.notify("error", friendlyError(error));
    }
  }
  /** Joins the board's room, when the board is shared. */
  connect(room: Collaboration | null) {
    this.leave.forEach((fn) => fn());
    this.leave = [];
    this.room = room;
    if (!room) return this.watch();
    let online = room.getState().online;
    this.leave = [
      room.listen("doc", (payload) => {
        if (typeof payload?.update !== "string") return;
        try {
          Y.applyUpdate(this.doc, fromBase64(payload.update), "remote");
        } catch {
          void this.pull(); // The saved copy is the reference.
        }
        this.follow(payload.cursor);
      }),
      room.listen("doc-cursor", (payload) => this.follow(payload?.cursor)),
      room.subscribe(() => {
        const now = room.getState().online;
        const gone = online.filter((id) => !now.includes(id));
        online = now;
        this.forget((id) => gone.includes(id));
      }),
      () => this.forget(() => true),
      room.listen("documento", (payload) => {
        if (!payload || Number(payload.revisao) > this.revision)
          void this.pull();
      }),
    ];
  }
  /** Alone there is no room to tell what the AI, or another tab, saved. */
  private watch() {
    const look = async () => {
      if (document.hidden || !navigator.onLine) return;
      const { data } = await client()
        .from("documentos")
        .select("revisao")
        .eq("quadro_id", this.board)
        .maybeSingle();
      if (Number(data?.revisao) > this.revision) await this.pull();
    };
    const again = () => void look().catch(() => undefined);
    const timer = setInterval(again, 5000);
    window.addEventListener("focus", again);
    this.leave = [
      () => clearInterval(timer),
      () => window.removeEventListener("focus", again),
    ];
  }
  private follow(cursor: unknown) {
    if (typeof cursor !== "string") return;
    const known = this.awareness.getStates().size;
    try {
      applyAwarenessUpdate(this.awareness, fromBase64(cursor), "remote");
    } catch {
      return; // A broken cursor is not worth interrupting the text.
    }
    // The same person in another tab, or before reloading, is not company.
    this.forget((id) => id === this.userId);
    // Whoever just arrived does not know where this person is.
    if (this.awareness.getStates().size > known) {
      this.moved = true;
      this.announce();
    }
  }
  private forget(who: (userId: string) => boolean) {
    const gone = [...this.awareness.getStates()].filter(
      ([client, { user }]) =>
        client !== this.doc.clientID &&
        who((user as { id?: string })?.id ?? ""),
    );
    if (gone.length)
      removeAwarenessStates(
        this.awareness,
        gone.map(([client]) => client),
        "remote",
      );
  }
  private async pull() {
    if (this.state.status === "loading" || this.saving) return;
    const { data } = await client()
      .from("documentos")
      .select("estado,revisao")
      .eq("quadro_id", this.board)
      .maybeSingle();
    if (!data || this.stopped || Number(data.revisao) <= this.revision) return;
    this.revision = Number(data.revisao);
    if (data.estado) Y.applyUpdate(this.doc, fromBase64(data.estado), "remote");
  }
  private keep() {
    return set(this.key, Y.encodeStateAsUpdate(this.doc)).catch(
      () => undefined,
    );
  }
  /** Text and cursor travel together, one message at a time, in order: a cursor
   *  that arrives before its letter has nowhere to stand and disappears. */
  private async flush(): Promise<void> {
    clearTimeout(this.sendTimer);
    this.sendTimer = undefined;
    if (this.outgoing.length) void this.keep();
    if (this.sending) return this.announce();
    const updates = this.outgoing.splice(0);
    const cursor = this.moved
      ? toBase64(
          encodeAwarenessUpdate(this.awareness, [this.awareness.clientID]),
        )
      : undefined;
    this.moved = false;
    this.sending = true;
    try {
      if (updates.length) {
        const update = toBase64(Y.mergeUpdates(updates));
        // Large pastes travel with the saved copy.
        if (update.length < 180_000)
          return await this.room?.send("doc", { update, cursor });
      }
      if (cursor) await this.room?.send("doc-cursor", { cursor });
    } catch {
      /* The saved copy brings what the room missed. */
    } finally {
      this.sending = false;
    }
  }
  async save(): Promise<void> {
    if (this.saving || !this.dirty || !this.ready) return;
    clearTimeout(this.saveTimer);
    if (!navigator.onLine) return this.notify("offline");
    this.saving = true;
    this.dirty = false;
    if (!this.stopped) this.notify("saving");
    try {
      for (let attempt = 0; ; attempt++) {
        const blocks = this.read();
        try {
          this.revision = Number(
            await saveDocument(
              this.board,
              this.revision,
              toBase64(Y.encodeStateAsUpdate(this.doc)),
              blocks,
              textOf(blocks),
            ),
          );
          break;
        } catch (error) {
          if ((error as CloudError).code !== "40001" || attempt >= 5)
            throw error;
          this.saving = false;
          await this.pull();
          this.saving = true;
        }
      }
      this.savedAt = new Date().toISOString();
      if (!this.dirty) await del(this.key).catch(() => undefined);
      this.notify("saved");
    } catch (error) {
      this.dirty = true;
      this.notify(navigator.onLine ? "error" : "offline", friendlyError(error));
      if (!this.stopped) this.schedule(8000);
    } finally {
      this.saving = false;
      if (this.dirty && !this.stopped) this.schedule(1500);
    }
  }
  async stop() {
    this.hide();
    if (this.dirty) await this.keep();
    await this.save();
    this.stopped = true;
    clearTimeout(this.saveTimer);
    clearTimeout(this.sendTimer);
    this.leave.forEach((fn) => fn());
    this.awareness.destroy();
    window.removeEventListener("pagehide", this.hide);
    window.removeEventListener("online", this.retry);
    window.removeEventListener("beforeunload", this.warn);
  }
}
