import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { listWorkspace } from "./lib/cloud";
import { collaborationEnabled } from "./lib/features";
import { setSpace, syncGroup } from "./lib/groupTimer";
import { client, friendlyError } from "./lib/supabase";
import type { KanbanInfo } from "./lib/kanban";
import type { Board, Folder } from "./lib/model";

export type Presence = { user: string; quadro: string | null };
const sessionId = crypto.randomUUID();
const folderOf = (topic: string) =>
  topic.startsWith("drawly-pasta:") ? topic.split(":")[1] : null;

// Lives above both the board list and the editor, so friends keep seeing who is
// drawing where while this person moves between them.
export function useWorkspace(userId: string, openBoard: string | null) {
  const [boards, setBoards] = useState<Board[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [kanbans, setKanbans] = useState<KanbanInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [presence, setPresence] = useState<Record<string, Presence[]>>({});
  // Counts the news about friends: requests, and who starts or stops studying.
  const [friendNews, setFriendNews] = useState(0);
  // Counts mentions and answers that arrive while the page is open.
  const [commentNews, setCommentNews] = useState(0);
  const latestRequest = useRef(0);
  const reload = useCallback(async () => {
    const request = ++latestRequest.current;
    try {
      const workspace = await listWorkspace();
      if (request !== latestRequest.current) return;
      setBoards(workspace.boards);
      setFolders(workspace.folders);
      setKanbans(workspace.kanbans);
      setError("");
    } catch (cause) {
      if (request === latestRequest.current) setError(friendlyError(cause));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload, openBoard]);

  const openFolder =
    boards.find((board) => board.id === openBoard)?.pasta_id ?? null;
  // Only the folder that contains the open board learns which board it is.
  const place = useRef({ board: openBoard, folder: openFolder });
  const channels = useRef(new Map<string, RealtimeChannel>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const track = useCallback(
    (topic: string, channel: RealtimeChannel) => {
      const folder = folderOf(topic);
      if (!folder) return;
      const { board, folder: current } = place.current;
      void channel.track({
        user: userId,
        quadro: folder === current ? board : null,
      } satisfies Presence);
    },
    [userId],
  );
  const connect = useCallback(
    (topic: string) => {
      const folder = folderOf(topic);
      const channel = client().channel(topic, {
        config: { private: true, presence: { key: sessionId } },
      });
      const scheduleReload = () => {
        // While drawing, the list is hidden; it reloads on the way back.
        if (folder && place.current.board) return;
        reloadTimer.current ??= setTimeout(() => {
          reloadTimer.current = undefined;
          void reload();
        }, 300);
      };
      channel.on("broadcast", { event: "mudou" }, scheduleReload);
      if (!folder)
        channel
          .on("broadcast", { event: "amigos" }, () =>
            setFriendNews((count) => count + 1),
          )
          .on("broadcast", { event: "comentarios" }, () =>
            setCommentNews((count) => count + 1),
          );
      else
        channel
          .on("broadcast", { event: "timer" }, () => void syncGroup(userId))
          .on("presence", { event: "sync" }, () =>
            setPresence((previous) => ({
              ...previous,
              [folder]: Object.values(channel.presenceState<Presence>()).flat(),
            })),
          );
      channels.current.set(topic, channel);
      channel.subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        track(topic, channel);
        scheduleReload();
        if (folder) void syncGroup();
        else {
          setFriendNews((count) => count + 1);
          setCommentNews((count) => count + 1);
        }
      });
    },
    [reload, track, userId],
  );
  // Serialized: the client returns a channel that is still closing when the
  // same topic is requested again.
  const sync = useCallback(
    (topics: string[]) => {
      queue.current = queue.current
        .then(async () => {
          for (const [topic, channel] of [...channels.current])
            if (!topics.includes(topic)) {
              channels.current.delete(topic);
              await client().removeChannel(channel);
            }
          const added = topics.filter((topic) => !channels.current.has(topic));
          if (!added.length) return;
          await client().realtime.setAuth();
          added.forEach(connect);
        })
        .catch(() => undefined);
    },
    [connect],
  );
  const topics = [
    `drawly-perfil:${userId}`,
    ...folders
      .filter((folder) => folder.membros)
      .map((folder) => `drawly-pasta:${folder.id}:${folder.canal_versao}`),
  ].join(",");
  useEffect(() => {
    if (collaborationEnabled) sync(topics.split(","));
  }, [sync, topics]);
  useEffect(
    () => () => {
      clearTimeout(reloadTimer.current);
      reloadTimer.current = undefined;
      sync([]);
    },
    [sync],
  );
  useEffect(() => {
    place.current = { board: openBoard, folder: openFolder };
    channels.current.forEach((channel, topic) => track(topic, channel));
  }, [openBoard, openFolder, track]);

  const space = folders.find((folder) => folder.id === openFolder);
  const company = (space?.membros?.length ?? 0) > 1;
  useEffect(() => {
    setSpace(space && company ? { id: space.id, nome: space.nome } : null);
  }, [space, company]);

  return {
    boards,
    folders,
    kanbans,
    loading,
    error,
    setError,
    presence,
    reload,
    friendNews,
    commentNews,
  };
}
