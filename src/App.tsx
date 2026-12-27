import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { LoaderCircle, Moon, Sun } from "lucide-react";
import { AcceptInvite } from "./AcceptInvite";
import { AuthPanel } from "./AuthPanel";
import { JoinSpace } from "./JoinSpace";
import { Brand } from "./Brand";
import { useWorkspace } from "./useWorkspace";
import { collaborationEnabled } from "./lib/features";
import {
  forgetInvite,
  pendingInvite,
  readInvite,
  type Invite,
} from "./lib/space";
import type { Target } from "./lib/search";
import { useStudyRecorder } from "./lib/friends";
import { configured, friendlyError, supabase } from "./lib/supabase";

const Editor = lazy(() => import("./Editor"));
const Workspace = lazy(() =>
  import("./Workspace").then((module) => ({ default: module.Workspace })),
);
const Landing = lazy(() => import("./landing/Landing"));
/** The browser's Back button leads from the form to the landing page. */
const doors: Record<string, "login" | "signup"> = {
  "#entrar": "login",
  "#criar-conta": "signup",
};
type Theme = "light" | "dark";
function initialTheme(): Theme {
  try {
    return localStorage.getItem("cloud-theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(configured);
  const [authError, setAuthError] = useState("");
  const [theme, setTheme] = useState(initialTheme);
  const [active, setActiveState] = useState<string | null>(() => {
    const id = new URL(location.href).searchParams.get("quadro");
    return collaborationEnabled && id && /^[0-9a-f-]{36}$/i.test(id)
      ? id
      : null;
  });
  const [invite, setInvite] = useState(() => {
    if (!collaborationEnabled) return "";
    try {
      const token = new URLSearchParams(location.hash.slice(1)).get("invite");
      if (token && /^[0-9a-f]{64}$/.test(token)) {
        sessionStorage.setItem("drawly-invite", token);
        const url = new URL(location.href);
        url.hash = "";
        history.replaceState(null, "", url);
      }
      return sessionStorage.getItem("drawly-invite") || "";
    } catch {
      return "";
    }
  });
  const [space, setSpace] = useState(() =>
    collaborationEnabled && configured ? pendingInvite() : "",
  );
  const [spaceInfo, setSpaceInfo] = useState<Invite | null>();
  const [folder, setFolder] = useState("all");
  useEffect(() => {
    if (!space) return;
    let alive = true;
    readInvite(space)
      .then((info) => {
        if (!alive) return;
        if (!info) forgetInvite();
        setSpaceInfo(info);
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setSpaceInfo(null);
        setAuthError(friendlyError(error));
      });
    return () => {
      alive = false;
    };
  }, [space]);
  const [door, setDoor] = useState(() => doors[location.hash]);
  useEffect(() => {
    const read = () => setDoor(doors[location.hash]);
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  useEffect(() => {
    if (door && !session) scrollTo({ top: 0, behavior: "instant" });
    if (door && session)
      history.replaceState(null, "", location.pathname + location.search);
  }, [door, session]);
  const [target, setTarget] = useState<Target | null>(null);
  const setActive = useCallback((id: string | null, spot?: Target) => {
    setTarget(spot ?? null);
    const url = new URL(location.href);
    if (id) url.searchParams.set("quadro", id);
    else url.searchParams.delete("quadro");
    history.replaceState(null, "", url);
    setActiveState(id);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem("cloud-theme", theme);
    } catch {
      /* Theme still works without storage. */
    }
  }, [theme]);
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!alive) return;
        setSession(data.session);
        setChecking(false);
        if (error) setAuthError(friendlyError(error));
      })
      .catch((error: unknown) => {
        if (alive) {
          setAuthError(friendlyError(error));
          setChecking(false);
        }
      });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setChecking(false);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  const toggleTheme = () =>
    setTheme((current) => (current === "light" ? "dark" : "light"));
  const themeButton = (
    <button
      className="icon-button"
      onClick={toggleTheme}
      aria-label={theme === "light" ? "Usar tema escuro" : "Usar tema claro"}
    >
      {theme === "light" ? <Moon size={19} /> : <Sun size={19} />}
    </button>
  );
  if (checking || (space && !session && spaceInfo === undefined))
    return (
      <main className="center-state">
        <LoaderCircle className="spin" />
        <p>{space ? "Abrindo convite…" : "Verificando sua sessão…"}</p>
      </main>
    );
  if (
    !session &&
    configured &&
    !door &&
    !space &&
    !invite &&
    !active &&
    !authError
  )
    return (
      <Suspense fallback={null}>
        <Landing />
      </Suspense>
    );
  if (!session)
    return (
      <Login
        key={door}
        signup={door === "signup"}
        configured={configured}
        invite={(space && spaceInfo) || null}
        error={
          authError ||
          (space && spaceInfo === null
            ? "Este link não vale mais. Peça um novo a quem convidou você."
            : "")
        }
        themeButton={themeButton}
      />
    );
  if (invite)
    return (
      <AcceptInvite
        token={invite}
        onDone={(id) => {
          sessionStorage.removeItem("drawly-invite");
          setInvite("");
          if (id) setActive(id);
        }}
      />
    );
  if (space)
    return (
      <JoinSpace
        code={space}
        invite={spaceInfo}
        failure={authError}
        onDone={(id) => {
          forgetInvite();
          setSpace("");
          if (!id) return;
          setActive(null);
          setFolder(id);
        }}
      />
    );
  return (
    <Home
      key={session.user.id}
      session={session}
      active={active}
      setActive={setActive}
      target={target}
      folder={folder}
      setFolder={setFolder}
      theme={theme}
      setTheme={setTheme}
      themeButton={themeButton}
    />
  );
}

function Home({
  session,
  active,
  target,
  setActive,
  folder,
  setFolder,
  theme,
  setTheme,
  themeButton,
}: {
  session: Session;
  active: string | null;
  target: Target | null;
  setActive: (id: string | null, target?: Target) => void;
  folder: string;
  setFolder: (folder: string) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  themeButton: React.ReactNode;
}) {
  const workspace = useWorkspace(session.user.id, active);
  useStudyRecorder();
  if (!active)
    return (
      <Suspense
        fallback={
          <main className="center-state">
            <LoaderCircle className="spin" />
          </main>
        }
      >
        <Workspace
          session={session}
          workspace={workspace}
          selected={folder}
          onSelect={setFolder}
          onOpen={setActive}
          themeButton={themeButton}
        />
      </Suspense>
    );
  return (
    <Suspense
      fallback={
        <main className="center-state">
          <LoaderCircle className="spin" />
          <p>Abrindo editor…</p>
        </main>
      }
    >
      <Editor
        key={active}
        id={active}
        userId={session.user.id}
        theme={theme}
        target={target}
        becameShared={workspace.boards.some(
          (board) => board.id === active && board.colaborativo === true,
        )}
        onBack={() => setActive(null)}
        onOpen={setActive}
        onThemeChange={setTheme}
      />
    </Suspense>
  );
}

function Login({
  signup,
  configured: ready,
  invite,
  error,
  themeButton,
}: {
  signup: boolean;
  configured: boolean;
  invite: Invite | null;
  error: string;
  themeButton: React.ReactNode;
}) {
  return (
    <div className="login-page">
      <header className="public-header">
        <a href="#" aria-label="Página inicial do Drawly">
          <Brand />
        </a>
        {themeButton}
      </header>
      <main>
        <AuthPanel ready={ready} invite={invite} startSignup={signup} />
        {!ready && (
          <div className="notice" role="status">
            A conexão com a nuvem ainda não foi configurada. Consulte as
            instruções de instalação do projeto.
          </div>
        )}
        {error && (
          <div className="notice error" role="alert">
            {error}
          </div>
        )}
      </main>
    </div>
  );
}
