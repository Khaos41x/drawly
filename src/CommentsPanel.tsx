import { Scene } from "./Art";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "./Avatar";
import { SidePanel } from "./SidePanel";
import { CommentCard, CommentField } from "./CommentCard";
import { addComment, plain, type Thread } from "./lib/comments";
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
  const { userId, openThread, board, mode, lostThread } = studio;
  const inText = mode !== "quadro";
  const scroll = useRef<HTMLDivElement>(null);
  const [sent, setSent] = useState("");
  // The conversation just started is the last one of the list.
  useEffect(() => {
    if (sent && threads.some(({ id }) => id === sent))
      scroll.current?.scrollTo({ top: scroll.current.scrollHeight });
  }, [sent, threads]);
  const [tab, setTab] = useState<keyof typeof tabs>("abertos");
  const shown = threads.filter((thread) =>
    tab === "resolvidos"
      ? thread.resolvido_em
      : !thread.resolvido_em &&
        (tab === "abertos" ||
          thread.para_mim ||
          thread.respostas.some((item) => item.para_mim)),
  );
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
      <div className="panel-scroll" ref={scroll}>
        {shown.map((thread) => {
          const mine = thread.autor_id === userId;
          // What was pinned to something that no longer shows is read here.
          if (openThread === thread.id && (!thread.ancora || lostThread))
            return (
              <CommentCard
                key={thread.id}
                thread={thread}
                onChanged={onChanged}
              />
            );
          const quote =
            thread.ancora && "bloco" in thread.ancora && thread.ancora.trecho;
          return (
            <button
              key={thread.id}
              className="thread-row"
              aria-current={openThread === thread.id || undefined}
              onClick={() => onOpen(thread)}
            >
              <Avatar id={thread.autor_id} name={thread.autor} />
              <span>
                <strong>{mine ? "Você" : thread.autor}</strong>
                {quote && <q className="truncate">{quote}</q>}
                <span>{plain(thread.texto)}</span>
                <small>
                  {[
                    when(thread.criado_em),
                    thread.respostas.length === 1
                      ? "1 resposta"
                      : thread.respostas.length > 1 &&
                        `${thread.respostas.length} respostas`,
                    !inText &&
                      thread.ancora &&
                      "bloco" in thread.ancora &&
                      "no documento",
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
          <Scene
            small
            art="comentario"
            title={
              tab === "resolvidos"
                ? "Nada resolvido ainda"
                : "Nenhuma conversa aberta"
            }
          >
            {tab !== "resolvidos" && (
              <p>
                {inText
                  ? "Selecione um trecho e toque em Comentar, ou fale da página toda aqui embaixo."
                  : "Toque em Comentar e depois no lugar do desenho."}
              </p>
            )}
          </Scene>
        )}
      </div>
      <footer>
        {inText && (
          <CommentField
            // On a phone the keyboard would cover the conversations.
            autoFocus={!openThread && matchMedia("(pointer: fine)").matches}
            label="Comentar na página"
            onSend={async (text) => {
              const id = await addComment(board.id, text, {});
              setTab("abertos");
              setSent(id);
              onChanged();
            }}
            onCancel={() => studio.setPanel(null)}
          />
        )}
        {mode !== "documento" && (
          <button
            className="secondary"
            onClick={() => studio.setCommenting(true)}
          >
            Comentar no quadro
          </button>
        )}
      </footer>
    </SidePanel>
  );
}
