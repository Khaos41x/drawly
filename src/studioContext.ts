import { createContext, useContext } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { Collaboration } from "./lib/collaboration";
import type { Board } from "./lib/model";
import type { Blocks } from "./lib/document";

export type Mode = "documento" | "dividido" | "quadro";
export type PanelName =
  | "historico"
  | "comentarios"
  | "diagrama"
  | "icones"
  | "kanban"
  | "ia"
  | "camadas"
  | "github";
export interface Person {
  id: string;
  nome: string;
}
export interface Studio {
  board: Board;
  userId: string;
  theme: "light" | "dark";
  api: ExcalidrawImperativeAPI | null;
  room: Collaboration | null;
  /** Everyone who can open this board, including the person here. */
  people: Person[];
  readOnly: boolean;
  mode: Mode;
  setMode: (mode: Mode) => void;
  panel: PanelName | null;
  setPanel: (panel: PanelName | null) => void;
  /** The next click on the board starts a conversation there. */
  commenting: boolean;
  /** The laser over the document; the board has its own. */
  laser: boolean;
  setLaser: (on: boolean) => void;
  setCommenting: (on: boolean) => void;
  openThread: string | null;
  setOpenThread: (id: string | null) => void;
  /** The open conversation has no place left on the page: the panel shows it. */
  lostThread: boolean;
  /** Old content waiting for the document to open and receive it. */
  restoreDocument: (blocks: Blocks) => void;
  onOpenBoard: (id: string) => void;
  /** What the linked code has and the drawing lacks; null when not linked. */
  codeNews: number | null;
}
export const StudioContext = createContext<Studio | null>(null);
export function useStudio(): Studio {
  const studio = useContext(StudioContext);
  if (!studio) throw new Error("useStudio fora do editor");
  return studio;
}
