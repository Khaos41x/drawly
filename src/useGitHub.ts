import { useCallback, useEffect, useState } from "react";
import {
  findChanges,
  loadLink,
  saveLink,
  type Finding,
  type Link,
} from "./lib/github";
import { friendlyError } from "./lib/supabase";
import type { Studio } from "./studioContext";

/** Looks at the code when the board opens, then only when asked. */
export function useGitHub(board: Studio["board"], api: Studio["api"]) {
  const [link, setLink] = useState<Link | null | undefined>();
  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [error, setError] = useState("");
  const look = useCallback(
    async (next: Link) => {
      if (!api) return;
      setError("");
      setFindings(null);
      try {
        const texts = api
          .getSceneElements()
          .flatMap((element) =>
            element.type === "text" ? [element.originalText] : [],
          );
        setFindings(await findChanges(next, texts));
      } catch (cause) {
        setError(friendlyError(cause));
      }
    },
    [api],
  );
  useEffect(() => {
    if (!api) return;
    let alive = true;
    loadLink(board.id)
      .then((found) => {
        if (!alive) return;
        setLink(found);
        if (found) void look(found);
      })
      .catch((cause: unknown) => alive && setError(friendlyError(cause)));
    return () => {
      alive = false;
    };
  }, [api, board.id, look]);
  const save = async (next: Link | null) => {
    await saveLink(board.id, next);
    setLink(next);
  };
  return { link, findings, setFindings, error, setError, look, save };
}
export type GitHub = ReturnType<typeof useGitHub>;
