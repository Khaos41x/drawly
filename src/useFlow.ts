import { useEffect, useRef, useState } from "react";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The next place to stop, without cutting a word in half. */
export const cutAt = (text: string, at: number) => {
  if (at >= text.length) return text.length;
  const space = text.slice(0, at).search(/\s\S*$/);
  return space < 0 ? 0 : space + 1;
};

/**
 * Words come from the computer in blocks, once a second. Here they flow word by
 * word, always a little behind, and never stop between one block and the next.
 */
export function useFlow(text: string, live: boolean) {
  const [shown, setShown] = useState(live ? 0 : text.length);
  const state = useRef({ at: shown, text, live });
  useEffect(() => {
    state.current.text = text;
    state.current.live = live;
    // Another answer started, or the page opened with everything ready.
    if (text.length < state.current.at) state.current.at = text.length;
    if (state.current.at >= text.length && !live) return;
    let frame = 0;
    let before = performance.now();
    const tick = (now: number) => {
      const flow = state.current;
      const left = flow.text.length - flow.at;
      const pace = Math.max(50, left / (flow.live ? 1.1 : 0.45));
      flow.at = still()
        ? flow.text.length
        : Math.min(
            flow.text.length,
            flow.at + (pace * Math.min(100, now - before)) / 1000,
          );
      before = now;
      setShown(cutAt(flow.text, Math.floor(flow.at)));
      if (flow.at < flow.text.length) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text, live]);
  return shown >= text.length ? text : text.slice(0, shown);
}
