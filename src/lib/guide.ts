import source from "../guide.md?raw";
import { fold } from "./search";
import { hasWords, keyNames, shortcutGroups, wordsOf } from "./help";

export interface Part {
  id: string;
  title: string;
  text: string;
}
export interface Topic {
  id: string;
  title: string;
  /** Other words people look for. */
  also: string;
  /** The first one is the opening, with the title of the topic. */
  parts: Part[];
}
export interface Chapter {
  title: string;
  topics: Topic[];
}

const slug = (text: string) =>
  fold(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
/** "Título {#id}": the address stays when the title changes. */
const heading = (line: string): [string, string] => {
  const [, title, id = ""] = /^(.*?)(?:\s*\{#([\w-]+)\})?$/.exec(line.trim())!;
  return [title, id];
};

export function readGuide(markdown: string): Chapter[] {
  // A "#" inside of a code block is not a title.
  const cut = (text: string, level: number) => {
    const pieces: string[] = [];
    let code = false;
    for (const line of text.split("\n")) {
      if (line.startsWith("```")) code = !code;
      if (!code && line.startsWith(`${"#".repeat(level)} `))
        pieces.push(line.slice(level + 1));
      else pieces.push(`${pieces.pop() ?? ""}\n${line}`);
    }
    return pieces;
  };
  const split = (piece: string) => {
    const end = `${piece}\n`.indexOf("\n");
    return [piece.slice(0, end), piece.slice(end + 1)];
  };
  const written = (piece: string) => piece.trim();
  const chapters = cut(markdown.replaceAll("\r", ""), 1).filter(written);
  return chapters.map((chapter) => {
    const [title, body] = split(chapter);
    return {
      title: title.trim(),
      topics: cut(body, 2)
        .filter(written)
        .map((topic) => {
          const [line, rest] = split(topic);
          const [name, id] = heading(line);
          const [, also = "", text] = /^(?:also: (.*)\n)?([\s\S]*)$/.exec(
            rest,
          )!;
          const [opening, ...others] = cut(`\n${text}`, 3);
          return {
            id,
            title: name,
            also,
            parts: [
              { id, title: name, text: opening.trim() },
              ...others.map((part) => {
                const [head, content] = split(part);
                const [title, own] = heading(head);
                return {
                  id: own || `${id}-${slug(title)}`,
                  title,
                  text: content.trim(),
                };
              }),
            ],
          };
        }),
    };
  });
}
export const guide = readGuide(source);

/** Only the words, as someone would read them. */
export const plainText = (text: string, onMac = false) =>
  text
    .replace(/\[\[(.+?)\]\](?!\])/g, (_, combo: string) =>
      keyNames(combo, onMac).join("+"),
    )
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace("{{atalhos}}", () =>
      shortcutGroups
        .flatMap(({ items }) => items.map((item) => item.label))
        .join(", "),
    )
    .replace(/```|\*\*|`/g, "")
    .replace(/^(?:- |\d+\. |\| )|\s\|$/gm, "")
    .replace(/\s\|\s/g, ", ")
    .replace(/\s+/g, " ")
    .trim();

export interface Hit extends Part {
  topic: string;
}
/** Titles first, then the other names of a topic, then what is written. */
export function searchGuide(query: string, chapters = guide): Hit[] {
  const words = wordsOf(query);
  if (!words.length) return [];
  const ranked: [number, Hit][] = [];
  for (const { topics } of chapters)
    for (const topic of topics)
      topic.parts.forEach((part, index) => {
        const text = plainText(part.text);
        const rank = hasWords(part.title, words)
          ? 0
          : !index && hasWords(`${topic.title} ${topic.also}`, words)
            ? 1
            : hasWords(`${topic.title} ${part.title} ${text}`, words)
              ? 2
              : 3;
        if (rank < 3)
          ranked.push([rank, { ...part, text, topic: topic.title }]);
      });
  return ranked.sort(([a], [b]) => a - b).map(([, hit]) => hit);
}

/** A few words around the first one found. */
export function excerptOf(text: string, query: string, size = 140): string {
  const flat = [...text].map((char) => fold(char)[0] ?? char).join("");
  const found = wordsOf(query)
    .map((word) => flat.indexOf(word))
    .filter((at) => at >= 0);
  const at = found.length ? Math.min(...found) : 0;
  const from = at < size / 2 ? 0 : text.indexOf(" ", at - size / 3) + 1;
  const end =
    text.length <= from + size
      ? text.length
      : text.lastIndexOf(" ", from + size);
  return `${from ? "…" : ""}${text.slice(from, end)}${end < text.length ? "…" : ""}`;
}
