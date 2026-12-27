import { Graph, layout } from "@dagrejs/dagre";

export interface DiagramNode {
  key: string;
  text: string;
  shape: "rectangle" | "ellipse" | "diamond";
  /** Written as *name*: the piece that matters most. */
  strong: boolean;
  group?: string;
}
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
const keyOf = (text: string) =>
  text.toLocaleLowerCase("pt-BR").replace(/\s+/g, " ");

/**
 * One idea per line:
 *   Site > API da loja: pedido     arrow with a name
 *   API --> Discord                dashed arrow
 *   (Cliente)   Pago?   *API*      ellipse, decision, highlight
 *   Pagamentos { ... }             group
 *   # Como o pedido anda           title
 */
export function parseDiagram(source: string): Diagram {
  const nodes = new Map<string, DiagramNode>();
  const links: DiagramLink[] = [];
  let title = "";
  let group: string | undefined;
  const node = (raw: string): string | null => {
    let text = raw.trim().replace(/^[-•*]\s+/, "");
    const strong = /^\*(.+)\*$/.test(text);
    if (strong) text = text.slice(1, -1).trim();
    const round = /^\((.+)\)$/.test(text);
    if (round) text = text.slice(1, -1).trim();
    if (!text) return null;
    const key = keyOf(text);
    const known = nodes.get(key);
    if (known) {
      known.strong ||= strong;
      if (round) known.shape = "ellipse";
      known.group ??= group;
    } else
      nodes.set(key, {
        key,
        text: text.slice(0, 120),
        shape: round ? "ellipse" : text.endsWith("?") ? "diamond" : "rectangle",
        strong,
        group,
      });
    return key;
  };
  for (const raw of source.split(/\r?\n/).slice(0, 400)) {
    const line = raw.trim();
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
    const last = parts.at(-1)!;
    const colon = last.indexOf(":");
    const label = colon < 0 ? "" : last.slice(colon + 1).trim();
    if (colon >= 0) parts[parts.length - 1] = last.slice(0, colon);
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
