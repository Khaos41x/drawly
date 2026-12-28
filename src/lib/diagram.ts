import { Graph, layout } from "@dagrejs/dagre";

export interface DiagramNode {
  key: string;
  text: string;
  shape: "rectangle" | "ellipse" | "diamond";
  /** Written as *name*: the piece that matters most. */
  strong: boolean;
  group?: string;
  /** Where the icon was asked for, in words. */
  icon?: IconPlace;
}
export type IconPlace = "left" | "right" | "top" | "bottom" | "none";
export interface DiagramLink {
  from: string;
  to: string;
  text: string;
  dashed: boolean;
  both: boolean;
}
export interface Diagram {
  title: string;
  nodes: DiagramNode[];
  links: DiagramLink[];
}

const arrow = /\s*(<-->|<->|<>|-->|->|=>|→|<--|<-|(?<!\S)<(?=\s)|>)\s*/;
const side =
  "(?:(?:d[oea]|n[oa]|[àa]o?|em|pel[oa])\\s+)?(?:lado\\s+)?(esquerd[oa]|direit[oa]|e[mn]\\s*cima|acima|topo|e[mn]\\s*baixo|abaixo|baixo|cima)(?:\\s+(?:del[ea]s?|d[oa]\\s+nome))?";
const own =
  "(?:(?:com|tendo|p[oõ]e|coloca|bota)\\s+)?(?:(?:[oa]s?|uma?)\\s+)?(?:(?:seu|sua)s?\\s+)?(?:respectiv[oa]s?\\s+)?([ií]cones?|icons?|logos?)(?:\\s+(?:del[ea]s?|de\\s+cada\\s+um[a]?))?";
/** "Postgres e do lado esquerdo seu ícone", "Site com ícone embaixo". */
const iconWords = new RegExp(
  `[\\s,;(–-]*(?<=^|[\\s,;(–-])(?:e\\s+)?(?:(sem)\\s+${own}|${side}\\s*,?\\s*(?:fica\\s+|vai\\s+)?${own}|${own}\\s*,?\\s*(?:fica\\s+|vai\\s+)?${side})(?=$|[\\s,;:.)>])\\)?`,
  "giu",
);
const placeOf = (word: string): IconPlace =>
  /^esq/i.test(word)
    ? "left"
    : /^dir/i.test(word)
      ? "right"
      : /baixo$/i.test(word)
        ? "bottom"
        : "top";
/** Each request becomes a mark after the name it was written next to. */
const markIcons = (line: string) =>
  line.replace(iconWords, (_, ...found: (string | undefined)[]) => {
    const [without, plural, sideA, iconA, iconB, sideB] = found;
    const icon = plural ?? iconA ?? iconB ?? "";
    const place = without ? "none" : placeOf(sideA ?? sideB ?? "");
    return `\u0001${/s$/i.test(icon) ? "all-" : ""}${place}\u0002`;
  });
const mark = /\u0001(all-)?(\w+)\u0002/g;
const keyOf = (text: string) =>
  text.toLocaleLowerCase("pt-BR").replace(/\s+/g, " ");

/**
 * One idea per line:
 *   Site > API da loja: pedido     arrow with a name
 *   API --> Discord                dashed arrow
 *   (Cliente)   Pago?   *API*      ellipse, decision, highlight
 *   Pagamentos { ... }             group
 *   Site com ícone em cima         icon of that piece; "ícones" means all
 *   # Como o pedido anda           title
 */
export function parseDiagram(source: string): Diagram {
  const nodes = new Map<string, DiagramNode>();
  const links: DiagramLink[] = [];
  let title = "";
  let group: string | undefined;
  let everyone: IconPlace | undefined;
  let last: DiagramNode | undefined;
  const node = (raw: string): string | null => {
    let icon: IconPlace | undefined;
    let text = raw
      .replace(mark, (_, all?: string, place?: string) => {
        if (all) everyone = place as IconPlace;
        else icon = place as IconPlace;
        return "";
      })
      .trim()
      .replace(/^[-•*]\s+/, "");
    const strong = /^\*(.+)\*$/.test(text);
    if (strong) text = text.slice(1, -1).trim();
    const round = /^\((.+)\)$/.test(text);
    if (round) text = text.slice(1, -1).trim();
    if (!text) {
      // A line with only the request is about the piece before it.
      if (last && icon) last.icon = icon;
      return null;
    }
    const key = keyOf(text);
    const known = nodes.get(key);
    if (known) {
      known.strong ||= strong;
      if (round) known.shape = "ellipse";
      known.group ??= group;
      known.icon = icon ?? known.icon;
      last = known;
    } else {
      last = {
        key,
        text: text.slice(0, 120),
        shape: round ? "ellipse" : text.endsWith("?") ? "diamond" : "rectangle",
        strong,
        group,
        icon,
      };
      nodes.set(key, last);
    }
    return key;
  };
  for (const raw of source.split(/\r?\n/).slice(0, 400)) {
    const line = markIcons(raw.trim());
    if (!line || line.startsWith("//")) continue;
    if (line.startsWith("#")) {
      title ||= line.replace(/^#+\s*/, "");
      continue;
    }
    const opening = line.match(/^(.+?)\s*\{$/);
    if (opening) {
      group = opening[1].trim();
      continue;
    }
    if (line === "}") {
      group = undefined;
      continue;
    }
    const parts = line.split(arrow);
    if (parts.length === 1) {
      node(line);
      continue;
    }
    // The name of the arrow comes after the last colon.
    const end = parts.at(-1)!;
    const colon = end.indexOf(":");
    const label =
      colon < 0
        ? ""
        : end
            .slice(colon + 1)
            .replace(mark, "")
            .trim();
    if (colon >= 0)
      parts[parts.length - 1] =
        end.slice(0, colon) + (end.slice(colon).match(mark)?.join("") ?? "");
    const steps = parts
      .filter((_, index) => index % 2 === 0)
      .map((part) =>
        part
          .split(",")
          .map(node)
          .filter((key): key is string => !!key),
      );
    for (let i = 0; i + 1 < steps.length; i++) {
      const sign = parts[i * 2 + 1];
      const back = /^</.test(sign) && !/>$/.test(sign);
      for (const a of steps[i])
        for (const b of steps[i + 1]) {
          const [from, to] = back ? [b, a] : [a, b];
          if (
            from === to ||
            links.some((link) => link.from === from && link.to === to)
          )
            continue;
          links.push({
            from,
            to,
            text: i + 2 === steps.length ? label.slice(0, 80) : "",
            dashed: sign.includes("--"),
            both: /^<.*>$/.test(sign),
          });
        }
    }
  }
  if (everyone) for (const item of nodes.values()) item.icon ??= everyone;
  return {
    title,
    nodes: [...nodes.values()].slice(0, 200),
    links: links.slice(0, 400),
  };
}

/** Any text becomes something to draw: steps in a row, or ideas around a title. */
export function diagramFromText(text: string): string {
  const lines = text
    .split(/\n|(?<=[.;!])\s+/)
    .map((line) =>
      line
        .replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "")
        .replace(/[.;!]\s*$/, "")
        .trim(),
    )
    .filter(Boolean)
    .slice(0, 40);
  if (lines.some((line) => arrow.test(line))) return lines.join("\n");
  const safe = lines.map((line) =>
    line.replace(/[>{}]/g, " ").replace(/:/g, " –"),
  );
  if (safe.length > 2 && !/^\s*\d+[.)]/m.test(text))
    return safe
      .slice(1)
      .map((line) => `${safe[0]} > ${line}`)
      .join("\n");
  return safe.length > 1 ? safe.join(" > ") : (safe[0] ?? "");
}

export type Size = { width: number; height: number };
export type Box = Size & { x: number; y: number };

/** Places the pieces: the wider or the taller arrangement, whichever fits a screen better. */
export function placeDiagram(
  diagram: Diagram,
  sizes: Map<string, Size>,
  labels: (Size | null)[],
): Map<string, Box> {
  const grouped = diagram.nodes.some((node) => node.group);
  const arrange = (rankdir: "LR" | "TB") => {
    const graph = new Graph({ compound: true, multigraph: true });
    graph.setGraph({
      rankdir,
      nodesep: grouped ? 80 : 56,
      ranksep: grouped ? 110 : 96,
    });
    graph.setDefaultEdgeLabel(() => ({}));
    for (const node of diagram.nodes) {
      graph.setNode(node.key, { ...sizes.get(node.key)! });
      if (!node.group) continue;
      graph.setNode(`g:${node.group}`, {});
      graph.setParent(node.key, `g:${node.group}`);
    }
    diagram.links.forEach((link, index) =>
      graph.setEdge(
        link.from,
        link.to,
        {
          width: labels[index]?.width ?? 0,
          height: labels[index]?.height ?? 0,
          labelpos: "c",
        },
        String(index),
      ),
    );
    layout(graph);
    const boxes = new Map<string, Box>();
    for (const node of diagram.nodes) {
      const { x, y, width, height } = graph.node(node.key) as Box;
      boxes.set(node.key, {
        x: x - width / 2,
        y: y - height / 2,
        width,
        height,
      });
    }
    const all = [...boxes.values()];
    const width =
      Math.max(...all.map((box) => box.x + box.width)) -
      Math.min(...all.map((box) => box.x));
    const height =
      Math.max(...all.map((box) => box.y + box.height)) -
      Math.min(...all.map((box) => box.y));
    return { boxes, off: Math.abs(Math.log(width / height / 1.7)) };
  };
  const wide = arrange("LR");
  const tall = arrange("TB");
  return (tall.off < wide.off ? tall : wide).boxes;
}
