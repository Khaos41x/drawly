import { client } from "./supabase";

export type SpaceInvite = { nome: string; dono: string };
const STORAGE_KEY = "drawly-space";

// The code survives sign-up and the OAuth redirect in this tab.
export function pendingSpace() {
  try {
    const code = /^\/s\/([0-9a-f]{24})\/?$/.exec(location.pathname)?.[1];
    if (code) sessionStorage.setItem(STORAGE_KEY, code);
    if (location.pathname.startsWith("/s/")) {
      history.replaceState(null, "", import.meta.env.BASE_URL);
      document.title = "Drawly";
    }
    return sessionStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}
export const forgetSpace = () => sessionStorage.removeItem(STORAGE_KEY);

async function call<T>(name: string, args: Record<string, unknown>) {
  const { data, error } = await client().rpc(name, args);
  if (error) throw error;
  return data as T;
}
export const spaceInvite = (code: string) =>
  call<SpaceInvite | null>("drawly_space_convite", { p_codigo: code });
export const joinSpace = (code: string) =>
  call<string>("drawly_space_entrar", { p_codigo: code });
export const spaceLink = async (folderId: string, renew = false) =>
  `${location.origin}/s/${await call<string>("drawly_space_link", { p_id: folderId, p_novo: renew })}`;
