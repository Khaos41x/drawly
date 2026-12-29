import { Art } from "./Art";
import { useState } from "react";
import { Copy } from "lucide-react";
import { AgentLogo } from "./AgentLogo";
import {
  agentNames,
  useAiLink,
  useAiSettings,
  whoAnswers,
  type Agent,
} from "./lib/ai";

const command = "npx drawly-mcp@latest conectar";

export function AiPage({ userId }: { userId: string }) {
  const settings = useAiSettings(userId);
  const { computers } = useAiLink(userId);
  const [copied, setCopied] = useState(false);
  const [typing, setTyping] = useState(false);
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const who = whoAnswers(settings.agent, settings.hasKey, computers);
  const attempt = (work: () => void) => {
    try {
      work();
      setError("");
    } catch (cause) {
      setError((cause as Error).message);
    }
  };
  const row = (agent: Agent, note: string, found: boolean) => {
    const on = found && who.agent === agent;
    return (
      <li>
        <AgentLogo agent={agent} size={30} />
        <div>
          <strong>{agent === "chave" ? "Outra IA" : agentNames[agent]}</strong>
          <span>{note}</span>
        </div>
        {agent === "chave" && settings.hasKey && (
          <button
            className="text-button"
            onClick={() => attempt(() => settings.setKey(null))}
          >
            Tirar chave
          </button>
        )}
        {on ? (
          <span className="ai-on">
            <span className="online-dot" />
            Ligado
          </span>
        ) : agent === "chave" && !found ? (
          !typing && (
            <button className="secondary" onClick={() => setTyping(true)}>
              Adicionar
            </button>
          )
        ) : (
          <button
            className="secondary"
            disabled={!found}
            onClick={() => attempt(() => settings.setAgent(agent))}
          >
            Ligar
          </button>
        )}
      </li>
    );
  };
  const where = (agent: Agent) => {
    const names = computers
      .filter((item) => item.agentes.includes(agent))
      .map((item) => item.computador);
    return names.length
      ? `Encontrado em ${names.join(" e ")}`
      : computers.length
        ? "Não está instalado"
        : "Esperando o seu computador";
  };
  return (
    <div className="ai-page">
      <header>
        <Art name={computers.length ? "pedir" : "dormindo"} width={220} />
        <h1>Use a IA que você já tem</h1>
        <p>
          O Drawly conversa com o programa instalado no seu computador. Sua
          conta e sua senha ficam com ele.
        </p>
      </header>
      <div className="ai-command">
        <code>{command}</code>
        <button
          onClick={() =>
            void navigator.clipboard
              .writeText(command)
              .then(() => setCopied(true))
              .catch(() => setError("Não deu para copiar. Selecione o texto."))
          }
        >
          <Copy size={16} aria-hidden="true" />
          {copied ? "Copiado" : "Copiar"}
        </button>
      </div>
      <p className="ai-hint">
        Deixe essa janela aberta. O Drawly encontra sozinho o que estiver
        instalado.
      </p>
      <ul className="ai-agents">
        {row(
          "claude",
          where("claude"),
          computers.some((item) => item.agentes.includes("claude")),
        )}
        {row(
          "codex",
          where("codex"),
          computers.some((item) => item.agentes.includes("codex")),
        )}
        {row(
          "chave",
          "Com a sua própria chave da Anthropic, guardada só neste navegador",
          settings.hasKey,
        )}
      </ul>
      {typing && !settings.hasKey && (
        <form
          className="ai-key"
          onSubmit={(event) => {
            event.preventDefault();
            if (!/^sk-ant-\S{20,}$/.test(key.trim()))
              return setError("A chave da Anthropic começa com sk-ant-.");
            attempt(() => {
              settings.setKey(key.trim());
              settings.setAgent("chave");
              setKey("");
              setTyping(false);
            });
          }}
        >
          <label>
            Chave da Anthropic
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              autoFocus
              value={key}
              onChange={(event) => setKey(event.target.value)}
            />
          </label>
          <div>
            <button
              type="button"
              className="secondary"
              onClick={() => setTyping(false)}
            >
              Cancelar
            </button>
            <button disabled={!key.trim()}>Guardar</button>
          </div>
          <p>
            Os pedidos saem deste navegador direto para a Anthropic e gastam os
            créditos da sua chave. O Drawly nunca a recebe. Não use em
            computador dos outros.
          </p>
        </form>
      )}
      {error && (
        <p className="ai-note error" role="alert">
          {error}
        </p>
      )}
      <label className="ai-ask">
        <span>
          <strong>Perguntar antes de mudar o quadro</strong>
          <span>A IA mostra a proposta e você decide se fica</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={settings.ask}
          onChange={(event) =>
            attempt(() => settings.setAsk(event.target.checked))
          }
        />
      </label>
    </div>
  );
}
