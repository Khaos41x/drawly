import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Search, Trash2 } from "lucide-react";
import { listChats, removeChat, type Chat } from "./lib/ai";
import { listTitles } from "./lib/cloud";
import { fold } from "./lib/search";
import { friendlyError } from "./lib/supabase";
import { when } from "./lib/when";

/** Every chat with Otto, the ones of this board first. */
export function AiHistory({
  board,
  current,
  limit,
  onOpen,
  onRemoved,
}: {
  board?: string;
  /** How many to show before asking for the rest. */
  limit?: number;
  current?: string;
  onOpen: (chat: Chat) => void;
  onRemoved?: (chat: Chat) => void;
}) {
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [titles, setTitles] = useState(new Map<string, string>());
  const [term, setTerm] = useState("");
  const [asking, setAsking] = useState("");
  const [all, setAll] = useState(!limit);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    Promise.all([listChats(), listTitles()])
      .then(([list, boards]) => {
        if (!alive) return;
        setTitles(new Map(boards.map((item) => [item.id, item.titulo])));
        setChats(list);
      })
      .catch((cause: unknown) => alive && setError(friendlyError(cause)));
    return () => {
      alive = false;
    };
  }, []);
  const groups = useMemo(() => {
    const wanted = fold(term.trim());
    const found = (chats ?? []).filter(
      (chat) =>
        titles.has(chat.quadro) &&
        fold(`${chat.titulo} ${titles.get(chat.quadro)}`).includes(wanted),
    );
    return board
      ? ([
          ["Neste quadro", found.filter((chat) => chat.quadro === board)],
          ["Em outros quadros", found.filter((chat) => chat.quadro !== board)],
        ] as const)
      : ([["", found]] as const);
  }, [chats, titles, term, board]);
  if (error)
    return (
      <p className="ai-note error" role="alert">
        {error}
      </p>
    );
  if (!chats) return <p className="ai-note">Abrindo as conversas</p>;
  if (!chats.length)
    return <p className="ai-note">As conversas com o Otto ficam aqui.</p>;
  // Searching looks at everything, and a few do not need a search.
  const short = !all && !term && chats.length > limit!;
  return (
    <div className="ai-history">
      {chats.length > 5 && (
        <label className="ai-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar conversa"
            placeholder="Buscar conversa"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
          />
        </label>
      )}
      {groups.map(
        ([name, list]) =>
          list.length > 0 && (
            <section key={name}>
              {name && <h3>{name}</h3>}
              <ul>
                {list.slice(0, short ? limit : undefined).map((chat) => (
                  <li
                    key={chat.papo}
                    className={chat.papo === current ? "current" : undefined}
                  >
                    <button type="button" onClick={() => onOpen(chat)}>
                      <span className="truncate">{chat.titulo}</span>
                      <small className="truncate">
                        {chat.quadro !== board &&
                          `${titles.get(chat.quadro)}, `}
                        {when(chat.quando)}
                      </small>
                    </button>
                    {asking === chat.papo ? (
                      <button
                        type="button"
                        className="danger-text"
                        autoFocus
                        onBlur={() => setAsking("")}
                        onClick={() =>
                          void removeChat(chat.papo)
                            .then(() => {
                              setChats((old) =>
                                old!.filter((item) => item !== chat),
                              );
                              onRemoved?.(chat);
                            })
                            .catch((cause: unknown) =>
                              setError(friendlyError(cause)),
                            )
                        }
                      >
                        Apagar
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Apagar conversa: ${chat.titulo.slice(0, 60)}`}
                        onClick={() => setAsking(chat.papo)}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
      {short && (
        <button
          type="button"
          className="text-button ai-more"
          onClick={() => setAll(true)}
        >
          Ver as {chats.length} conversas
          <ChevronDown size={15} aria-hidden="true" />
        </button>
      )}
      {groups.every(([, list]) => !list.length) && (
        <p className="ai-note">Nenhuma conversa com essas palavras.</p>
      )}
    </div>
  );
}
