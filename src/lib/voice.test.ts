import { expect, it } from "vitest";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { Column } from "./kanban";
import { neighbor, piecesOf } from "./pieces";
import { commandOf, kanbanCommand } from "./voice";

const element = (id: string, x: number, y: number, extra = {}) =>
  ({
    id,
    type: "rectangle",
    x,
    y,
    width: 100,
    height: 60,
    groupIds: [],
    ...extra,
  }) as unknown as ExcalidrawElement;
const label = (id: string, box: string, text: string, x = 0, y = 0) =>
  element(id, x, y, {
    width: 40,
    height: 20,
    type: "text",
    containerId: box,
    originalText: text,
  });
const scene = [
  element("cliente", 0, 0),
  label("t1", "cliente", "Cliente"),
  element("api", 300, 20),
  label("t2", "api", "API da loja", 330, 40),
  element("banco", 300, 300, { type: "ellipse" }),
  label("t3", "banco", "Banco de dados", 330, 320),
  element("s", 100, 30, {
    type: "arrow",
    startBinding: { elementId: "cliente" },
    endBinding: { elementId: "api" },
  }),
  label("t4", "s", "pedido"),
  element("r1", 0, 600, { type: "freedraw" }),
  element("r2", 50, 620, { type: "freedraw" }),
];

it("junta o desenho em peças e conta para onde as setas vão", () => {
  const pieces = piecesOf(scene);
  expect(pieces.map((piece) => piece.name)).toEqual([
    "Cliente",
    "API da loja",
    "Banco de dados",
    "Desenho",
  ]);
  expect(pieces[0].about).toBe("pedido para API da loja");
  expect(pieces[1].about).toBe("pedido de Cliente");
  expect(pieces[3].ids).toEqual(["r1", "r2"]);
});

it("anda para a peça que está na direção do dedo", () => {
  const pieces = piecesOf(scene);
  expect(neighbor(pieces, pieces[0], 1, 0)?.name).toBe("API da loja");
  expect(neighbor(pieces, pieces[1], 0, 1)?.name).toBe("Banco de dados");
  expect(neighbor(pieces, pieces[0], -1, 0)).toBeUndefined();
});

it("uma moldura com peças dentro não é um lugar para pousar", () => {
  const pieces = piecesOf([
    element("grupo", -50, -50, { width: 600, height: 500 }),
    ...scene,
  ]);
  expect(pieces.some((piece) => piece.id === "grupo")).toBe(false);
});

it("entende as ordens simples e deixa o resto para a IA", () => {
  const pieces = piecesOf(scene);
  const say = (text: string) => commandOf(text, pieces[0], pieces);
  expect(say("Apaga isso.")).toEqual({ kind: "apagar" });
  expect(say("tira essa peça")).toEqual({ kind: "apagar" });
  expect(say("tira o banco e põe um cache")).toBeNull();
  expect(say("Move para a direita")).toMatchObject({
    kind: "mover",
    dx: 180,
    dy: 0,
  });
  expect(say("liga com o banco de dados")).toMatchObject({
    kind: "ligar",
    to: { id: "banco" },
  });
  expect(say("liga com a lua")).toBeNull();
  expect(say("muda para comprador")).toEqual({
    kind: "texto",
    text: "Comprador",
  });
  expect(say("põe um cache antes do banco")).toBeNull();
});

it("move cartões pela fala", () => {
  const columns: Column[] = [
    {
      id: "a",
      nome: "A fazer",
      cartoes: [
        { id: "1", titulo: "Revisar textos da loja" },
        { id: "2", titulo: "Escolher fotos" },
      ],
    },
    { id: "b", nome: "Fazendo", cartoes: [] },
    { id: "c", nome: "Pronto", cartoes: [{ id: "3", titulo: "Domínio" }] },
  ];
  const say = (text: string) => kanbanCommand(text, columns);
  expect(say("os textos já ficaram prontos")?.edits).toEqual([
    { acao: "mover", cartao: "1", coluna: "c" },
  ]);
  expect(say("move escolher fotos para fazendo")?.edits).toEqual([
    { acao: "mover", cartao: "2", coluna: "b" },
  ]);
  expect(say("nova tarefa: ligar para a gráfica")?.edits[0]).toMatchObject({
    acao: "criar",
    coluna: "a",
    titulo: "Ligar para a gráfica",
  });
  expect(say("o domínio está pronto")).toBeNull();
  expect(say("bom dia")).toBeNull();
});
