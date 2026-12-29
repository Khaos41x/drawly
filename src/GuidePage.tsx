import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ArrowUpRight, ChevronDown, Moon, Search, Sun } from "lucide-react";
import { Scene } from "./Art";
import { Brand } from "./Brand";
import { Keys, ShortcutList } from "./Keys";
import { Stroke } from "./Stroke";
import { excerptOf, guide, plainText, searchGuide } from "./lib/guide";
import { isMac, shortcutGroups, wordsOf } from "./lib/help";
import { highlight } from "./lib/search";
import "./help.css";

const issues = "https://github.com/Khaos41x/drawly/issues";
const inline = /(\*\*[^*]+\*\*|`[^`]+`|\[\[.+?\]\](?!\])|\[[^\]]+\]\([^)]+\))/;

/** Bold, code, keys and links: what the guide uses of Markdown. */
function Line({ children }: { children: string }) {
  return children.split(inline).map((piece, index): ReactNode => {
    if (piece.startsWith("[["))
      return <Keys key={index} combo={piece.slice(2, -2)} />;
    if (piece.startsWith("**"))
      return <strong key={index}>{piece.slice(2, -2)}</strong>;
    if (piece.startsWith("`"))
      return <code key={index}>{piece.slice(1, -1)}</code>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(piece);
    if (!link) return <Fragment key={index}>{piece}</Fragment>;
    const away = !link[2].startsWith("#");
    return (
      <a
        key={index}
        href={link[2]}
        {...(away && { target: "_blank", rel: "noopener noreferrer" })}
      >
        {link[1]}
      </a>
    );
  });
}

function Command({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="guide-code">
      <pre>
        <code>{children}</code>
      </pre>
      <button
        type="button"
        className="text-button"
        onClick={() =>
          void navigator.clipboard.writeText(children).then(
            () => setCopied(true),
            () => setCopied(false),
          )
        }
      >
        {copied ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}

const cells = (row: string) => row.replace(/^\| | \|$/g, "").split(" | ");

function Block({ children: text }: { children: string }) {
  if (text === "{{atalhos}}")
    return <ShortcutList groups={shortcutGroups} level="h4" />;
  if (text.startsWith("```")) return <Command>{text.slice(4, -4)}</Command>;
  const lines = text.split("\n");
  if (text.startsWith("- ") || text.startsWith("1. ")) {
    const List = text.startsWith("- ") ? "ul" : "ol";
    return (
      <List>
        {lines.map((line) => (
          <li key={line}>
            <Line>{line.replace(/^(- |\d+\. )/, "")}</Line>
          </li>
        ))}
      </List>
    );
  }
  if (text.startsWith("| ")) {
    const [head, ...rows] = lines.map(cells);
    return (
      <table>
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell) => (
                <td key={cell}>
                  <Line>{cell}</Line>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  return (
    <p>
      <Line>{text}</Line>
    </p>
  );
}

function Index({ active, onGo }: { active: string; onGo?: () => void }) {
  return guide.map((chapter) => (
    <section key={chapter.title}>
      <h2>{chapter.title}</h2>
      <ul>
        {chapter.topics.map((topic) => (
          <li key={topic.id}>
            <a
              href={`#${topic.id}`}
              aria-current={active === topic.id ? "location" : undefined}
              onClick={onGo}
            >
              {topic.title}
            </a>
          </li>
        ))}
      </ul>
    </section>
  ));
}

function Marked({ children, query }: { children: string; query: string }) {
  const word =
    wordsOf(query).find((item) => highlight(children, item)[1]) ?? "";
  const [before, hit, after] = highlight(children, word);
  return (
    <>
      {before}
      {hit && <mark>{hit}</mark>}
      {after}
    </>
  );
}

/** The public guide, at /ajuda: no account, and an address for each topic. */
export default function GuidePage() {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("cloud-theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  const [query, setQuery] = useState("");
  const [active, setActive] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const index = useRef<HTMLDetailsElement>(null);
  const article = useRef<HTMLElement>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem("cloud-theme", theme);
    } catch {
      /* Only the preference is lost. */
    }
  }, [theme]);
  useEffect(() => {
    // The text arrives after the browser looked for the address.
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
    const seen = new IntersectionObserver(
      (entries) => {
        const here = entries.find((entry) => entry.isIntersecting);
        if (!here) return;
        setActive(here.target.id);
        index.current?.parentElement
          ?.querySelector(`nav a[href="#${here.target.id}"]`)
          ?.scrollIntoView({ block: "nearest" });
      },
      { rootMargin: "-100px 0px -75% 0px" },
    );
    article.current
      ?.querySelectorAll(".guide-topic")
      .forEach((topic) => seen.observe(topic));
    const key = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k")
        return;
      event.preventDefault();
      field.current?.focus();
      field.current?.select();
    };
    addEventListener("keydown", key);
    return () => {
      seen.disconnect();
      removeEventListener("keydown", key);
    };
  }, []);
  const searching = !!query.trim();
  const hits = searching ? searchGuide(query) : [];
  return (
    <div className="guide">
      <header className="guide-top">
        <a href="/" aria-label="Página inicial do Drawly">
          <Brand />
        </a>
        <button
          className="icon-button"
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          aria-label={
            theme === "light" ? "Usar tema escuro" : "Usar tema claro"
          }
        >
          {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
        </button>
        <a className="guide-open" href="/">
          Abrir o Drawly
        </a>
      </header>
      <div className="guide-layout">
        <aside>
          <label className="help-search" role="search">
            <Search size={17} aria-hidden="true" />
            <input
              ref={field}
              type="search"
              placeholder="Buscar no guia"
              aria-label="Buscar no guia"
              autoComplete="off"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                scrollTo({ top: 0, behavior: "instant" });
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setQuery("");
              }}
            />
          </label>
          <nav aria-label="Assuntos">
            <Index active={searching ? "" : active} onGo={() => setQuery("")} />
          </nav>
          <details ref={index}>
            <summary>
              Assuntos
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <Index
              active=""
              onGo={() => {
                flushSync(() => setQuery(""));
                index.current!.open = false;
              }}
            />
          </details>
        </aside>
        <main>
          {searching && (
            <div className="guide-hits">
              <h1 role="status">
                {hits.length === 1
                  ? "1 resultado"
                  : hits.length
                    ? `${hits.length} resultados`
                    : "Nada encontrado"}
              </h1>
              <ul>
                {hits.map((hit) => (
                  <li key={hit.id}>
                    <a
                      href={`#${hit.id}`}
                      // The guide has to be back before the browser goes there.
                      onClick={() => flushSync(() => setQuery(""))}
                    >
                      <strong>
                        <Marked query={query}>{hit.title}</Marked>
                      </strong>
                      {hit.topic !== hit.title && <small>{hit.topic}</small>}
                      <span>
                        <Marked query={query}>
                          {excerptOf(plainText(hit.text, isMac()), query)}
                        </Marked>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
              {!hits.length && (
                <Scene small art="nada" title="Tente outra palavra">
                  <p>
                    Ou <a href={issues}>conte o que você procurava</a>.
                  </p>
                </Scene>
              )}
            </div>
          )}
          <article ref={article} hidden={searching}>
            <h1>Guia do Drawly</h1>
            <Stroke />
            <p className="guide-lead">
              Do primeiro rabisco ao quadro que o time inteiro usa.
            </p>
            {guide.flatMap((chapter) =>
              chapter.topics.map((topic) => (
                <section
                  key={topic.id}
                  id={topic.id}
                  className="guide-topic"
                  aria-labelledby={`${topic.id}-titulo`}
                >
                  {topic.parts.map((part, order) => {
                    const Title = order ? "h3" : "h2";
                    return (
                      <Fragment key={part.id}>
                        <Title id={order ? part.id : `${part.id}-titulo`}>
                          <a href={`#${part.id}`}>{part.title}</a>
                        </Title>
                        {/* The code in the guide has no empty lines. */}
                        {part.text
                          .split("\n\n")
                          .filter(Boolean)
                          .map((block) => (
                            <Block key={block}>{block}</Block>
                          ))}
                      </Fragment>
                    );
                  })}
                </section>
              )),
            )}
            <footer>
              <a href={issues} target="_blank" rel="noopener noreferrer">
                Encontrou um problema?
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </footer>
          </article>
        </main>
      </div>
    </div>
  );
}
