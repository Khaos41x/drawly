import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";

export interface Scene {
  type: "excalidraw";
  version: number;
  source: string;
  elements: readonly ExcalidrawElement[];
  appState: Partial<AppState>;
}
export interface Snapshot {
  scene: Scene;
  files: BinaryFiles;
}
export interface Board {
  id: string;
  proprietario_id: string;
  pasta_id: string | null;
  titulo: string;
  revisao: number;
  ultima_operacao_id: string;
  estado: "ativo" | "excluindo";
  colaborativo?: boolean;
  canal_versao?: string;
  criado_em: string;
  atualizado_em: string;
  documento?: DocumentInfo;
  /** Open conversations. */
  comentarios?: number;
}
export interface DocumentInfo {
  resumo: string;
  /** Created as a document: opens and is listed as one. */
  principal: boolean;
}
export interface Folder {
  id: string;
  nome: string;
  proprietario_id: string;
  canal_versao: string;
  /** Present only when the folder is a Space: it has an invite link or people. */
  membros?: FolderMember[];
}
export interface FolderMember {
  id: string;
  nome: string;
  dono: boolean;
}
export interface StoredFile {
  quadro_id: string;
  file_id: string;
  sha256: string;
  mime_type: string;
  tamanho_bytes: number;
  criado_nativo: number;
}
export interface Draft extends Snapshot {
  boardId: string;
  userId: string;
  baseRevision: number;
  updatedAt: number;
  pending: boolean;
}
export const emptyScene = (): Scene => ({
  type: "excalidraw",
  version: 2,
  source: "Drawly",
  elements: [],
  appState: { viewBackgroundColor: "#ffffff" },
});
