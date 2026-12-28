import { Scene } from "./Art";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  LoaderCircle,
  LockKeyhole,
  Plus,
} from "lucide-react";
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

const octocat = iconFor("GitHub")!;
const Octocat = ({ size }: { size: number }) => (
  <span
    aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: iconSvg(octocat, size) }}
  />
);

export function GitHubPanel({
  github,
  onPreview,
}: {
  github: GitHub;
  onPreview: (proposal: Proposal | null) => void;
}) {
  const { api, board, setPanel, readOnly } = useStudio();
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
            <h3>O desenho acompanha o código.</h3>
            <p>
              Quando o código usar um serviço que não está no quadro, ele
              aparece aqui para você colocar com um clique.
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
            {!findings && !error && (
              <LoaderCircle className="spin panel-wait" aria-label="Olhando" />
            )}
            {findings && !findings.length && (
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
                          showElements(api!, proposal!.adicionar);
                          setFindings([]);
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
