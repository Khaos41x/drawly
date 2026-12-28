import { describe, expect, it, vi } from "vitest";
import { cleanBlocks, cleanElements, cleanKanban, safeHref } from "./page";

vi.stubGlobal("location", { origin: "https://usedrawly.vercel.app" });
const board = "11111111-1111-4111-8111-111111111111";
const person = "22222222-2222-4222-8222-222222222222";

describe("o que sai no link público", () => {
  it("não leva o id de pessoas nem de outros quadros", () => {
    const href = `https://usedrawly.vercel.app/?quadro=${board}`;
    const text = JSON.stringify(
      cleanBlocks([
        {
          type: "paragraph",
          content: [
            { type: "link", href: `${href}&pessoa=${person}`, content: [] },
            { type: "link", href, content: [] },
          ],
        },
      ]),
    );
    expect(text).not.toContain(board);
    expect(text).not.toContain(person);
  });
  it("só deixa endereços que abrem uma página", () => {
    expect(safeHref("https://a.com")).toBe("https://a.com");
    expect(safeHref(" JavaScript:alert(1)")).toBeUndefined();
    expect(safeHref("data:text/html,x")).toBeUndefined();
  });
  it("tira o apagado, os dados internos e links privados do quadro", () => {
    const clean = cleanElements([
      { id: "a", isDeleted: true },
      {
        id: "b",
        isDeleted: false,
        customData: { nota: "x" },
        link: `https://usedrawly.vercel.app/?quadro=${board}`,
      },
    ] as never);
    expect(clean).toHaveLength(1);
    expect(clean[0].customData).toBeUndefined();
    expect(clean[0].link).toBeNull();
  });
  it("mostra do Kanban só título, prazo e cor", () => {
    const clean = cleanKanban({
      titulo: "K",
      conteudo: {
        colunas: [
          {
            id: "c",
            nome: "A",
            cartoes: [
              { id: "1", titulo: "T", descricao: "segredo", pessoa: person },
            ],
          },
        ],
      },
    });
    expect(clean.colunas[0].cartoes).toEqual([{ titulo: "T" }]);
  });
});
