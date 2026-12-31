import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { expect, it, vi } from "vitest";
import { kanbanChange, type KanbanEdit } from "./ai";
import { mergeProposal } from "./aiScene";
import {
  drawingBetween,
  groupsOf,
  isUnnamed,
  kanbanBack,
  nameFor,
  neat,
  noDrawing,
  stepDrawing,
  type Drawing,
} from "./live";

vi.mock("@excalidraw/excalidraw", () => ({ FONT_FAMILY: {} }));
vi.mock("./diagramScene", () => ({}));

const piece = (id: string, version = 1, extra = {}) =>
  ({
    id,
    type: "rectangle",
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    angle: 0,
    version,
    versionNonce: version,
    isDeleted: false,
    groupIds: [],
    ...extra,
  }) as unknown as ExcalidrawElement;
const drawing = (patch: Partial<Drawing>): Drawing => ({
  ...noDrawing,
  ...patch,
});
const apply = (scene: ExcalidrawElement[], step: Drawing) => {
  const changed = new Map(mergeProposal(scene, step).map((e) => [e.id, e]));
  return [
    ...scene.map((e) => changed.get(e.id) ?? e),
    ...[...changed.values()].filter((e) => !scene.some((s) => s.id === e.id)),
  ];
};
const seen = (scene: ExcalidrawElement[]) =>
  scene.filter((e) => !e.isDeleted).map((e) => `${e.id}@${e.x}`);

it("aplica só o que falta entre duas partes do trabalho, e volta ao começo", () => {
  const base = [piece("a"), piece("b"), piece("c")];
  const one = drawing({
    adicionar: [piece("n")],
    mudar: [{ antes: base[0], elemento: piece("a", 2, { x: 50 }) }],
  });
  const two = drawing({
    adicionar: [piece("n", 2, { x: 90 }), piece("m")],
    mudar: [{ antes: base[0], elemento: piece("a", 2, { x: 50 }) }],
    apagar: ["b"],
    apagados: [base[1]],
  });
  const step = stepDrawing(one, two);
  expect(step.adicionar.map((e) => e.id)).toEqual(["m"]);
  expect(step.mudar.map((c) => c.elemento.id)).toEqual(["n"]);
  expect(step.apagar).toEqual(["b"]);
  let scene = apply(base, stepDrawing(noDrawing, one));
  expect(seen(scene)).toEqual(["a@50", "b@0", "c@0", "n@0"]);
  scene = apply(scene, step);
  expect(seen(scene)).toEqual(["a@50", "c@0", "n@90", "m@0"]);
  scene = apply(scene, stepDrawing(two, noDrawing));
  expect(seen(scene)).toEqual(["a@0", "b@0", "c@0"]);
});
it("o que a pessoa moveu depois fica onde ela deixou", () => {
  const added = drawing({ adicionar: [piece("n"), piece("m")] });
  const scene = [piece("n"), piece("m", 5, { x: 300 })];
  expect(seen(apply(scene, stepDrawing(added, noDrawing)))).toEqual(["m@300"]);
});
it("percebe o que mudou no quadro", () => {
  const { adicionar, mudar, apagar } = drawingBetween(
    [piece("a"), piece("b"), piece("c")],
    [piece("a"), piece("b", 2), piece("c", 2, { isDeleted: true }), piece("d")],
  );
  expect([adicionar[0].id, mudar[0].elemento.id, apagar]).toEqual([
    "d",
    "b",
    ["c"],
  ]);
});
it("caixa, letra e ícone entram juntos", () => {
  const groups = groupsOf([
    piece("box", 1, { groupIds: ["g"] }),
    piece("free"),
    piece("icon", 1, { groupIds: ["g"] }),
    piece("label", 1, { type: "text", containerId: "box" }),
  ]);
  expect(groups.map((group) => group.map((e) => e.id))).toEqual([
    ["box", "icon", "label"],
    ["free"],
  ]);
});
it("desfaz o que mexeu no Kanban", () => {
  const colunas = [
    { id: "1", nome: "A fazer", cartoes: [{ id: "x", titulo: "X" }] },
    { id: "2", nome: "Pronto", cartoes: [{ id: "y", titulo: "Y" }] },
  ];
  const edits: KanbanEdit[] = [
    { acao: "criar", coluna: "1", id: "n", titulo: "Novo" },
    { acao: "mover", cartao: "n", coluna: "2" },
    { acao: "editar", cartao: "x", titulo: "Outro", prazo: "2026-01-01" },
    { acao: "mover", cartao: "x", coluna: "2" },
    { acao: "apagar", cartao: "y" },
    { acao: "criar_coluna", id: "3", nome: "Fila" },
    { acao: "renomear_coluna", coluna: "1", nome: "Antes" },
  ];
  const before = { titulo: "K", colunas };
  const after = kanbanChange(edits)(before);
  expect(after).not.toEqual(before);
  const back = kanbanChange(kanbanBack(colunas, edits))(after);
  expect(JSON.parse(JSON.stringify(back))).toEqual(before);
});
it("texto cortado no meio não mostra marca aberta", () => {
  expect(neat("Um **forte")).toBe("Um **forte**");
  expect(neat("Um **")).toBe("Um ");
  expect(neat("Veja o [site](https://exa")).toBe("Veja o site");
  expect(neat("Fim\n\n##")).toBe("Fim\n\n");
  expect(neat("Fim\n- ")).toBe("Fim\n");
  expect(neat("```js\nconst a")).toBe("```js\nconst a");
  expect(neat("Oi\n```diagrama\nA > B")).toBe("Oi\n");
  expect(neat("Pronto, com [link](https://a.b) dentro.")).toBe(
    "Pronto, com [link](https://a.b) dentro.",
  );
});

it("dá nome à página pelo título do desenho ou do texto", () => {
  const title = (text: string, fontSize: number) =>
    piece(text, 1, { type: "text", originalText: text, text, fontSize });
  expect(isUnnamed("Sem título") && isUnnamed("")).toBe(true);
  expect(isUnnamed("Loja")).toBe(false);
  expect(
    nameFor({
      adicionar: [title("Usuários", 20), title("X em alto\ntráfego", 48)],
      documento: "# Outro",
    }),
  ).toBe("X em alto tráfego");
  expect(nameFor({ adicionar: [], documento: "oi\n\n## O **mercado**" })).toBe(
    "O mercado",
  );
  expect(nameFor({ adicionar: [], documento: "oi" })).toBe(undefined);
});
