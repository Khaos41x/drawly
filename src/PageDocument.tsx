import { useEffect, useState, type ReactNode } from "react";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import { Drawing } from "./Drawing";
import { buildDiagram } from "./lib/diagramScene";
import type { Blocks } from "./lib/document";
import { withParts } from "./lib/excerpt";
import { safeHref, type PageContent, type PageKanban } from "./lib/page";

type Block = Blocks[number];
type Theme = "light" | "dark";
const props = (block: Block) => (block.props ?? {}) as Record<string, unknown>;

/** Text written by people: it only becomes elements React makes, never HTML. */
function Inline({ content }: { content: unknown }): ReactNode {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return null;
  return content.map((part, index) => {
    const item = part as Record<string, unknown>;
    if (item.type === "link") {
      const inside = <Inline content={item.content} />;
      const href = safeHref(item.href);
      if (item.pessoa) return <b key={index}>{inside}</b>;
      return href ? (
        <a key={index} href={href} target="_blank" rel="noopener noreferrer">
          {inside}
        </a>
      ) : (
        <span key={index}>{inside}</span>
      );
    }
    const styles = (item.styles ?? {}) as Record<string, unknown>;
    let text: ReactNode = String(item.text ?? "");
    if (styles.code) text = <code>{text}</code>;
    if (styles.bold) text = <strong>{text}</strong>;
    if (styles.italic) text = <em>{text}</em>;
    if (styles.underline) text = <u>{text}</u>;
    if (styles.strike) text = <s>{text}</s>;
    return (
      <span key={index} {...colors(styles)}>
        {text}
      </span>
    );
  });
}
const colors = (from: Record<string, unknown>) => ({
  "data-text":
    from.textColor && from.textColor !== "default"
      ? String(from.textColor)
      : undefined,
  "data-back":
    from.backgroundColor && from.backgroundColor !== "default"
      ? String(from.backgroundColor)
      : undefined,
});

export function StillKanban({ kanban }: { kanban: PageKanban }) {
  return (
    <div className="page-kanban">
      <strong>{kanban.titulo}</strong>
      <div>
        {kanban.colunas.map((column, index) => (
          <section key={index}>
            <h3>{column.nome}</h3>
            {column.cartoes.map((card, at) => (
              <p key={at} className={card.cor}>
                {card.titulo}
                {card.prazo && (
                  <time dateTime={card.prazo}>
                    {new Date(`${card.prazo}T00:00`).toLocaleDateString(
                      "pt-BR",
                      { day: "numeric", month: "short" },
                    )}
                  </time>
                )}
              </p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

function StillDiagram({ text, theme }: { text: string; theme: Theme }) {
  const [drawing, setDrawing] = useState<{
    elements: ExcalidrawElement[];
    files: BinaryFiles;
  } | null>(null);
  useEffect(() => {
    let alive = true;
    void buildDiagram(text, "pagina").then(({ elements, files }) => {
      if (alive)
        setDrawing({
          elements,
          files: Object.fromEntries(files.map((file) => [file.id, file])),
        });
    });
    return () => {
      alive = false;
    };
  }, [text]);
  return (
    drawing && (
      <Drawing
        {...drawing}
        theme={theme}
        label={`Diagrama: ${text.slice(0, 200)}`}
      />
    )
  );
}

function Table({ content }: { content: unknown }) {
  const { rows = [], headerRows = 0 } = (content ?? {}) as {
    rows?: { cells: unknown[] }[];
    headerRows?: number;
  };
  return (
    <div className="page-table">
      <table>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {row.cells.map((cell, at) => {
                const Cell = index < headerRows ? "th" : "td";
                const own = Array.isArray(cell)
                  ? { content: cell }
                  : ((cell ?? {}) as {
                      content?: unknown;
                      props?: Record<string, unknown>;
                    });
                const look = "props" in own ? (own.props ?? {}) : {};
                return (
                  <Cell
                    key={at}
                    {...colors(look)}
                    colSpan={Number(look.colspan) || undefined}
                    rowSpan={Number(look.rowspan) || undefined}
                  >
                    <Inline content={own.content} />
                  </Cell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OneBlock({
  block,
  page,
  theme,
}: {
  block: Block;
  page: PageContent;
  theme: Theme;
}) {
  const look = props(block);
  const align = String(look.textAlignment ?? "left");
  const shared = {
    ...colors(look),
    style:
      align === "center" || align === "right"
        ? ({ textAlign: align } as const)
        : undefined,
  };
  const text = <Inline content={block.content} />;
  const children = (block.children ?? []) as Blocks;
  const inside = children.length > 0 && (
    <PageBlocks blocks={children} page={page} theme={theme} />
  );
  switch (block.type) {
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(look.level) || 1));
      const Title = `h${Math.min(6, level + 1)}` as "h2";
      const title = (
        <Title data-level={level} {...shared}>
          {text}
        </Title>
      );
      return look.isToggleable ? (
        <details open>
          <summary>{title}</summary>
          {inside}
        </details>
      ) : (
        <>
          {title}
          {inside}
        </>
      );
    }
    case "toggleListItem":
      return (
        <details open>
          <summary {...shared}>{text}</summary>
          {inside}
        </details>
      );
    case "quote":
      return (
        <blockquote {...shared}>
          {text}
          {inside}
        </blockquote>
      );
    case "codeBlock":
      return (
        <pre tabIndex={0}>
          <code>{text}</code>
        </pre>
      );
    case "divider":
      return <hr />;
    case "table":
      return <Table content={block.content} />;
    case "image": {
      const source = page.imagens[String(look.url ?? "")];
      if (!source) return null;
      return (
        <figure>
          <img
            src={source}
            alt={String(look.caption || look.name || "")}
            style={{ width: Number(look.previewWidth) || undefined }}
          />
          {!!look.caption && <figcaption>{String(look.caption)}</figcaption>}
        </figure>
      );
    }
    case "kanban": {
      const kanban = page.kanbans[String(look.kanban ?? "")];
      return kanban ? <StillKanban kanban={kanban} /> : null;
    }
    case "diagrama":
      return (
        <figure>
          <StillDiagram text={String(look.texto ?? "")} theme={theme} />
        </figure>
      );
    case "trecho": {
      const ids = new Set(
        String(look.pecas ?? "")
          .split(",")
          .filter(Boolean),
      );
      const other = page.trechos?.[String(block.id)];
      const pieces =
        other?.elementos ??
        (ids.size ? withParts(page.elementos, ids) : page.elementos);
      if (!pieces.length) return null;
      return (
        <figure>
          <Drawing
            elements={pieces}
            files={other?.arquivos ?? page.arquivos}
            theme={theme}
            label={String(look.titulo || "Trecho do quadro")}
          />
          {!!look.titulo && <figcaption>{String(look.titulo)}</figcaption>}
        </figure>
      );
    }
    default:
      return (
        <>
          <p {...shared}>{text}</p>
          {inside && <div className="page-inside">{inside}</div>}
        </>
      );
  }
}

const lists: Record<string, "ul" | "ol"> = {
  bulletListItem: "ul",
  checkListItem: "ul",
  numberedListItem: "ol",
};
/** The blocks of a document as plain, light HTML: it is only for reading. */
export function PageBlocks({
  blocks,
  page,
  theme,
}: {
  blocks: Blocks;
  page: PageContent;
  theme: Theme;
}) {
  const runs: Blocks[] = [];
  for (const block of blocks) {
    const last = runs.at(-1);
    if (last && lists[String(block.type)] && last[0].type === block.type)
      last.push(block);
    else runs.push([block]);
  }
  return runs.map((run, index) => {
    const List = lists[String(run[0].type)];
    if (!List)
      return <OneBlock key={index} block={run[0]} page={page} theme={theme} />;
    return (
      <List
        key={index}
        className={run[0].type === "checkListItem" ? "checks" : undefined}
        start={
          List === "ol" ? Number(props(run[0]).start) || undefined : undefined
        }
      >
        {run.map((item, at) => (
          <li
            key={at}
            {...colors(props(item))}
            data-done={props(item).checked ? "" : undefined}
          >
            {item.type === "checkListItem" && (
              <span className="sr-only">
                {props(item).checked ? "Feito: " : "Por fazer: "}
              </span>
            )}
            <Inline content={item.content} />
            {((item.children ?? []) as Blocks).length > 0 && (
              <PageBlocks
                blocks={item.children as Blocks}
                page={page}
                theme={theme}
              />
            )}
          </li>
        ))}
      </List>
    );
  });
}
