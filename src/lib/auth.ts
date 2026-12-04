export const googleEnabled =
  import.meta.env.VITE_GOOGLE_AUTH_ENABLED === "true";
export const signupEnabled =
  import.meta.env.VITE_PUBLIC_SIGNUP_ENABLED === "true";

export function validateCredentials(
  email: string,
  password: string,
  username?: string,
) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 254)
    return "Informe um e-mail válido.";
  if (username !== undefined && !/^[a-zA-Z0-9_]{3,30}$/.test(username.trim()))
    return "Use de 3 a 30 letras, números ou sublinhados no nome de usuário.";
  if (
    password.length < (username === undefined ? 1 : 10) ||
    password.length > 128
  )
    return username === undefined
      ? "Informe sua senha."
      : "Use uma senha de 10 a 128 caracteres.";
  return "";
}

export function authError(error: unknown): string {
  const code = (error as { code?: string })?.code;
  if (code === "invalid_credentials") return "E-mail ou senha incorretos.";
  if (code === "email_not_confirmed")
    return "Confirme seu e-mail antes de entrar.";
  if (code === "user_already_exists")
    return "Não foi possível concluir o cadastro. Tente entrar com sua conta.";
  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit"
  )
    return "Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.";
  if (code === "email_address_not_authorized" || code === "unexpected_failure")
    return "O envio de confirmação está indisponível. Use GitHub ou Google enquanto isso.";
  if (code === "weak_password")
    return "Escolha uma senha mais forte, com pelo menos 10 caracteres.";
  return "Não foi possível autenticar. Verifique sua conexão e tente novamente.";
}
