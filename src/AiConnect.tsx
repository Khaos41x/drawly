import { useState } from "react";
import { ArrowUpRight, Check, Copy, LoaderCircle } from "lucide-react";
import { AgentLogo } from "./AgentLogo";
import {
  whoAnswers,
  type Agent,
  type Computer,
  type useAiSettings,
} from "./lib/ai";
import { services, type Service } from "./lib/services";

const command = "npx drawly-mcp@latest conectar";
const plans: { agent: Agent; name: string; note: string }[] = [
  {
    agent: "claude",
    name: "Claude",
    note: "Pro, Max ou Team, pelo Claude Code",
  },
  { agent: "codex", name: "ChatGPT", note: "Plus, Pro ou Team, pelo Codex" },
];

/** Every way of giving Otto something to think with, in one place. */
export function AiConnect({
  settings,
  computers,
  onlyKeys,
  onReady,
}: {
  settings: ReturnType<typeof useAiSettings>;
  computers: Computer[];
  /** On a phone there is no terminal. */
  onlyKeys?: boolean;
  onReady?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState<Service["id"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const who = whoAnswers(settings.choice, settings.connected, computers);
  const attempt = (work: () => void) => {
    try {
      work();
      setError("");
    } catch (cause) {
      setError((cause as Error).message);
    }
  };
  const use = (choice: Parameters<typeof settings.choose>[0]) =>
    attempt(() => {
      settings.choose(choice);
      onReady?.();
    });
  const state = (on: boolean, choose: () => void) =>
    on ? (
      <span className="ai-on">
        <Check size={15} aria-hidden="true" />
        Em uso
      </span>
    ) : (
      <button type="button" className="secondary" onClick={choose}>
        Usar
      </button>
    );
  return (
    <div className="ai-connect">
      {!onlyKeys && (
        <section>
          <h3>Com a assinatura que você já paga</h3>
          <p>
            Rode no seu computador e deixe a janela aberta. Sua conta fica lá, o
            Drawly só manda os pedidos.
          </p>
          <div className="ai-command">
            <code>{command}</code>
            <button
              type="button"
              aria-label="Copiar comando"
              onClick={() =>
                void navigator.clipboard
                  .writeText(command)
                  .then(() => setCopied(true))
                  .catch(() =>
                    setError("Não deu para copiar. Selecione o texto."),
                  )
              }
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
          </div>
          <ul className="ai-list">
            {plans.map(({ agent, name, note }) => {
              const places = computers.filter((item) =>
                item.agentes.includes(agent),
              );
              return (
                <li key={agent}>
                  <AgentLogo id={agent} />
                  <div>
                    <strong>{name}</strong>
                    <span>
                      {places.length
                        ? `Ligado em ${places.map((item) => item.computador).join(" e ")}`
                        : computers.length
                          ? "Não encontrei neste computador"
                          : note}
                    </span>
                  </div>
                  {places.length > 0 &&
                    state(who.agent === agent, () => use({ agent }))}
                </li>
              );
            })}
          </ul>
          {!computers.length && (
            <p className="ai-waiting" role="status">
              <i className="offline-dot" />
              Esperando o seu computador
            </p>
          )}
          {who.outdated && (
            <p className="ai-note" role="status">
              A janela aberta no seu computador é de uma versão antiga. Feche e
              rode o comando de novo para escolher o modelo e pesquisar na web.
            </p>
          )}
        </section>
      )}
      <section>
        <h3>Com uma chave de API</h3>
        <p>
          A chave fica só neste navegador e os pedidos vão direto para a empresa
          dela, que cobra pelo uso.
        </p>
        <ul className="ai-list">
          {services.map((service) => {
            const has = settings.connected.includes(service.id);
            const editing = open === service.id;
            return (
              <li key={service.id} className={editing ? "open" : undefined}>
                <AgentLogo id={service.id} />
                <div>
                  <strong>{service.nome}</strong>
                  <span>{has ? "Chave guardada" : service.nota}</span>
                </div>
                {has ? (
                  <>
                    <button
                      type="button"
                      className="text-button"
                      aria-label={`Tirar a chave: ${service.nome}`}
                      onClick={() =>
                        attempt(() => settings.disconnect(service.id))
                      }
                    >
                      Tirar
                    </button>
                    {state(who.service?.id === service.id, () =>
                      use({ agent: "chave", service: service.id }),
                    )}
                  </>
                ) : (
                  !editing && (
                    <button
                      type="button"
                      className="secondary"
                      aria-label={`Conectar ${service.nome}`}
                      onClick={() => {
                        setError("");
                        setOpen(service.id);
                      }}
                    >
                      Conectar
                    </button>
                  )
                )}
                {editing && !has && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      const key = String(
                        new FormData(event.currentTarget).get("chave"),
                      ).trim();
                      if (!key) return;
                      setBusy(true);
                      setError("");
                      settings
                        .connect(service, key)
                        .then(() => {
                          setOpen(null);
                          onReady?.();
                        })
                        .catch((cause: Error) => setError(cause.message))
                        .finally(() => setBusy(false));
                    }}
                  >
                    <input
                      name="chave"
                      type="password"
                      autoFocus
                      autoComplete="off"
                      spellCheck={false}
                      aria-label={`Chave: ${service.nome}`}
                      placeholder={service.exemplo}
                    />
                    <div>
                      <a href={service.chaves} target="_blank" rel="noreferrer">
                        Criar uma chave
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          setOpen(null);
                          setError("");
                        }}
                      >
                        Cancelar
                      </button>
                      <button disabled={busy}>
                        {busy && <LoaderCircle className="spin" size={15} />}
                        {busy ? "Testando" : "Conectar"}
                      </button>
                    </div>
                    {error && (
                      <p className="ai-note error" role="alert">
                        {error}
                      </p>
                    )}
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {error && !open && (
        <p className="ai-note error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
