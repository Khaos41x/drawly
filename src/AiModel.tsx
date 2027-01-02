import { useId, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
} from "lucide-react";
import { place } from "./ActionMenu";
import { AgentLogo } from "./AgentLogo";
import { locals, type Local } from "./lib/ai";
import { effortNames, services } from "./lib/services";
import type { Ai } from "./useAi";

type Page = "" | "esforco" | "modelos" | "ias";

/** Model, effort and who thinks: the first four at hand, the rest one step in. */
export function AiModel({ ai, onConnect }: { ai: Ai; onConnect: () => void }) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [page, setPage] = useState<Page>("");
  const [term, setTerm] = useState("");
  const { who, choice, choose, connected, computers } = ai;
  const name = who.models.find((model) => model.id === who.model)?.nome;
  const slot = who.service?.id ?? who.agent;
  const settle = () => {
    const button = trigger.current!.getBoundingClientRect();
    place(menu.current!, button.left, button.bottom + 6, button.top - 6);
  };
  const go = (next: Page) => {
    setPage(next);
    requestAnimationFrame(() => {
      settle();
      menu.current?.querySelector("button")?.focus();
    });
  };
  const pick = (work: () => void) => {
    menu.current?.hidePopover();
    trigger.current?.focus();
    work();
  };
  const option = (
    key: string,
    label: string,
    on: boolean,
    onSelect: () => void,
    lead?: React.ReactNode,
    hint?: string,
  ) => (
    <button
      key={key}
      type="button"
      role="menuitemradio"
      aria-checked={on}
      className="text-button"
      onClick={() => pick(onSelect)}
    >
      {lead}
      <span className="truncate">{label}</span>
      {hint && <small className="menu-hint">{hint}</small>}
      {on && <Check className="menu-check" size={15} aria-hidden="true" />}
    </button>
  );
  const door = (label: string, value: string, to: Page) => (
    <button
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      className="text-button"
      onClick={() => go(to)}
    >
      <span className="truncate">{label}</span>
      {value && <small className="menu-hint">{value}</small>}
      <ChevronRight className="menu-more" size={15} aria-hidden="true" />
    </button>
  );
  const back = (label: string) => (
    <button
      type="button"
      role="menuitem"
      className="text-button menu-back"
      onClick={() => go("")}
    >
      <ChevronLeft size={15} aria-hidden="true" />
      {label}
    </button>
  );
  const model = ({ id: value, nome }: { id: string; nome: string }) =>
    option(value, nome, value === who.model, () =>
      choose({ models: { ...choice.models, [slot]: value } }),
    );
  const agents = new Set(computers.flatMap((item) => item.agentes));
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="ai-model"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-label={`Modelo: ${name ?? who.name}${who.effort ? `, esforço ${effortNames[who.effort]}` : ""}`}
      >
        <AgentLogo id={slot} size={15} />
        <span className="truncate">{name ?? who.name}</span>
        {who.effort && <small>{effortNames[who.effort]}</small>}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        className="action-menu ai-model-menu"
        aria-label="Modelo do Otto"
        onBeforeToggle={(event) => {
          if (event.newState !== "open") return;
          setPage("");
          setTerm("");
          requestAnimationFrame(settle);
        }}
        onToggle={(event) => {
          if (event.newState === "open")
            event.currentTarget.querySelector("button")?.focus();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") return event.stopPropagation();
          if (event.key === "ArrowLeft" && page) return go("");
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          const buttons = [...event.currentTarget.querySelectorAll("button")];
          const at = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          buttons
            .at((at + (event.key === "ArrowDown" ? 1 : -1)) % buttons.length)
            ?.focus();
        }}
      >
        {page === "" && (
          <>
            {who.outdated ? (
              <p className="menu-note">
                Rode o comando de novo no computador para escolher o modelo.
              </p>
            ) : (
              who.models.slice(0, 4).map(model)
            )}
            {(who.efforts.length > 0 || who.models.length > 4) &&
              !who.outdated && <hr />}
            {who.efforts.length > 0 &&
              !who.outdated &&
              door(
                "Esforço",
                who.effort ? effortNames[who.effort] : "Padrão",
                "esforco",
              )}
            {who.models.length > 4 &&
              !who.outdated &&
              door(
                "Mais modelos",
                who.models.findIndex((item) => item.id === who.model) > 3
                  ? (name ?? "")
                  : "",
                "modelos",
              )}
            <hr />
            {door("Trocar de IA", who.name, "ias")}
          </>
        )}
        {page === "esforco" && (
          <>
            {back("Esforço")}
            {option("padrao", "Padrão", !who.effort, () =>
              choose({ effort: undefined, fast: false }),
            )}
            {who.efforts.map((effort) =>
              option(effort, effortNames[effort], who.effort === effort, () =>
                // Thinking more is the opposite of Fast.
                choose({ effort, ...(effort !== "low" && { fast: false }) }),
              ),
            )}
          </>
        )}
        {page === "modelos" && (
          <>
            {back("Mais modelos")}
            {who.models.length > 16 && (
              <input
                type="search"
                className="menu-search"
                aria-label="Buscar modelo"
                placeholder="Buscar modelo"
                value={term}
                onChange={(event) => setTerm(event.target.value)}
              />
            )}
            {(who.models.length > 16
              ? who.models.filter((item) =>
                  `${item.nome} ${item.id}`
                    .toLowerCase()
                    .includes(term.trim().toLowerCase()),
                )
              : who.models.slice(4)
            ).map(model)}
          </>
        )}
        {page === "ias" && (
          <>
            {back("Trocar de IA")}
            {(Object.keys(locals) as Local[])
              .filter((agent) => agents.has(agent))
              .map((agent) =>
                option(
                  agent,
                  locals[agent],
                  who.agent === agent,
                  () => choose({ agent }),
                  <AgentLogo id={agent} size={16} />,
                  agent === "opencode" ? "seus provedores" : "assinatura",
                ),
              )}
            {services
              .filter((service) => connected.includes(service.id))
              .map((service) =>
                option(
                  service.id,
                  service.nome,
                  who.service?.id === service.id,
                  () => choose({ agent: "chave", service: service.id }),
                  <AgentLogo id={service.id} size={16} />,
                  "chave",
                ),
              )}
            {(agents.size > 0 || connected.length > 0) && <hr />}
            <button
              type="button"
              role="menuitem"
              className="text-button"
              onClick={() => pick(onConnect)}
            >
              <Plus size={16} aria-hidden="true" />
              Conectar outra
            </button>
          </>
        )}
      </div>
    </>
  );
}
