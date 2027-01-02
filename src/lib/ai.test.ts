import { expect, it } from "vitest";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { describe, kanbanChange, whoAnswers, type Proposal } from "./ai";

const piece = (id: string, extra = {}) =>
  ({
    id,
    type: "rectangle",
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    groupIds: [],
    ...extra,
  }) as unknown as ExcalidrawElement;
const empty: Proposal = {
  adicionar: [],
  mudar: [],
  apagar: [],
  kanban: [],
  kanbans: [],
  documento: "",
};

it("conta a proposta como a pessoa vê", () => {
  const text = piece("t", { type: "text", containerId: "a", text: "Oi" });
  expect(describe(empty)).toBe("");
  expect(
    describe(
      {
        ...empty,
        // Caixa, rótulo e ícone do mesmo grupo são uma peça só.
        adicionar: [
          piece("a", { groupIds: ["g"] }),
          text,
          piece("i", { type: "image", groupIds: ["g"] }),
          piece("s", { type: "arrow" }),
        ],
        mudar: [
          { antes: piece("b"), elemento: piece("b", { boundElements: [] }) },
          { antes: piece("c"), elemento: piece("c", { x: 40 }) },
        ],
        documento: "oi",
      },
      new Map([
        ["b", piece("b")],
        ["c", piece("c")],
      ]),
    ),
  ).toBe("colocou 1 peça e 1 seta, mudou 1 peça e escreveu no documento");
  expect(
    describe(
      { ...empty, apagar: ["a", "t"] },
      new Map([
        ["a", piece("a")],
        ["t", text],
      ]),
    ),
  ).toBe("tirou 1 peça");
});

it("aplica as mudanças da IA no Kanban", () => {
  const state = {
    titulo: "K",
    colunas: [
      { id: "x", nome: "A fazer", cartoes: [{ id: "1", titulo: "um" }] },
      { id: "y", nome: "Pronto", cartoes: [] },
    ],
  };
  const next = kanbanChange([
    { acao: "criar", coluna: "x", id: "2", titulo: "dois" },
    { acao: "editar", cartao: "1", titulo: "UM" },
    { acao: "mover", cartao: "1", coluna: "y" },
    { acao: "criar_coluna", id: "z", nome: "Depois" },
    { acao: "apagar", cartao: "2" },
  ])(state);
  expect(next.colunas).toEqual([
    { id: "x", nome: "A fazer", cartoes: [] },
    { id: "y", nome: "Pronto", cartoes: [{ id: "1", titulo: "UM" }] },
    { id: "z", nome: "Depois", cartoes: [] },
  ]);
});

it("escolhe quem pensa pelo Otto", () => {
  const pc = [{ computador: "pc", agentes: ["codex" as const], web: true }];
  expect(whoAnswers({}, [], pc)).toMatchObject({
    agent: "codex",
    online: true,
  });
  expect(whoAnswers({}, ["anthropic"], [])).toMatchObject({
    agent: "chave",
    model: "claude-haiku-5-5",
  });
  expect(whoAnswers({ agent: "codex" }, [], [])).toMatchObject({
    agent: "codex",
    online: false,
  });
  // The key was taken away: the plan that is on answers.
  expect(
    whoAnswers({ agent: "chave", service: "gemini" }, [], pc),
  ).toMatchObject({ agent: "codex" });
  const both = [{ computador: "pc", agentes: ["claude" as const] }];
  expect(
    whoAnswers(
      { models: { claude: "claude-haiku-4-5" }, effort: "high" },
      [],
      both,
    ),
  ).toMatchObject({
    model: "claude-haiku-4-5",
    effort: undefined,
    outdated: true,
  });
});

it("começa no modelo rápido de cada casa", () => {
  const pc = [
    {
      computador: "pc",
      agentes: ["codex" as const],
      web: true,
      modelos: {
        codex: ["gpt-6.2-sol", "gpt-6-luna", "gpt-5.6-luna"].map((id) => ({
          id,
          nome: id,
          esforcos: ["low" as const, "high" as const],
        })),
      },
    },
  ];
  expect(whoAnswers({}, [], pc).model).toBe("gpt-6-luna");
  // What the person picked stays; Fast thinks as little as it can.
  expect(
    whoAnswers(
      { models: { codex: "gpt-6.2-sol" }, effort: "high", fast: true },
      [],
      pc,
    ),
  ).toMatchObject({ model: "gpt-6.2-sol", effort: "low" });
});

it("pensa com o opencode e os provedores dele", () => {
  const pc = [
    {
      computador: "pc",
      agentes: ["opencode" as const],
      web: true,
      modelos: {
        opencode: [
          { id: "", nome: "Padrão do opencode" },
          { id: "openai/gpt-5", nome: "GPT 5" },
        ],
      },
    },
  ];
  expect(whoAnswers({}, [], pc)).toMatchObject({
    agent: "opencode",
    name: "opencode",
    online: true,
    model: "",
    efforts: [],
  });
  expect(
    whoAnswers({ models: { opencode: "openai/gpt-5" } }, [], pc).model,
  ).toBe("openai/gpt-5");
  // A model that was taken out of there does not stay picked.
  expect(whoAnswers({ models: { opencode: "x/y" } }, [], pc).model).toBe("");
});
