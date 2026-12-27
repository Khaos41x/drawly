import { useState } from "react";
import { Avatar } from "./Avatar";
import { SidePanel } from "./SidePanel";
import { CommentCard } from "./CommentCard";
import { plain, type Thread } from "./lib/comments";
import { colorOf } from "./lib/people";
import { when } from "./lib/when";
import { useStudio } from "./studioContext";

const tabs = {
  abertos: "Abertos",
  mim: "Para mim",
  resolvidos: "Resolvidos",
};

export function CommentsPanel({
  threads,
  error,
  onOpen,
  onChanged,
}: {
  threads: Thread[];
  error: string;
  onOpen: (thread: Thread) => void;
  onChanged: () => void;
}) {
  const studio = useStudio();
  const { userId, people, openThread } = studio;
  const [tab, setTab] = useState<keyof typeof tabs>("abertos");
  const shown = threads.filter((thread) =>
    tab === "resolvidos"
      ? thread.resolvido_em
      : !thread.resolvido_em &&
        (tab === "abertos" ||
          thread.para_mim ||
          thread.respostas.some((item) => item.para_mim)),
  );
  const room = people.map((person) => person.id);
  return (
    <SidePanel title="Comentários" onClose={() => studio.setPanel(null)}>
      <div className="tabs" role="group" aria-label="Mostrar">
        {Object.entries(tabs).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => setTab(key as keyof typeof tabs)}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <div className="panel-scroll">
        {shown.map((thread) => {
          const mine = thread.autor_id === userId;
          // What was pinned to something that no longer shows is read here.
          if (openThread === thread.id && !thread.ancora)
            return (
              <CommentCard
                key={thread.id}
                thread={thread}
                onChanged={onChanged}
              />
            );
          return (
            <button
              key={thread.id}
              className="thread-row"
              aria-current={openThread === thread.id || undefined}
              onClick={() => onOpen(thread)}
            >
              <Avatar
                name={thread.autor}
                color={mine ? undefined : colorOf(thread.autor_id, room)}
              />
              <span>
                <strong>{mine ? "Você" : thread.autor}</strong>
                <span>{plain(thread.texto)}</span>
                <small>
                  {[
                    when(thread.criado_em),
                    thread.respostas.length === 1
                      ? "1 resposta"
                      : thread.respostas.length > 1 &&
                        `${thread.respostas.length} respostas`,
                    thread.ancora && "bloco" in thread.ancora && "no documento",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              {(thread.novo || thread.respostas.some((item) => item.novo)) && (
                <i className="new-dot" />
              )}
            </button>
          );
        })}
        {!shown.length && (
          <p className="panel-hint">
            {tab === "resolvidos"
              ? "Nada resolvido ainda."
              : "Nenhuma conversa aberta. Toque em Comentar e depois no lugar do desenho."}
          </p>
        )}
      </div>
      <footer>
        <button
          className="secondary"
          onClick={() => studio.setCommenting(true)}
        >
          Comentar no quadro
        </button>
      </footer>
    </SidePanel>
  );
}
