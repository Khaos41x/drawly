import { AiConnect } from "./AiConnect";
import { AiHistory } from "./AiHistory";
import { Art } from "./Art";
import {
  AI_NAME,
  leaveChat,
  useAiLink,
  useAiSettings,
  whoAnswers,
} from "./lib/ai";
import "./ai.css";

export function AiPage({
  userId,
  onOpenBoard,
}: {
  userId: string;
  onOpenBoard: (id: string) => void;
}) {
  const settings = useAiSettings(userId);
  const { computers } = useAiLink(userId);
  const who = whoAnswers(settings.choice, settings.connected, computers);
  const model = who.models.find((item) => item.id === who.model)?.nome;
  return (
    <div className="ai-page">
      <header>
        <Art name={who.online ? "pedir" : "dormindo"} width={220} />
        <h1>Este é o {AI_NAME}</h1>
        <p>
          Ele conversa, pesquisa, desenha, escreve e lê código. Você escolhe com
          que IA ele pensa.
        </p>
        <p className="ai-state" role="status">
          <i className={who.online ? "online-dot" : "offline-dot"} />
          {who.online
            ? `Pensando com o ${model ?? who.name}, ${who.where}`
            : "Ainda sem uma IA ligada"}
        </p>
      </header>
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
      <section className="ai-past">
        <h2>Conversas</h2>
        <AiHistory
          onOpen={(chat) => {
            leaveChat(chat.papo);
            onOpenBoard(chat.quadro);
          }}
        />
      </section>
    </div>
  );
}
