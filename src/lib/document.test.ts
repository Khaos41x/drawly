import { describe, expect, it } from "vitest";
import { matchItems } from "./document";

const items = [
  { title: "Kanban", aliases: ["tarefas", "cartões"] },
  { title: "Título grande", aliases: ["h1", "cabeçalho"] },
  { title: "Citação", aliases: ["aspas"] },
  { title: "Tarefas", aliases: ["lista de tarefas"] },
  { title: "Linha divisória", aliases: ["separador"] },
];
const found = (query: string) =>
  matchItems(items, query).map((item) => item.title);

describe("busca do menu /", () => {
  it("sem nada escrito, mostra tudo na ordem", () => {
    expect(found(" ")).toEqual(items.map((item) => item.title));
  });
  it("ignora acento e maiúscula", () => {
    expect(found("CITACAO")).toEqual(["Citação"]);
    expect(found("divisoria")).toEqual(["Linha divisória"]);
  });
  it("o nome vem antes do apelido", () => {
    expect(found("tarefas")).toEqual(["Tarefas", "Kanban"]);
  });
  it("perdoa letra a menos, trocada ou fora do lugar", () => {
    expect(found("tarfa")[0]).toBe("Tarefas");
    expect(found("ctiacao")).toEqual(["Citação"]);
    expect(found("kabnan")).toEqual(["Kanban"]);
  });
  it("não chuta com palavra curta ou sem relação", () => {
    expect(found("xyz")).toEqual([]);
    expect(found("bicicleta")).toEqual([]);
  });
});
