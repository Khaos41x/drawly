import { Scene } from "./Art";
import { useEffect, useState } from "react";
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import {
  ArrowUpRight,
  Bug,
  ChevronDown,
  CircleDot,
  FileText,
  FolderTree,
  LoaderCircle,
  LockKeyhole,
  Network,
  Plus,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import { AiFace } from "./Art";
import { SidePanel } from "./SidePanel";
import { applyProposal } from "./lib/aiScene";
import { proposalOfFindings } from "./lib/findings";
import { showElements } from "./lib/diagramScene";
import { readToken, repoOf, saveToken } from "./lib/github";
import { iconFor, iconSvg } from "./lib/icons";
import { friendlyError } from "./lib/supabase";
import { useStudio } from "./studioContext";
import type { Proposal } from "./lib/ai";
import type { GitHub } from "./useGitHub";
import type { Ai } from "./useAi";

const octocat = iconFor("GitHub")!;
const Octocat = ({ size }: { size: number }) => (
  <span
    aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: iconSvg(octocat, size) }}
  />
);

/** What Otto does best with a repository in hand. */
const jobs: [LucideIcon, string, string][] = [
  [
    Network,
    "Desenhar a arquitetura",
    "Leia o código deste repositório e desenhe a arquitetura no quadro: as partes reais, o que cada uma faz e como conversam. Aqui, explique em poucas linhas as decisões que mais pesam.",
  ],
  [
    FolderTree,
    "Desenhar as pastas",
    "Desenhe no quadro um mapa da estrutura de pastas deste repositório, com o papel de cada parte importante.",
  ],
  [
    FileText,
    "Resumir o projeto",
    "Escreva no documento um resumo deste repositório para quem chega hoje: o que ele faz, como está organizado, como rodar, o que está em andamento e por onde começar a ler.",
  ],
  [
    ShieldAlert,
    "Procurar vulnerabilidades",
    "Confira as vulnerabilidades conhecidas das dependências e leia os pontos sensíveis do código: login, permissões, entrada de dados, segredos. Mostre o que é confirmado e o que é suspeita, com gravidade, arquivo e correção.",
  ],
  [
    Bug,
    "Procurar bugs e riscos",
    "Leia as partes principais do código e aponte os bugs e riscos mais sérios: onde estão, como acontecem, o impacto e a menor correção.",
  ],
  [
    CircleDot,
    "Issues em um Kanban",
    "Leia as issues abertas deste repositório e transforme em cartões no Kanban deste quadro, agrupadas por prioridade. Se não houver Kanban neste quadro, crie um.",
  ],
];

export function GitHubPanel({
  github,
  ai,
  onPreview,
}: {
  github: GitHub;
  ai: Ai;
  onPreview: (proposal: Proposal | null) => void;
}) {
  const { api, board, setPanel, readOnly, mode, setMode } = useStudio();
  const [placed, setPlaced] = useState<Proposal["adicionar"] | null>(null);
  // Undone on the board itself: there is nothing left to show.
  useEffect(() => {
    if (!placed || !api) return;
    const ids = new Set(placed.map((item) => item.id));
    return api.onChange((elements) => {
      const mine = elements.filter((item) => ids.has(item.id));
      if (mine.length && mine.every((item) => item.isDeleted)) setPlaced(null);
    });
  }, [placed, api]);
  const { link, findings, setFindings, error, setError, look, save } = github;
  const [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  useEffect(() => {
    if (!api || !findings?.length || readOnly) return;
    let alive = true;
    void proposalOfFindings(findings, api.getSceneElements()).then((made) => {
      if (!alive) return;
      setProposal(made);
      onPreview(made);
    });
    return () => {
      alive = false;
      onPreview(null);
    };
  }, [api, findings, onPreview, readOnly]);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
    }
  };
  const pull = findings?.find((item) => item.pull)?.pull;
  return (
    <SidePanel title="GitHub" onClose={() => setPanel(null)}>
      <div className="panel-scroll github-panel">
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {link === null && (
          <>
            <div className="github-story" aria-hidden="true">
              <Octocat size={34} />
              <svg
                viewBox="0 0 90 26"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 15C16 5 30 4 37 11C43 18 33 23 32 16C32 8 56 8 85 13M77 6L86 13L77 20" />
              </svg>
              <span>Redis</span>
            </div>
            <h3>O Otto lê o seu código.</h3>
            <p>
              Ligue um repositório e peça a arquitetura, um resumo, as falhas ou
              tire dúvidas. E quando o código usar um serviço que não está no
              quadro, ele aparece aqui.
            </p>
          </>
        )}
        {link === null && !readOnly && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const repositorio = repoOf(String(form.get("repo")));
              if (!repositorio)
                return setError("Use dono/nome ou o endereço do repositório.");
              void run(async () => {
                saveToken(String(form.get("chave") ?? ""));
                const next = { repositorio, ignorados: [] };
                await save(next);
                await look(next);
              });
            }}
          >
            <label className="field">
              <span>Repositório</span>
              <input
                name="repo"
                required
                autoFocus
                spellCheck={false}
                autoComplete="off"
                placeholder="dono/nome ou o endereço"
              />
            </label>
            <details open={!!readToken()}>
              <summary>
                <LockKeyhole size={16} aria-hidden="true" />É privado?
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div>
                <p>
                  <a
                    href="https://github.com/settings/personal-access-tokens/new"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Crie uma chave no GitHub
                  </a>{" "}
                  só para esse repositório, com “Contents” e “Pull requests” em
                  modo leitura. Ela fica só neste navegador.
                </p>
                <input
                  name="chave"
                  type="password"
                  autoComplete="off"
                  defaultValue={readToken()}
                  aria-label="Chave do GitHub"
                  placeholder="github_pat_…"
                />
              </div>
            </details>
            <button disabled={busy}>
              {busy && <LoaderCircle className="spin" size={16} />}
              {busy ? "Lendo o código…" : "Ligar repositório"}
            </button>
          </form>
        )}
        {link === null && readOnly && (
          <Scene small art="github" title="Nenhum repositório ligado">
            <p>Quem edita o quadro pode ligar um.</p>
          </Scene>
        )}
        {link && (
          <>
            <a
              className="repo-name"
              href={`https://github.com/${link.repositorio}`}
              target="_blank"
              rel="noreferrer"
            >
              <Octocat size={18} />
              <span>{link.repositorio}</span>
            </a>
            {!readOnly && (
              <section className="repo-otto">
                <h3>
                  <AiFace size={26} />
                  Peça ao Otto
                </h3>
                <ul>
                  {jobs.map(([Icon, label, prompt]) => (
                    <li key={label}>
                      <button
                        type="button"
                        onClick={() => {
                          ai.newChat();
                          setPanel("ia");
                          void ai.askFor(prompt, [], { rotulo: label });
                        }}
                      >
                        <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    ai.newChat();
                    setPanel("ia");
                  }}
                >
                  Perguntar outra coisa
                </button>
              </section>
            )}
            {placed && (
              <div className="repo-placed" role="status">
                <strong>Pronto, já está no quadro.</strong>
                <div>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      if (mode === "documento") setMode("dividido");
                      showElements(api!, placed);
                    }}
                  >
                    Ver onde ficou
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      const gone = new Set(placed.map((item) => item.id));
                      api!.updateScene({
                        elements: api!
                          .getSceneElementsIncludingDeleted()
                          .map((item) =>
                            gone.has(item.id)
                              ? newElementWith(item, { isDeleted: true })
                              : item,
                          ),
                        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
                      });
                      setPlaced(null);
                      void look(link);
                    }}
                  >
                    Desfazer
                  </button>
                </div>
              </div>
            )}
            {!findings && !error && (
              <LoaderCircle className="spin panel-wait" aria-label="Olhando" />
            )}
            {findings && !findings.length && !placed && (
              <>
                <h3>Código e desenho contam a mesma história.</h3>
                <p>Nenhum serviço ficou de fora.</p>
              </>
            )}
            {!!findings?.length && (
              <>
                <h3>
                  O código mudou.
                  <br />O desenho ainda não.
                </h3>
                <p>
                  {pull ? (
                    <>
                      {pull.author} abriu o pedido{" "}
                      <a href={pull.url} target="_blank" rel="noreferrer">
                        “{pull.title}”
                      </a>
                      , que usa o que não está neste quadro.
                    </>
                  ) : findings.length === 1 ? (
                    "O código usa um serviço que não está neste quadro."
                  ) : (
                    `O código usa ${findings.length} serviços que não estão neste quadro.`
                  )}
                </p>
                <ul className="finding-list">
                  {findings.map((finding) => (
                    <li key={finding.key}>
                      {finding.pull ? (
                        <ArrowUpRight size={16} aria-hidden="true" />
                      ) : (
                        <Plus size={16} aria-hidden="true" />
                      )}
                      <div>
                        <strong>{finding.name}</strong>
                        <span className="truncate" title={finding.file}>
                          {finding.pull ? "chegando em" : "em"} {finding.file}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
                {!readOnly && (
                  <div className="finding-actions">
                    <button
                      disabled={busy || !proposal}
                      onClick={() =>
                        void run(async () => {
                          onPreview(null);
                          await applyProposal(api!, board.id, proposal!);
                          const made = proposal!.adicionar;
                          setPlaced(made);
                          setFindings([]);
                          // In the document alone, nobody would see it arrive.
                          if (mode === "documento") setMode("dividido");
                          setTimeout(
                            () => {
                              showElements(api!, made);
                              api!.selection.select([...made]);
                            },
                            mode === "documento" ? 500 : 0,
                          );
                        })
                      }
                    >
                      Colocar no quadro
                    </button>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await save({
                            ...link,
                            ignorados: [
                              ...link.ignorados,
                              ...findings.map((item) => item.key),
                            ],
                          });
                          setFindings([]);
                        })
                      }
                    >
                      Agora não
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
      {link && (
        <footer className="github-foot">
          <button
            className="text-button"
            disabled={busy || (!findings && !error)}
            onClick={() => void look(link)}
          >
            Olhar de novo
          </button>
          {!readOnly && (
            <button
              className="text-button"
              disabled={busy}
              onClick={() => void run(() => save(null))}
            >
              Desligar
            </button>
          )}
        </footer>
      )}
    </SidePanel>
  );
}
