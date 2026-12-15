import type { BinaryFileData, BinaryFiles } from "@excalidraw/excalidraw/types";
import { client } from "./supabase";
import { collaborationEnabled } from "./features";
import { blobToDataURL, fileToBlob, sha256 } from "./binary";
import { validateSnapshot } from "./validation";
import type {
  Board,
  Folder,
  FolderMember,
  Scene,
  Snapshot,
  StoredFile,
} from "./model";

export const BUCKET = "quadros-imagens";
export class CloudError extends Error {
  code?: string;
  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.code = error.code;
  }
}
async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw new CloudError(error);
  return (Array.isArray(data) ? data[0] : data) as T;
}
export async function listWorkspace() {
  const [boards, folders, shared] = await Promise.all([
    client()
      .from("quadros")
      .select(
        (collaborationEnabled
          ? "id,proprietario_id,pasta_id,titulo,revisao,ultima_operacao_id,estado,colaborativo,canal_versao,criado_em,atualizado_em"
          : "id,proprietario_id,pasta_id,titulo,revisao,ultima_operacao_id,estado,criado_em,atualizado_em") as string,
      )
      .order("atualizado_em", { ascending: false })
      .returns<Board[]>(),
    client().from("pastas").select("*").order("nome"),
    collaborationEnabled
      ? client().rpc("drawly_pastas_compartilhadas")
      : { data: [], error: null },
  ]);
  if (boards.error) throw new CloudError(boards.error);
  if (folders.error) throw new CloudError(folders.error);
  if (shared.error) throw new CloudError(shared.error);
  const members = new Map(
    (shared.data as { id: string; membros: FolderMember[] }[]).map((folder) => [
      folder.id,
      folder.membros,
    ]),
  );
  return {
    boards: boards.data as Board[],
    folders: (folders.data as Folder[]).map((folder) => ({
      ...folder,
      membros: members.get(folder.id),
    })),
  };
}
export async function loadBoard(
  id: string,
  cachedFiles: BinaryFiles = {},
): Promise<{ board: Board; snapshot: Snapshot }> {
  const [boardResult, fileResult] = await Promise.all([
    client().from("quadros").select("*").eq("id", id).single(),
    client().from("arquivos_quadro").select("*").eq("quadro_id", id),
  ]);
  if (boardResult.error) throw new CloudError(boardResult.error);
  if (fileResult.error) throw new CloudError(fileResult.error);
  const row = boardResult.data as Board & { conteudo: Scene };
  if (row.estado !== "ativo")
    throw new Error(
      "Este quadro está em processo de exclusão. Volte à lista para concluir a remoção.",
    );
  const wantedIds = new Set(
    row.conteudo.elements.flatMap((element) =>
      element.type === "image" && !element.isDeleted && element.fileId
        ? [element.fileId]
        : [],
    ),
  );
  const files: BinaryFiles = {};
  const downloads = new Map<string, Promise<Blob>>();
  for (const file of fileResult.data as StoredFile[]) {
    if (!wantedIds.has(file.file_id as BinaryFileData["id"])) continue;
    if (cachedFiles[file.file_id]) {
      files[file.file_id] = cachedFiles[file.file_id];
      continue;
    }
    let download = downloads.get(file.sha256);
    if (!download) {
      download = (async () => {
        const result = await client()
          .storage.from(BUCKET)
          .download(`${row.proprietario_id}/${id}/${file.sha256}`);
        if (result.error)
          throw new Error(
            "Não foi possível recuperar uma imagem do quadro. Tente abrir novamente.",
          );
        if ((await sha256(result.data)) !== file.sha256)
          throw new Error(
            "Uma imagem não passou na verificação de integridade. O quadro não será sobrescrito.",
          );
        return result.data;
      })();
      downloads.set(file.sha256, download);
    }
    const blob = await download;
    files[file.file_id] = {
      id: file.file_id as BinaryFileData["id"],
      mimeType: file.mime_type as BinaryFileData["mimeType"],
      dataURL: await blobToDataURL(new Blob([blob], { type: file.mime_type })),
      created: Number(file.criado_nativo),
    };
  }
  const snapshot = { scene: row.conteudo, files };
  validateSnapshot(snapshot);
  return { board: row, snapshot };
}
export async function loadScene(id: string): Promise<Scene> {
  const result = await client()
    .from("quadros")
    .select("conteudo")
    .eq("id", id)
    .single();
  if (result.error) throw new CloudError(result.error);
  return result.data.conteudo as Scene;
}
export async function createBoard(title: string, folderId: string | null) {
  return rpc<Board>("criar_quadro", {
    p_id: crypto.randomUUID(),
    p_titulo: title,
    p_operacao_id: crypto.randomUUID(),
    p_pasta_id: folderId,
  });
}
export async function updateBoard(
  board: Board,
  title: string,
  folderId: string | null,
) {
  return rpc<Board>("atualizar_quadro", {
    p_id: board.id,
    p_revisao: board.revisao,
    p_operacao_id: crypto.randomUUID(),
    p_titulo: title,
    p_pasta_id: folderId,
  });
}
export async function saveBoard(
  board: Board,
  snapshot: Snapshot,
  operationId: string,
): Promise<Board> {
  validateSnapshot(snapshot);
  const known = await client()
    .from("arquivos_quadro")
    .select("*")
    .eq("quadro_id", board.id);
  if (known.error) throw new CloudError(known.error);
  const knownFiles = new Map(
    (known.data as StoredFile[]).map((file) => [file.file_id, file]),
  );
  const uploaded = new Set<string>();
  for (const file of Object.values(snapshot.files)) {
    const blob = await fileToBlob(file);
    const hash = await sha256(blob);
    const existing = knownFiles.get(file.id);
    if (existing && existing.sha256 !== hash)
      throw new Error(
        "O identificador de uma imagem mudou de conteúdo. Exporte este quadro e importe-o como novo para preservar ambos.",
      );
    if (existing) continue;
    const path = `${board.proprietario_id}/${board.id}/${hash}`;
    if (!uploaded.has(hash)) {
      const result = await client()
        .storage.from(BUCKET)
        .upload(path, blob, { contentType: file.mimeType, upsert: false });
      if (
        result.error &&
        !/already exists|duplicate/i.test(result.error.message)
      )
        throw new Error(result.error.message);
      uploaded.add(hash);
    }
    await rpc<StoredFile>("registrar_arquivo", {
      p_quadro_id: board.id,
      p_file_id: file.id,
      p_sha256: hash,
      p_mime_type: file.mimeType,
      p_tamanho_bytes: blob.size,
      p_criado_nativo: file.created,
    });
  }
  return rpc<Board>(
    board.colaborativo ? "salvar_quadro_compartilhado" : "salvar_quadro",
    {
      p_id: board.id,
      p_revisao: board.revisao,
      p_operacao_id: operationId,
      p_conteudo: snapshot.scene,
    },
  );
}
export async function deleteBoard(board: Board) {
  await rpc<Board>("iniciar_exclusao_quadro", {
    p_id: board.id,
    p_revisao: board.revisao,
  });
  const prefix = `${board.proprietario_id}/${board.id}`;
  // Removing the first page repeatedly also handles resumable partial deletion.
  let previousPage = "";
  for (;;) {
    const listed = await client()
      .storage.from(BUCKET)
      .list(prefix, { limit: 100, offset: 0 });
    if (listed.error) throw new Error(listed.error.message);
    if (!listed.data.length) break;
    const currentPage = listed.data.map((file) => file.name).join("|");
    if (currentPage === previousPage)
      throw new Error(
        "A exclusão dos arquivos não avançou. O quadro permanece marcado para exclusão; tente novamente após verificar a conexão e as permissões.",
      );
    previousPage = currentPage;
    const removed = await client()
      .storage.from(BUCKET)
      .remove(listed.data.map((file) => `${prefix}/${file.name}`));
    if (removed.error) throw new Error(removed.error.message);
  }
  await rpc<void>("finalizar_exclusao_quadro", { p_id: board.id });
}
export const createFolder = (name: string) =>
  rpc<Folder>("criar_pasta", { p_nome: name });
export const renameFolder = (id: string, name: string) =>
  rpc<Folder>("renomear_pasta", { p_id: id, p_nome: name });
export const deleteFolder = (id: string) =>
  rpc<void>("excluir_pasta", { p_id: id });
export const addToFolder = (id: string, email: string) =>
  rpc<void>("drawly_pasta_adicionar", { p_id: id, p_email: email });
export const removeFromFolder = (id: string, profileId: string) =>
  rpc<void>("drawly_pasta_remover", { p_id: id, p_perfil: profileId });
