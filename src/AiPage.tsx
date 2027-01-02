import { useRef, useState } from "react";
import { AiConnect } from "./AiConnect";
import { AiField, type FieldHandle } from "./AiField";
import { AiHistory } from "./AiHistory";
import { AiIdeas } from "./AiIdeas";
import { Art } from "./Art";
import {
  AI_NAME,
  leaveChat,
  useAiLink,
  useAiSettings,
  whoAnswers,
} from "./lib/ai";
import { ideasFor } from "./lib/ideas";
import "./ai.css";

/** Otto in the account: ask first, then what was asked, then how he thinks. */
export function AiPage({
  userId,
  onOpenBoard,
  onBegin,
}: {
  userId: string;
  onOpenBoard: (id: string) => void;
  /** Opens a new board with this already asked. */
  onBegin: (text: string, photo: string) => Promise<boolean>;
}) {
  const settings = useAiSettings(userId);
  const { computers } = useAiLink(userId);
  const field = useRef<FieldHandle>(null);
  const [going, setGoing] = useState(false);
  const who = whoAnswers(settings.choice, settings.connected, computers);
  const model = who.models.find((item) => item.id === who.model)?.nome;
  const begin = async (text: string, photo = "") => {
    if (going) return false;
    setGoing(true);
    const gone = await onBegin(text, photo);
    setGoing(false);
    return gone;
  };
  const past = (
    <section className="ai-past">
      <h2>Conversas</h2>
      <AiHistory
        limit={5}
        onOpen={(chat) => {
          leaveChat(chat.papo);
          onOpenBoard(chat.quadro);
        }}
      />
    </section>
  );
  return (
    <div className="ai-page">
      <header>
        <Art name={who.online ? "pedir" : "dormindo"} width={168} />
        <h1>{who.online ? "O que vamos fazer?" : `Acorde o ${AI_NAME}`}</h1>
        <p className="ai-state" role="status">
          <i className={who.online ? "online-dot" : "offline-dot"} />
          {who.online
            ? `Pensando com o ${who.model && model ? model : who.name}, ${who.where}`
            : "Ligue uma IA aqui embaixo. Leva um minuto"}
        </p>
      </header>
      {who.online && (
        <section className="ai-start" aria-busy={going}>
          <AiField
            place="inicio"
            handle={field}
            placeholder="Peça um desenho, um texto ou uma resposta"
            onSend={begin}
          />
          <AiIdeas
            short
            ideas={ideasFor({ document: false, repo: false })}
            onPick={(idea) => void begin(idea)}
            onPhoto={() => field.current?.pickPhoto()}
          />
        </section>
      )}
      {who.online && past}
      <section className="ai-mind">
        {who.online && <h2>Como o {AI_NAME} pensa</h2>}
        <AiConnect settings={settings} computers={computers} />
        <label className="ai-ask">
          <span>
            <strong>Perguntar antes de mudar o quadro</strong>
            {/* Both texts share one cell, so switching never changes the height. */}
            <small className={settings.ask ? "" : "off"}>
              O {AI_NAME} mostra a ideia tracejada e você decide se fica
            </small>
            <small className={settings.ask ? "off" : ""}>
              Desligado: o {AI_NAME} trabalha ao vivo na sua frente, e um clique
              desfaz
            </small>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={settings.ask}
            onChange={(event) => settings.setAsk(event.target.checked)}
          />
        </label>
      </section>
      {!who.online && past}
    </div>
  );
}
