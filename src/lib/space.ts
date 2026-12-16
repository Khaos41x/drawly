import { client } from "./supabase";

export type Invite = {
  /** The Space, or null when the invite is to be friends. */
  nome: string | null;
  dono: string;
};
const STORAGE_KEY = "drawly-space";

// The code survives sign-up and the OAuth redirect in this tab.
/** "s/<code>" for a Space, "a/<code>" for a friend. */
export function pendingInvite() {
  try {
    const code = /^\/([sa]\/[0-9a-f]{24})\/?$/.exec(location.pathname)?.[1];
    if (code) sessionStorage.setItem(STORAGE_KEY, code);
    if (/^\/[sa]\//.test(location.pathname)) {
      history.replaceState(null, "", import.meta.env.BASE_URL);
      document.title = "Drawly";
    }
    return sessionStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}
export const forgetInvite = () => sessionStorage.removeItem(STORAGE_KEY);

async function call<T>(name: string, args: Record<string, unknown>) {
  const { data, error } = await client().rpc(name, args);
  if (error) throw error;
  return data as T;
}
export async function readInvite(invite: string): Promise<Invite | null> {
  const [kind, code] = invite.split("/");
  if (kind === "s")
    return call<Invite | null>("drawly_space_convite", { p_codigo: code });
  const dono = await call<string | null>("drawly_amizade_convite", {
    p_codigo: code,
  });
  return dono ? { nome: null, dono } : null;
}
/** Returns where to go next: the Space, or the list of friends. */
export async function acceptInvite(invite: string) {
  const [kind, code] = invite.split("/");
  if (kind === "s")
    return call<string>("drawly_space_entrar", { p_codigo: code });
  await call<void>("drawly_amizade_entrar", { p_codigo: code });
  return "friends";
}
export const spaceLink = async (folderId: string, renew = false) =>
  `${location.origin}/s/${await call<string>("drawly_space_link", { p_id: folderId, p_novo: renew })}`;
