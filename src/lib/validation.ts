import type { Snapshot } from "./model";

export const MAX_SCENE_BYTES = 5 * 1024 * 1024;
export function validateSnapshot(snapshot: Snapshot) {
  if (new Blob([JSON.stringify(snapshot.scene)]).size > MAX_SCENE_BYTES)
    throw new Error(
      "O desenho ultrapassa o limite de 5 MiB de conteúdo. Exporte uma cópia para preservá-lo.",
    );
  for (const element of snapshot.scene.elements) {
    if (
      !element.isDeleted &&
      element.type === "image" &&
      element.fileId &&
      !snapshot.files[element.fileId]
    )
      throw new Error(
        "Uma imagem do desenho não está disponível. A gravação foi interrompida para preservar a versão salva.",
      );
  }
}
