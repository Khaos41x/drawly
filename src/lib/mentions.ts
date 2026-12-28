import { fold } from "./search";

/** People and boards are ordinary links: a page open since before this
 *  version, a copy or an export keep showing them. */
const site = "https://usedrawly.vercel.app";
const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const address = new RegExp(`^/?\\?quadro=(${uuid})(?:&pessoa=(${uuid}))?$`);

export const boardHref = (board: string) =>
  `${location.origin}/?quadro=${board}`;
export const personHref = (board: string, person: string) =>
  `${boardHref(board)}&pessoa=${person}`;

export function readHref(
  href: string,
): { board: string; person?: string } | null {
  const own = [location.origin, site].find((origin) => href.startsWith(origin));
  const match = own && address.exec(href.slice(own.length));
  return match ? { board: match[1], person: match[2] } : null;
}

const weekdays = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];
export const dateText = (date: Date, now = new Date()) =>
  date.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });

export interface DateItem {
  title: string;
  text: string;
  rare?: boolean;
}
/** Today and tomorrow in sight; "sexta" and "24/12" for who types them. */
export function dateItems(query: string, now = new Date()): DateItem[] {
  const typed = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(query.trim());
  if (typed) {
    const [day, month] = [Number(typed[1]), Number(typed[2])];
    const at = (year: number) => new Date(year, month - 1, day);
    let date = at(Number(typed[3]) || now.getFullYear());
    // Without the year, a day that already went by is next year's.
    if (!typed[3] && date < new Date(now.getTime() - 180 * 86_400_000))
      date = at(now.getFullYear() + 1);
    const text = dateText(date, now);
    return date.getDate() === day && date.getMonth() === month - 1
      ? [{ title: text, text }]
      : [];
  }
  return Array.from({ length: 8 }, (_, ahead) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    date.setDate(date.getDate() + ahead);
    return {
      title:
        ahead === 0
          ? "Hoje"
          : ahead === 1
            ? "Amanhã"
            : weekdays[date.getDay()] + (ahead === 7 ? " que vem" : ""),
      text: dateText(date, now),
      rare: ahead > 1,
    };
  }).filter(({ title }) => !query || fold(title).startsWith(fold(query)));
}
