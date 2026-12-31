import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Circle,
  CircleCheck,
  MoreHorizontal,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import { Avatar } from "./Avatar";
import {
  addComment,
  deleteComment,
  editComment,
  pieces,
  plain,
  resolveComment,
  withMentions,
  type Anchor,
  type Comment,
  type Thread,
} from "./lib/comments";
import { colorOf } from "./lib/people";
import { friendlyError } from "./lib/supabase";
import { when } from "./lib/when";
import { useStudio } from "./studioContext";

/** Text field that completes @names. */
export function CommentField({
  label,
  initial = "",
  autoFocus,
  onSend,
  onCancel,
}: {
  label: string;
  initial?: string;
  autoFocus?: boolean;
  onSend: (text: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const { people, userId } = useStudio();
  const [text, setText] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const typed = text.match(/@([\p{L}\p{N} ]{0,30})$/u);
  const matches = typed
    ? people.filter(
        (person) =>
          person.id !== userId &&
          person.nome
            .toLocaleLowerCase("pt-BR")
            .startsWith(typed[1].toLocaleLowerCase("pt-BR")),
      )
    : [];
  const complete = (name: string) => {
    setText(text.replace(/@[\p{L}\p{N} ]*$/u, `@${name} `));
    field.current?.focus();
  };
  const send = async () => {
    const value = withMentions(text.trim(), people);
    if (!value || busy) return;
    setBusy(true);
    try {
      await onSend(value);
      setText("");
      setError("");
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="comment-field"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <textarea
        ref={field}
        rows={1}
        autoFocus={autoFocus}
        maxLength={3500}
        aria-label={label}
        placeholder={label}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (matches.length) {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setActive(
                (index) =>
                  (index +
                    (event.key === "ArrowDown" ? 1 : -1) +
                    matches.length) %
                  matches.length,
              );
              return;
            }
            if (event.key === "Enter" || event.key === "Tab") {
              event.preventDefault();
              complete(matches[active].nome);
              return;
            }
          }
          if (event.key === "Escape") onCancel?.();
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            void send();
          }
        }}
      />
      <button
        className="send-button"
        aria-label="Enviar"
        disabled={!text.trim() || busy}
      >
        <ArrowUp size={15} />
      </button>
      {matches.length > 0 && (
        <ul className="mention-list" role="listbox" aria-label="Pessoas">
          {matches.map((person, index) => (
            <li
              key={person.id}
              role="option"
              aria-selected={index === active}
              onPointerDown={(event) => {
                event.preventDefault();
                complete(person.nome);
              }}
            >
              <Avatar id={person.id} name={person.nome} />
              {person.nome}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

export function NewComment({
  anchor,
  onDone,
}: {
  anchor: Anchor;
  onDone: (id: string | null) => void | Promise<void>;
}) {
  const { board, userId, people } = useStudio();
  const card = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  // Given up without a word, it leaves; something written waits for the X.
  useEffect(() => {
    const written = () => !!card.current?.querySelector("textarea")?.value;
    const outside = (event: PointerEvent) => {
      if (!card.current?.contains(event.target as Node) && !written())
        void done.current(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") void done.current(null);
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <div className="comment-card new" ref={card}>
      <header>
        <Avatar
          id={userId}
          name={people.find((person) => person.id === userId)?.nome ?? "Você"}
        />
        <strong>Novo comentário</strong>
        <button
          type="button"
          className="icon-button"
          aria-label="Descartar"
          title="Descartar"
          onClick={() => void onDone(null)}
        >
          <X size={16} />
        </button>
      </header>
      <CommentField
        autoFocus
        label="Comente. Use @ para chamar alguém"
        onSend={async (text) => {
          await onDone(await addComment(board.id, text, { anchor }));
        }}
        onCancel={() => void onDone(null)}
      />
    </div>
  );
}

export function CommentCard({
  thread,
  onChanged,
}: {
  thread: Thread;
  onChanged: () => void;
}) {
  const { board, people, userId, readOnly } = useStudio();
  const [editing, setEditing] = useState("");
  const [error, setError] = useState("");
  const room = people.map((person) => person.id);
  const run = (work: Promise<unknown>) =>
    void work
      .then(() => {
        setError("");
        onChanged();
      })
      .catch((cause: unknown) => setError(friendlyError(cause)));
  const entry = (comment: Comment) => {
    const mine = comment.autor_id === userId;
    return (
      <div className="comment" key={comment.id}>
        <header>
          <Avatar id={comment.autor_id} name={comment.autor} />
          <strong className="truncate">{mine ? "Você" : comment.autor}</strong>
          <time dateTime={comment.criado_em}>{when(comment.criado_em)}</time>
          {(mine || board.proprietario_id === userId) && (
            <ActionMenu
              className="icon-button"
              label="Ações do comentário"
              items={[
                ...(mine
                  ? [
                      {
                        icon: Pencil,
                        label: "Editar",
                        onSelect: () => setEditing(comment.id),
                      },
                    ]
                  : []),
                {
                  icon: Trash2,
                  label: comment.pai_id ? "Apagar" : "Apagar conversa",
                  danger: true,
                  onSelect: () => run(deleteComment(comment.id)),
                },
              ]}
            >
              <MoreHorizontal size={15} aria-hidden="true" />
            </ActionMenu>
          )}
          {!comment.pai_id && (!readOnly || comment.autor_id === userId) && (
            <button
              className="icon-button"
              aria-label={thread.resolvido_em ? "Reabrir" : "Resolver"}
              title={thread.resolvido_em ? "Reabrir" : "Resolver"}
              onClick={() =>
                run(resolveComment(thread.id, !thread.resolvido_em))
              }
            >
              {thread.resolvido_em ? (
                <CircleCheck size={18} />
              ) : (
                <Circle size={18} />
              )}
            </button>
          )}
        </header>
        {editing === comment.id ? (
          <CommentField
            autoFocus
            label="Editar comentário"
            initial={plain(comment.texto)}
            onSend={async (text) => {
              await editComment(comment.id, text);
              setEditing("");
              onChanged();
            }}
            onCancel={() => setEditing("")}
          />
        ) : (
          <p>
            {pieces(comment.texto).map((piece, index) =>
              piece.person ? <b key={index}>{piece.text}</b> : piece.text,
            )}
          </p>
        )}
      </div>
    );
  };
  const author =
    thread.autor_id === userId ? "var(--ink)" : colorOf(thread.autor_id, room);
  return (
    <div
      className={thread.resolvido_em ? "comment-card resolved" : "comment-card"}
      style={{ "--person": author } as React.CSSProperties}
    >
      {entry(thread)}
      {thread.respostas.map(entry)}
      {error && <p role="alert">{error}</p>}
      {!thread.resolvido_em && (
        <CommentField
          label="Responder"
          onSend={async (text) => {
            await addComment(board.id, text, { parent: thread.id });
            onChanged();
          }}
        />
      )}
    </div>
  );
}
