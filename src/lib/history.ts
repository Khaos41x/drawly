import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { CloudError, rpc } from "./cloud";
import type { Blocks } from "./document";
import type { Scene } from "./model";
import { client } from "./supabase";

export interface Version {
  id: string;
  nome: string | null;
  criado_em: string;
  autor_id: string | null;
  autor: string | null;
}
export async function listVersions(board: string): Promise<Version[]> {
  const { data, error } = await client().rpc("drawly_versoes", {
    p_quadro: board,
  });
  if (error) throw new CloudError(error);
  return data as Version[];
}
export async function loadVersion(id: string) {
  const { data, error } = await client()
    .from("versoes_quadro")
    .select("conteudo,blocos")
    .eq("id", id)
    .single();
  if (error) throw new CloudError(error);
  return data as { conteudo: Scene; blocos: Blocks | null };
}
/** Without a name it keeps an automatic point, right before restoring. */
export const keepVersion = (board: string, name?: string) =>
  rpc<string>("drawly_versao_nomear", {
    p_quadro: board,
    p_nome: name ?? null,
  });
export const deleteVersion = (id: string) =>
  rpc<void>("drawly_versao_excluir", { p_id: id });

const nonce = () => Math.floor(Math.random() * 2 ** 31);
/**
 * The old drawing as a new edit: every element gets a version above the current
 * one, and what did not exist then is marked as deleted. That is what makes it
 * win for everyone who has the board open, and what makes it undoable.
 */
export function restoredElements(
  current: readonly ExcalidrawElement[],
  old: readonly ExcalidrawElement[],
): ExcalidrawElement[] {
  const now = new Map(current.map((element) => [element.id, element]));
  const kept = new Set(old.map((element) => element.id));
  const bump = (element: ExcalidrawElement, extra: object) => ({
    ...element,
    ...extra,
    version: Math.max(element.version, now.get(element.id)?.version ?? 0) + 1,
    versionNonce: nonce(),
    updated: Date.now(),
  });
  return [
    ...old.map((element) => bump(element, {})),
    ...current
      .filter((element) => !kept.has(element.id))
      .map((element) =>
        element.isDeleted ? element : bump(element, { isDeleted: true }),
      ),
  ] as ExcalidrawElement[];
}
