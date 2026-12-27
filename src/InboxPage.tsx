import { useState } from "react";
import { Avatar } from "./Avatar";
import { pieces, type useInbox } from "./lib/comments";
import { colorOf } from "./lib/people";
import { when } from "./lib/when";

export function InboxPage({
  inbox,
  onOpen,
}: {
  inbox: ReturnType<typeof useInbox>;
  onOpen: (board: string, thread: string) => void;
}) {
  const [resolved, setResolved] = useState(false);
  const items = inbox.items?.filter((item) => item.resolvido === resolved);
  return (
    <div className="inbox-page">
      <header className="page-heading">
        <h1>Comentários</h1>
      </header>
      <div className="tabs" role="group" aria-label="Mostrar">
        <button aria-pressed={!resolved} onClick={() => setResolved(false)}>
          Abertos
        </button>
        <button aria-pressed={resolved} onClick={() => setResolved(true)}>
          Resolvidos
        </button>
      </div>
      {inbox.error && (
        <div className="notice error" role="alert">
          {inbox.error}
        </div>
      )}
      {items?.length ? (
        <ul className="inbox-list">
          {items.map((item) => (
            <li key={item.id}>
              <button onClick={() => onOpen(item.quadro_id, item.conversa)}>
                <Avatar name={item.autor} color={colorOf(item.autor_id)} />
                <span>
                  <span className="inbox-meta">
                    <strong>{item.autor}</strong> em {item.quadro}
                    <time dateTime={item.criado_em}>
                      {when(item.criado_em)}
                    </time>
                  </span>
                  <span>
                    {pieces(item.texto).map((piece, index) =>
                      piece.person ? (
                        <b key={index}>{piece.text}</b>
                      ) : (
                        piece.text
                      ),
                    )}
                  </span>
                </span>
                {item.novo && (
                  <span className="new-dot" role="img" aria-label="Novo" />
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        items && (
          <div className="empty-state">
            <h2>
              {resolved
                ? "Nada resolvido ainda"
                : "Ninguém está esperando você"}
            </h2>
            <p>
              Quando alguém escrever @ e o seu nome num quadro, ou responder uma
              conversa sua, aparece aqui.
            </p>
          </div>
        )
      )}
    </div>
  );
}
