import { facePicture, useFace } from "./lib/faces";

export function Avatar({
  id,
  name,
  offline,
  color,
}: {
  id: string;
  name: string;
  offline?: boolean;
  /** The color of their cursor, where it helps to tell who is who. */
  color?: string;
}) {
  return (
    <span
      className={offline ? "avatar offline" : "avatar"}
      style={color ? ({ "--peer": color } as React.CSSProperties) : undefined}
      data-peer={color ? "" : undefined}
      title={name}
      aria-hidden="true"
    >
      <img src={facePicture(useFace(id))} alt="" draggable={false} />
    </span>
  );
}
