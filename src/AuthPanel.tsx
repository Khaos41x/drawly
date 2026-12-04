import { useState } from "react";
import { Eye, EyeOff, Github, LoaderCircle } from "lucide-react";
import { supabase } from "./lib/supabase";
import {
  authError,
  googleEnabled,
  signupEnabled,
  validateCredentials,
} from "./lib/auth";

export function AuthPanel({ ready }: { ready: boolean }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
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
    const validation = validateCredentials(
      email,
      password,
      mode === "signup" ? username : undefined,
    );
    setError(validation);
    setNotice("");
    if (validation) return;
    if (mode === "signup" && !signupEnabled) {
      setError(
        "O cadastro aguarda a configuração do e-mail de confirmação. Você já pode usar os provedores disponíveis.",
      );
      return;
    }
    setBusy("email");
    try {
      if (mode === "login") {
        const result = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (result.error) throw result.error;
      } else {
        const result = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: {
              username: username.trim().toLowerCase(),
              user_name: username.trim(),
            },
          },
        });
        if (result.error) throw result.error;
        setPassword("");
        setNotice(
          "Confira seu e-mail para confirmar o cadastro. Depois, volte para entrar.",
        );
      }
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="auth-panel">
      <div className="auth-providers">
        {googleEnabled && (
          <button
            className="secondary"
            disabled={!ready || !!busy}
            onClick={() => void oauth("google")}
          >
            <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36ZM12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.05.97-3.38.97-2.61 0-4.83-1.76-5.62-4.13H3.03v2.59A10 10 0 0 0 12 22ZM6.38 13.92A6 6 0 0 1 6.06 12c0-.67.12-1.32.32-1.92V7.49H3.03A10 10 0 0 0 2 12c0 1.61.38 3.14 1.03 4.51l3.35-2.59ZM12 5.95c1.47 0 2.79.5 3.82 1.49l2.87-2.87A9.64 9.64 0 0 0 12 2a10 10 0 0 0-8.97 5.49l3.35 2.59C7.17 7.71 9.39 5.95 12 5.95Z"
              />
            </svg>
            {busy === "google" ? "Abrindo o Google…" : "Continuar com Google"}
          </button>
        )}
        <button
          className="secondary"
          disabled={!ready || !!busy}
          onClick={() => void oauth("github")}
        >
          <Github size={19} />
          {busy === "github" ? "Abrindo o GitHub…" : "Continuar com GitHub"}
        </button>
      </div>
      <div className="auth-divider">
        <span>ou use seu e-mail</span>
      </div>
      <form onSubmit={(event) => void submit(event)}>
        {mode === "signup" && (
          <label htmlFor="auth-username">
            Nome de usuário
            <input
              id="auth-username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
              maxLength={30}
              pattern="[a-zA-Z0-9_]{3,30}"
              disabled={!!busy}
            />
          </label>
        )}
        <label htmlFor="auth-email">
          E-mail
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            maxLength={254}
            disabled={!!busy}
          />
        </label>
        <label htmlFor="auth-password">
          Senha
          <span className="auth-password">
            <input
              id="auth-password"
              type={visible ? "text" : "password"}
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={mode === "signup" ? 10 : 1}
              maxLength={128}
              disabled={!!busy}
            />
            <button
              type="button"
              className="icon-button"
              aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
        </label>
        {mode === "signup" && (
          <small>
            {signupEnabled
              ? "Confirme seu e-mail para ativar a conta. Use pelo menos 10 caracteres na senha."
              : "Cadastro por e-mail ainda indisponível: o envio de confirmação aguarda configuração. Use um provedor acima."}
          </small>
        )}
        <button
          type="submit"
          className="login-button"
          disabled={!ready || !!busy || (mode === "signup" && !signupEnabled)}
        >
          {busy === "email" && <LoaderCircle className="spin" size={18} />}{" "}
          {mode === "login" ? "Entrar" : "Criar conta"}
        </button>
      </form>
      {signupEnabled && (
        <button
          className="text-button auth-switch"
          disabled={!!busy}
          onClick={() => {
            setMode(mode === "login" ? "signup" : "login");
            setError("");
            setNotice("");
            setPassword("");
          }}
        >
          {mode === "login"
            ? "Não tem conta? Criar conta"
            : "Já tem conta? Entrar"}
        </button>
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
    </div>
  );
}
