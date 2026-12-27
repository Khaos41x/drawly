import type { KanbanEdit } from "./ai";
import type { Column } from "./kanban";
import { named, type Piece } from "./pieces";
import { fold } from "./search";

/** What the phone does alone, without any AI. */
export type Command =
  | { kind: "apagar" }
  | { kind: "texto"; text: string }
  | { kind: "ligar"; to: Piece }
  | { kind: "mover"; dx: number; dy: number };

const here =
  "(?:\\s+(?:isso|isto|essa|esse|esta|este|ela|ele|aqui|dai|daqui|a peca|essa peca))*";
const sides: Record<string, [number, number]> = {
  direita: [1, 0],
  esquerda: [-1, 0],
  cima: [0, -1],
  baixo: [0, 1],
};
export function commandOf(
  said: string,
  piece: Piece,
  pieces: Piece[],
): Command | null {
  const text = said.trim().replace(/[.!]+$/, "");
  const flat = fold(text);
  if (
    new RegExp(
      `^(?:apaga|apague|tira|tire|remove|remova|exclui|exclua)${here}$`,
    ).test(flat)
  )
    return { kind: "apagar" };
  const side = flat.match(
    new RegExp(
      `^(?:move|mova|leva|leve|puxa|puxe|empurra|empurre|coloca|poe)${here}\\s+(?:mais\\s+)?(?:para|pra)\\s+(?:a\\s+)?(direita|esquerda|cima|baixo)$`,
    ),
  );
  if (side) {
    const [x, y] = sides[side[1]];
    return {
      kind: "mover",
      dx: x * (piece.box.width + 80),
      dy: y * (piece.box.height + 80),
    };
  }
  const link = flat.match(
    new RegExp(
      `^(?:liga|ligue|conecta|conecte)${here}\\s+(?:com|a|ao|na|no|em)\\s+(.+)$`,
    ),
  );
  if (link) {
    const to = named(
      pieces.filter((other) => other.id !== piece.id),
      (other) => other.name,
      link[1],
    );
    return to ? { kind: "ligar", to } : null;
  }
  const words = text.match(
    /^(?:escreve|escreva|muda para|mude para|troca para|troque para|renomeia para|chama de|chame de)\s+(?:aqui\s+)?(.+)$/i,
  );
  return words
    ? { kind: "texto", text: words[1][0].toUpperCase() + words[1].slice(1) }
    : null;
}

/** "Os textos já ficaram prontos" → the card goes to its column. */
export function kanbanCommand(
  said: string,
  columns: Column[],
): { edits: KanbanEdit[]; phrase: string } | null {
  if (!columns.length) return null;
  const text = said.trim().replace(/[.!]+$/, "");
  const flat = fold(text);
  const fresh = text.match(
    /^(?:nova tarefa|novo cart[aã]o|tarefa|cria(?:r)?|crie|adiciona(?:r)?|adicione|anota(?:r)?|anote|lembra(?:r)? de|preciso)(?:\s+(?:uma?|a|o)\s+(?:tarefa|cart[aã]o))?(?:\s+(?:de|para|pra))?[\s:,]+(.+)$/i,
  );
  if (fresh) {
    const title = fresh[1][0].toUpperCase() + fresh[1].slice(1);
    return {
      edits: [
        {
          acao: "criar",
          id: crypto.randomUUID(),
          coluna: columns[0].id,
          titulo: title.slice(0, 300),
        },
      ],
      phrase: `“${title}” entra em ${columns[0].nome}`,
    };
  }
  const cards = columns.flatMap((column) =>
    column.cartoes.map((card) => ({ card, column })),
  );
  const found =
    named(cards, ({ card }) => card.titulo, text) ?? loose(cards, flat);
  if (!found) return null;
  const { card } = found;
  const move = (column: Column | undefined) =>
    column && column.id !== found.column.id
      ? {
          edits: [
            {
              acao: "mover" as const,
              cartao: card.id,
              coluna: column.id,
            },
          ],
          phrase: `“${card.titulo}” vai para ${column.nome}`,
        }
      : null;
  if (/^(?:apaga|apague|tira|tire|remove|exclui)\b/.test(flat))
    return {
      edits: [{ acao: "apagar", cartao: card.id }],
      phrase: `“${card.titulo}” sai do Kanban`,
    };
  const asked = columns.find((column) => flat.includes(fold(column.nome)));
  if (asked) return move(asked);
  if (
    /\b(?:pront[oa]s?|termin\w+|acab\w+|conclu\w+|feit[oa]s?|fechad[oa]s?)\b/.test(
      flat,
    )
  )
    return move(
      columns.find((column) =>
        /pront|conclu|feito|done|fechad/.test(fold(column.nome)),
      ) ?? columns.at(-1),
    );
  if (/\b(?:comec\w+|fazendo|peguei|andamento)\b/.test(flat))
    return move(
      columns.find((column) =>
        /fazendo|andamento|doing/.test(fold(column.nome)),
      ) ?? columns[1],
    );
  return null;
}
/** People say half of a long title: one rare word is enough if only one card has it. */
function loose<T extends { card: { titulo: string } }>(
  items: T[],
  flat: string,
) {
  const words = flat.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3);
  for (const word of words) {
    const hits = items.filter(({ card }) =>
      fold(card.titulo)
        .split(/[^\p{L}\p{N}]+/u)
        .includes(word),
    );
    if (hits.length === 1) return hits[0];
  }
}
