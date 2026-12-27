import { useCallback, useState } from "react";
import { Listening, PhoneTalk, PhoneWriter } from "./PhoneBar";
import { kanbanChange, type KanbanEdit } from "./lib/ai";
import type { Change, Column } from "./lib/kanban";
import { useSpeech } from "./lib/speech";
import { kanbanCommand } from "./lib/voice";

/** Moves cards by voice, on the phone alone. */
export function PhoneKanban({
  columns,
  apply,
}: {
  columns: Column[];
  apply: (change: Change) => void;
}) {
  const [writing, setWriting] = useState(false);
  const [idea, setIdea] = useState<{
    edits: KanbanEdit[];
    phrase: string;
  } | null>(null);
  const [lost, setLost] = useState("");
  const { heard, start, stop } = useSpeech(
    useCallback(() => setWriting(true), []),
  );
  const say = (text: string) => {
    const found = kanbanCommand(text, columns);
    setIdea(found);
    setLost(found ? "" : text);
  };
  const finish = async () => {
    const text = await stop();
    if (text) say(text);
  };
  return (
    <>
      {heard && (
        <div className="phone-over">
          <Listening
            heard={heard}
            hint="Diga o que ficou pronto"
            onStop={() => void finish()}
          />
        </div>
      )}
      {writing && (
        <PhoneWriter
          placeholder="Ex.: os textos ficaram prontos"
          onClose={() => setWriting(false)}
          onSend={(text) => {
            setWriting(false);
            say(text);
          }}
        />
      )}
      {idea || lost ? (
        <section className="phone-card" role="status">
          <h2>{idea?.phrase ?? "Não achei esse cartão"}</h2>
          {!idea && (
            <p>
              Ouvi “{lost}”. Tente “nova tarefa: revisar textos” ou “revisar
              textos ficou pronto”.
            </p>
          )}
          <div className="phone-decide">
            <button
              className="secondary"
              onClick={() => {
                setIdea(null);
                setLost("");
              }}
            >
              {idea ? "Tira" : "Fechar"}
            </button>
            <button
              onClick={() => {
                if (idea) apply(kanbanChange(idea.edits));
                else setWriting(true);
                setIdea(null);
                setLost("");
              }}
            >
              {idea ? "Fica" : "Escrever"}
            </button>
          </div>
        </section>
      ) : (
        <PhoneTalk
          onTalk={() => void start()}
          onRelease={(held) => {
            if (held) void finish();
          }}
        />
      )}
    </>
  );
}
