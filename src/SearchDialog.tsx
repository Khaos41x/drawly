import { useEffect, useRef, useState } from "react";
import {
  FileText,
  Frame,
  LoaderCircle,
  MessageCircle,
  Search,
  SquareKanban,
} from "lucide-react";
import { plain } from "./lib/comments";
import { highlight, search, type Found } from "./lib/search";
import { friendlyError } from "./lib/supabase";

export const kindIcon = {
  quadro: Frame,
  documento: FileText,
  kanban: SquareKanban,
  comentario: MessageCircle,
};
const filters = {
  "": "Tudo",
  quadro: "Quadros",
  documento: "Documentos",
  kanban: "Kanban",
  comentario: "Comentários",
};

export function SearchDialog({
  onOpen,
  onClose,
}: {
  onOpen: (found: Found, term: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [term, setTerm] = useState("");
  const [answer, setAnswer] = useState<{ term: string; found: Found[] }>({
    term: "",
    found: [],
  });
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<keyof typeof filters>("");
  const [active, setActive] = useState(0);
  const wanted = term.trim();
  useEffect(() => dialog.current?.showModal(), []);
  useEffect(() => {
    if (wanted.length < 2) return;
    let alive = true;
    const timer = setTimeout(() => {
      search(wanted)
        .then((found) => {
          if (!alive) return;
          setAnswer({ term: wanted, found });
          setActive(0);
          setError("");
        })
        .catch((cause: unknown) => {
          if (alive) setError(friendlyError(cause));
        });
    }, 180);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [wanted]);
  const waiting = wanted.length >= 2 && answer.term !== wanted && !error;
  const found =
    wanted.length < 2
      ? []
      : answer.found.filter((item) => !filter || item.tipo === filter);
  const open = (item: Found | undefined) => {
    if (item) onOpen(item, answer.term);
  };
  useEffect(() => {
    dialog.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <dialog
      ref={dialog}
      className="search-dialog"
      aria-label="Buscar em tudo"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const step = event.key === "ArrowDown" ? 1 : -1;
          setActive((index) =>
            found.length ? (index + step + found.length) % found.length : 0,
          );
        }
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!waiting) open(found[active]);
        }}
      >
        {waiting ? (
          <LoaderCircle size={20} className="spin" aria-hidden="true" />
        ) : (
          <Search size={20} aria-hidden="true" />
        )}
        <input
          autoFocus
          role="combobox"
          aria-expanded={found.length > 0}
          aria-controls="search-results"
          aria-activedescendant={found.length ? `found-${active}` : undefined}
          aria-label="Buscar em quadros, documentos, Kanbans e comentários"
          placeholder="Buscar em tudo"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
      </form>
      <ul id="search-results" role="listbox" aria-label="Resultados">
        {found.map((item, index) => {
          const Icon = kindIcon[item.tipo];
          const [title, titleHit, titleRest] = highlight(
            item.titulo,
            answer.term,
          );
          const [text, hit, rest] = highlight(plain(item.trecho), answer.term);
          return (
            <li
              key={`${item.tipo}-${item.alvo}-${index}`}
              id={`found-${index}`}
              role="option"
              aria-selected={index === active}
              onPointerMove={() => setActive(index)}
              onClick={() => open(item)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>
                <strong className="truncate">
                  {title}
                  {titleHit && <mark>{titleHit}</mark>}
                  {titleRest}
                </strong>
                {item.trecho && (
                  <span className="truncate">
                    {text}
                    {hit && <mark>{hit}</mark>}
                    {rest}
                  </span>
                )}
              </span>
              {index === active && <kbd>Enter</kbd>}
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        !found.length && (
          <p role="status">
            {wanted.length < 2
              ? "Procure uma palavra: ela pode estar num desenho, num texto, num cartão ou num comentário."
              : waiting
                ? "Procurando…"
                : "Nada encontrado."}
          </p>
        )
      )}
      <div className="search-filters" role="group" aria-label="Onde procurar">
        {Object.entries(filters).map(([key, label]) => (
          <button
            key={key}
            className="text-button"
            aria-pressed={filter === key}
            onClick={() => {
              setFilter(key as keyof typeof filters);
              setActive(0);
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </dialog>
  );
}
