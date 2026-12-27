const day = 86_400_000;
/** "agora", "há 5 min", "há 2 horas", "ontem", "22 de dez." */
export function when(iso: string, now = Date.now()): string {
  const date = new Date(iso);
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  if (minutes < 2) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  if (date.getTime() >= midnight) {
    const hours = Math.floor(minutes / 60);
    return hours === 1 ? "há 1 hora" : `há ${hours} horas`;
  }
  if (date.getTime() >= midnight - day) return "ontem";
  return date.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "short",
    year: now - date.getTime() > 300 * day ? "numeric" : undefined,
  });
}
export const hourOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
export function dayOf(iso: string, now = Date.now()): string {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const time = new Date(iso).getTime();
  if (time >= midnight) return "Hoje";
  if (time >= midnight - day) return "Ontem";
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
  });
}
