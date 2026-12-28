import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { expect, it, vi } from "vitest";
import { mergeProposal } from "./aiScene";

vi.mock("@excalidraw/excalidraw", () => ({ FONT_FAMILY: {} }));
vi.mock("./diagramScene", () => ({}));
vi.mock("./icons", () => ({}));
vi.mock("../BoardKanban", () => ({}));
vi.mock("./photoLayers", () => ({}));

const piece = (id: string, extra = {}) =>
  ({
    id,
    type: "rectangle",
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    angle: 0,
    version: 1,
    isDeleted: false,
    ...extra,
  }) as unknown as ExcalidrawElement;

it("não apaga a peça que alguém mexeu depois do pedido", () => {
  const asked = [piece("a"), piece("b")];
  const now = [piece("a"), piece("b", { x: 80, version: 2 })];
  const result = mergeProposal(now, {
    adicionar: [],
    mudar: [],
    apagar: ["a", "b"],
    apagados: asked,
  });
  expect(result.map(({ id, isDeleted }) => [id, isDeleted])).toEqual([
    ["a", true],
  ]);
});
