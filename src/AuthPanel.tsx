import { useState } from "react";
import { Eye, EyeOff, Github, LoaderCircle } from "lucide-react";
import { supabase } from "./lib/supabase";
import {
  authError,
  googleEnabled,
  signupEnabled,
  validateCredentials,
} from "./lib/auth";
import type { Invite } from "./lib/space";

export function AuthPanel({
  ready,
  invite,
  startSignup,
}: {
  ready: boolean;
  invite: Invite | null;
  startSignup: boolean;
}) {
  // An invited person usually has no account yet.
  const [mode, setMode] = useState<"login" | "signup">(
    (invite || startSignup) && signupEnabled ? "signup" : "login",
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const signup = mode === "signup";
  const redirectTo = new URL(import.meta.env.BASE_URL, window.location.origin)
    .href;
  async function oauth(provider: "github" | "google") {
    if (!supabase || busy) return;
    setBusy(provider);
    setError("");
    setNotice("");
    try {
      const result = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });
      if (result.error) throw result.error;
    } catch (cause) {
      setError(authError(cause));
      setBusy("");
    }
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    const invalid = validateCredentials(
      email,
      password,
      signup ? { name, confirmation } : undefined,
    );
    setError(invalid);
    setNotice("");
    if (invalid) return;
    setBusy("email");
    try {
      const result = signup
        ? await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              emailRedirectTo: redirectTo,
              data: { full_name: name.trim() },
            },
          })
        : await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
      if (result.error) throw result.error;
      // A signup session arrives at once unless the project asks to confirm e-mails.
      if (!result.data.session)
        setNotice("Confira seu e-mail para confirmar o cadastro.");
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="auth-panel">
      <h1>
        {invite
          ? (invite.nome ?? `${invite.dono} quer adicionar você`)
          : signup
            ? "Crie sua conta"
            : "Suas ideias, sempre com você."}
      </h1>
      <p className="auth-lead">
        {invite
          ? `${invite.dono} convidou você para ${invite.nome ? "desenhar neste Space" : "estudar e desenhar junto"}. ${signup ? "Crie sua conta para entrar." : "Entre na sua conta."}`
          : signup
            ? "Leva menos de um minuto."
            : "Desenhe sozinho ou com seus amigos, em qualquer computador."}
      </p>
      <form key={mode} noValidate onSubmit={(event) => void submit(event)}>
        {signup && (
          <label>
            Nome
            <input
              autoFocus
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              disabled={!!busy}
            />
          </label>
        )}
        <label>
          E-mail
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            maxLength={254}
            disabled={!!busy}
          />
        </label>
        <div className="auth-password">
          <label>
            Senha
            <input
              type={visible ? "text" : "password"}
              autoComplete={signup ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              maxLength={128}
              disabled={!!busy}
              aria-describedby={signup ? "password-hint" : undefined}
            />
          </label>
          <button
            type="button"
            className="icon-button"
            aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {signup && (
          <>
            <small id="password-hint">Pelo menos 10 caracteres.</small>
            <label>
              Confirmar senha
              <input
                type={visible ? "text" : "password"}
                autoComplete="new-password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                maxLength={128}
                disabled={!!busy}
              />
            </label>
          </>
        )}
        {error && (
          <div className="notice error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="notice" role="status">
            {notice}
          </div>
        )}
        <button type="submit" disabled={!ready || !!busy}>
          {busy === "email" && <LoaderCircle className="spin" size={18} />}
          {signup ? "Criar conta" : "Entrar"}
        </button>
      </form>
      <div className="auth-links">
        {signupEnabled && (
          <button
            className="text-button"
            disabled={!!busy}
            onClick={() => {
              setMode(signup ? "login" : "signup");
              setError("");
              setNotice("");
              setPassword("");
              setConfirmation("");
            }}
          >
            {signup ? "Já tenho conta" : "Criar conta"}
          </button>
        )}
        {!signup && (
          <button
            className="text-button"
            onClick={() => {
              setError("");
              setNotice(
                "Peça uma senha temporária a quem administra o Drawly. Depois de entrar, troque-a no menu da sua conta.",
              );
            }}
          >
            Esqueci minha senha
          </button>
        )}
      </div>
      <div className="auth-divider">ou</div>
      <div className="auth-providers">
        {googleEnabled && (
          <button
            className="secondary"
            disabled={!ready || !!busy}
            onClick={() => void oauth("google")}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36ZM12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.05.97-3.38.97-2.61 0-4.83-1.76-5.62-4.13H3.03v2.59A10 10 0 0 0 12 22ZM6.38 13.92A6 6 0 0 1 6.06 12c0-.67.12-1.32.32-1.92V7.49H3.03A10 10 0 0 0 2 12c0 1.61.38 3.14 1.03 4.51l3.35-2.59ZM12 5.95c1.47 0 2.79.5 3.82 1.49l2.87-2.87A9.64 9.64 0 0 0 12 2a10 10 0 0 0-8.97 5.49l3.35 2.59C7.17 7.71 9.39 5.95 12 5.95Z"
              />
            </svg>
            Continuar com Google
          </button>
        )}
        <button
          className="secondary"
          disabled={!ready || !!busy}
          onClick={() => void oauth("github")}
        >
          <Github size={18} />
          Continuar com GitHub
        </button>
      </div>
    </div>
  );
}
