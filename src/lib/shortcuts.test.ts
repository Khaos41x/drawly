import { describe, expect, it } from "vitest";
import { safeHref, separateLines } from "./shortcuts";

describe("escrita", () => {
  it("o link digitado só aceita endereço de página ou e-mail", () => {
    expect(safeHref("https://e.com/a?b=1")).toBe("https://e.com/a?b=1");
    expect(safeHref("drawly.com/x")).toBe("https://drawly.com/x");
    expect(safeHref("mailto:a@e.com")).toBe("mailto:a@e.com");
    expect(safeHref("javascript:alert(1)")).toBeUndefined();
    expect(safeHref("data:text/html,x")).toBeUndefined();
  });
  it("cada linha de texto puro vira um parágrafo", () => {
    expect(separateLines("um\ndois\r\ntrês")).toBe("um\n\ndois\n\ntrês");
  });
  it("não separa o que é Markdown", () => {
    for (const text of [
      "- a\n- b",
      "| a | b |\n|---|---|\n| 1 | 2 |",
      "> a\n> b",
      "```\na\nb\n```",
      "1. a\n   continua",
    ])
      expect(separateLines(text)).toBe(text);
  });
});
