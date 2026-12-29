import { memo, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";

const inline =
  /(`[^`\n]+`|\*\*[^\n]+?\*\*|(?<![\w*])[*_][^*_\n]+[*_](?![\w*])|~~[^~\n]+~~|\[[^\]\n]+\]\([^\s)]+\)|https?:\/\/[^\s<>)\]]+[^\s<>)\].,;:!?])/;
const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** Words in a line. Only web addresses become links. */
function Words({ children }: { children: string }): ReactNode {
  return children.split(inline).map((piece, index) => {
    if (index % 2 === 0) return piece;
    if (piece.startsWith("`"))
      return <code key={index}>{piece.slice(1, -1)}</code>;
    if (piece.startsWith("**"))
      return (
        <strong key={index}>
          <Words>{piece.slice(2, -2)}</Words>
        </strong>
      );
    if (piece.startsWith("~~")) return <s key={index}>{piece.slice(2, -2)}</s>;
    const [, label, address] = /^\[([^\]]+)\]\((.+)\)$/.exec(piece) ?? [
      "",
      "",
      piece,
    ];
    if (/^https?:\/\//.test(address) && URL.canParse(address))
      return (
        <a
          key={index}
          href={address}
          target="_blank"
          rel="noreferrer"
          title={address}
        >
          {label ? <Words>{label}</Words> : hostOf(address)}
        </a>
      );
    if (label) return label;
    return <em key={index}>{piece.slice(1, -1)}</em>;
  });
}

function Code({ children, language }: { children: string; language: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="md-code">
      <header>
        <span>{language}</span>
        <button
          type="button"
          aria-label="Copiar código"
          onClick={() =>
            void navigator.clipboard
              .writeText(children)
              .then(() => setCopied(true))
              .catch(() => undefined)
          }
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </header>
      <pre>
        <code>{children}</code>
      </pre>
    </div>
  );
}

const item = /^(\s*)(?:([-*+])|(\d+)[.)])\s+(.*)$/;
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll("\\|", "|"));

function List({ lines }: { lines: string[] }) {
  const base = item.exec(lines[0])![1].length;
  const rows: string[][] = [];
  for (const line of lines) {
    const found = item.exec(line);
    if (found && found[1].length <= base + 1) rows.push([line]);
    else rows.at(-1)!.push(line);
  }
  const [, , , first] = item.exec(lines[0])!;
  const Tag = first ? "ol" : "ul";
  return (
    <Tag start={first ? Number(first) : undefined}>
      {rows.map(([line, ...inner], index) => {
        const words = item.exec(line)![4];
        const [, mark, rest] = /^\[([ xX])\]\s+(.*)$/.exec(words) ?? [];
        return (
          <li key={index} className={mark ? "md-task" : undefined}>
            {mark && <input type="checkbox" readOnly checked={mark !== " "} />}
            <Words>{rest ?? words}</Words>
            {inner.length > 0 && (
              <Blocks lines={inner.map((row) => row.slice(base + 2))} />
            )}
          </li>
        );
      })}
    </Tag>
  );
}

function Blocks({ lines }: { lines: string[] }): ReactNode {
  const blocks: ReactNode[] = [];
  const put = (block: ReactNode) => blocks.push(block);
  for (let at = 0; at < lines.length;) {
    const line = lines[at];
    const key = at;
    if (!line.trim()) {
      at++;
      continue;
    }
    const until = (stop: (row: string) => boolean) => {
      const from = at++;
      while (at < lines.length && !stop(lines[at])) at++;
      return lines.slice(from, at);
    };
    const fence = /^\s*```(\S*)/.exec(line);
    if (fence) {
      const body = until((row) => /^\s*```/.test(row)).slice(1);
      at++;
      put(
        <Code key={key} language={fence[1]}>
          {body.join("\n")}
        </Code>,
      );
      continue;
    }
    const title = /^(#{1,6})\s+(.*)$/.exec(line);
    if (title) {
      at++;
      const Tag = title[1].length < 3 ? "h3" : "h4";
      put(
        <Tag key={key}>
          <Words>{title[2].replace(/\s+#+$/, "")}</Words>
        </Tag>,
      );
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      at++;
      put(<hr key={key} />);
      continue;
    }
    if (item.test(line)) {
      const rows = until(
        (row) =>
          !item.test(row) &&
          !/^\s{2,}\S/.test(row) &&
          // An empty line does not end the list when it goes on after it.
          !(!row.trim() && item.test(lines[at + 1] ?? "")),
      );
      put(<List key={key} lines={rows.filter((row) => row.trim())} />);
      continue;
    }
    if (line.startsWith(">")) {
      const rows = until((row) => !row.startsWith(">"));
      put(
        <blockquote key={key}>
          <Blocks
            lines={rows.map((row) => row.replace(/^>\s?(\[!\w+\]\s*)?/, ""))}
          />
        </blockquote>,
      );
      continue;
    }
    if (line.includes("|") && /^[\s|:-]*-[\s|:-]*$/.test(lines[at + 1] ?? "")) {
      const [head, , ...rows] = until((row) => !row.includes("|"));
      put(
        <div className="md-table" key={key} tabIndex={0}>
          <table>
            <thead>
              <tr>
                {cells(head).map((cell, index) => (
                  <th key={index}>
                    <Words>{cell}</Words>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {cells(row).map((cell, column) => (
                    <td key={column}>
                      <Words>{cell}</Words>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    const rows = until(
      (row) =>
        !row.trim() || /^(#{1,6}\s|>|\s*```)/.test(row) || item.test(row),
    );
    put(
      <p key={key}>
        <Words>{rows.join("\n")}</Words>
      </p>,
    );
  }
  return blocks;
}

/** What an AI writes: titles, lists, tables, code and links. No HTML. */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      <Blocks lines={text.replaceAll("\r", "").split("\n")} />
    </div>
  );
});
