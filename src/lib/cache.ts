import { createStore, entries, set, del } from "idb-keyval";
import type { Draft } from "./model";

// Legacy internal name intentionally retained so existing local drafts stay recoverable.
const store = createStore("excalidraw-cloud", "drafts");
// Per-tab keys avoid one tab replacing another tab's unsent drawing.
const tabId = crypto.randomUUID();
const key = (userId: string, boardId: string) =>
  `${userId}:${boardId}:${tabId}`;
export async function writeDraft(draft: Draft) {
  await set(key(draft.userId, draft.boardId), draft, store);
}
export async function readDrafts(
  userId: string,
  boardId: string,
): Promise<Draft[]> {
  const all = await entries<string, Draft>(store);
  return all
    .filter(
      ([k, draft]) => k.startsWith(`${userId}:${boardId}:`) && draft.pending,
    )
    .map(([, draft]) => draft)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function discardDraft(draft: Draft) {
  const all = await entries<string, Draft>(store);
  await Promise.all(
    all
      .filter(
        ([, saved]) =>
          saved.userId === draft.userId &&
          saved.boardId === draft.boardId &&
          saved.updatedAt === draft.updatedAt,
      )
      .map(([k]) => del(k, store)),
  );
}
