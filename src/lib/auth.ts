export const googleEnabled =
  import.meta.env.VITE_GOOGLE_AUTH_ENABLED === "true";
export const signupEnabled =
  import.meta.env.VITE_PUBLIC_SIGNUP_ENABLED === "true";

export function validatePassword(password: string, confirmation: string) {
  if (password.length < 10 || password.length > 128)
    return "Use uma senha de 10 a 128 caracteres.";
  return password === confirmation ? "" : "As senhas não são iguais.";
}
export function validateCredentials(
  email: string,
  password: string,
  signup?: { name: string; confirmation: string },
) {
  if (signup && (!signup.name.trim() || signup.name.trim().length > 100))
    return "Informe seu nome, com até 100 caracteres.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 254)
    return "Informe um e-mail válido.";
  if (signup) return validatePassword(password, signup.confirmation);
  return password ? "" : "Informe sua senha.";
}

export function authError(error: unknown): string {
  const code = (error as { code?: string })?.code;
  if (code === "invalid_credentials") return "E-mail ou senha incorretos.";
  if (code === "email_not_confirmed")
    return "Confirme seu e-mail antes de entrar.";
  if (code === "user_already_exists")
    return "Já existe uma conta com este e-mail. Entre com ela.";
  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit"
  )
    return "Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.";
  if (code === "email_address_not_authorized" || code === "unexpected_failure")
    return "O envio de confirmação está indisponível. Entre com outro provedor enquanto isso.";
  if (code === "weak_password")
    return "Escolha uma senha mais forte, com pelo menos 10 caracteres.";
  if (code === "same_password") return "Escolha uma senha diferente da atual.";
  if (code === "reauthentication_needed")
    return "Saia, entre de novo e tente alterar a senha em seguida.";
  return "Não foi possível autenticar. Verifique sua conexão e tente novamente.";
}
