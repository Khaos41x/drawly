export function Avatar({ name, offline }: { name: string; offline?: boolean }) {
  return (
    <span
      className={offline ? "avatar offline" : "avatar"}
      title={offline ? name : `${name} · online`}
      aria-hidden="true"
    >
      {name.trim().slice(0, 1).toLocaleUpperCase("pt-BR")}
    </span>
  );
}
