export function Avatar({
  name,
  offline,
  color,
}: {
  name: string;
  offline?: boolean;
  /** Left out for the person using the screen, who is always black. */
  color?: string;
}) {
  return (
    <span
      className={offline ? "avatar offline" : "avatar"}
      style={
        color && !offline ? { background: color, color: "#fff" } : undefined
      }
      title={offline ? name : `${name} · online`}
      aria-hidden="true"
    >
      {name.trim().slice(0, 1).toLocaleUpperCase("pt-BR")}
    </span>
  );
}
