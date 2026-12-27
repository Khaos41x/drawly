import { useEffect, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

export type View = { x: number; y: number; zoom: number };
/** Where the camera of the board is, for what is drawn over it. */
export function useView(api: ExcalidrawImperativeAPI | null): View {
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 });
  useEffect(() => {
    if (!api) return;
    const read = () => {
      const { scrollX, scrollY, zoom } = api.getAppState();
      setView({ x: scrollX, y: scrollY, zoom: zoom.value });
    };
    read();
    let frame = 0;
    const follow = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    };
    const stopScroll = api.onScrollChange(follow);
    const stopSize = api.onStateChange(["width", "height"], follow);
    return () => {
      cancelAnimationFrame(frame);
      stopScroll();
      stopSize();
    };
  }, [api]);
  return view;
}
