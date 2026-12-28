import { describe, expect, it, vi } from "vitest";
import { boardHref, dateItems, personHref, readHref } from "./mentions";

vi.stubGlobal("location", { origin: "http://127.0.0.1:5173" });
const board = "10000000-0000-4000-8000-00000000000a";
const person = "10000000-0000-4000-8000-000000000001";
const now = new Date(2026, 11, 28, 22);

describe("menções", () => {
  it("reconhece só os endereços do próprio Drawly", () => {
    expect(readHref(boardHref(board))).toEqual({ board, person: undefined });
    expect(readHref(personHref(board, person))).toEqual({ board, person });
    expect(readHref(`https://usedrawly.vercel.app/?quadro=${board}`)).toEqual({
      board,
      person: undefined,
    });
    expect(readHref(`https://outro.com/?quadro=${board}`)).toBeNull();
    expect(
      readHref(`https://usedrawly.vercel.app.outro.com/?quadro=${board}`),
    ).toBeNull();
    expect(readHref(`${boardHref(board)}&convite=x`)).toBeNull();
  });
  it("entende datas escritas do jeito comum", () => {
    expect(dateItems("", now)[0].text).toBe("28 de dezembro");
    expect(dateItems("ama", now)[0].text).toBe("29 de dezembro");
    expect(dateItems("sexta", now)[0].text).toBe("1 de janeiro de 2027");
    expect(dateItems("segunda", now)[0].text).toBe("4 de janeiro de 2027");
    expect(dateItems("24/12", now)[0].text).toBe("24 de dezembro");
    expect(dateItems("10/3", now)[0].text).toBe("10 de março de 2027");
    expect(dateItems("31/02", now)).toEqual([]);
  });
});
