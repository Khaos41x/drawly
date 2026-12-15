import { useEffect, useRef, useState } from "react";
import type { Preview } from "./lib/preview";

export function BoardPreview({
  id,
  revision,
}: {
  id: string;
  revision: number;
}) {
  const frame = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  useEffect(() => {
    if (!frame.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: "200px" },
    );
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    void import("./lib/preview")
      .then(({ cachedPreview, renderPreview }) => {
        const cached = cachedPreview(id);
        if (alive && cached) setPreview(cached);
        return renderPreview(id, revision);
      })
      .then((next) => {
        if (alive) setPreview(next);
      })
      .catch(() => undefined); // The card stays usable without a picture.
    return () => {
      alive = false;
    };
  }, [visible, id, revision]);
  return (
    <span ref={frame} className="board-preview">
      <span className="board-paper" style={{ background: preview?.background }}>
        {preview?.image && <img src={preview.image} alt="" draggable={false} />}
      </span>
    </span>
  );
}
