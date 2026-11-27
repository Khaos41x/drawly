import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
export const supabase = configured
  ? createClient(url, key, {
      auth: {
        flowType: "pkce",
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export function client() {
  if (!supabase)
    throw new Error("A conexão com a nuvem ainda não foi configurada.");
  return supabase;
}
export function friendlyError(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : String((error as { message?: string })?.message || error);
  if (/CONFLITO|revision|revis.o desatualizada/i.test(message))
    return "Este quadro mudou em outra aba. Seu rascunho está preservado. Salve uma cópia ou reabra a versão da nuvem.";
  if (/Failed to fetch|NetworkError|network|fetch failed/i.test(message))
    return "Não foi possível conectar à nuvem. Suas alterações continuam neste navegador. Tente novamente.";
  if (/JWT|session|not authenticated|n.o autenticado/i.test(message))
    return "Sua sessão expirou. Exporte suas alterações e entre novamente.";
  if (/quota|exceeded|Payload too large/i.test(message))
    return "O limite de armazenamento ou de tamanho foi atingido. Exporte uma cópia e reduza o tamanho do quadro.";
  return message;
}
