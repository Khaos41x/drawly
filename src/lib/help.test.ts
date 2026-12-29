import { describe, expect, it } from "vitest";
import { excerptOf, guide, plainText, readGuide, searchGuide } from "./guide";
import { findShortcuts, keyNames, shortcutGroups } from "./help";

const labels = (query: string, mac = false) =>
  findShortcuts(query, mac).flatMap((group) =>
    group.items.map((item) => item.label),
  );

describe("atalhos", () => {
  it("mostra tudo sem busca", () => {
    expect(findShortcuts("  ", false)).toBe(shortcutGroups);
  });
  it("acha pelo nome, sem acento e pelo começo da palavra", () => {
    expect(labels("negri")).toEqual(["Negrito"]);
    expect(labels("retangulo")).toContain("Retângulo");
    expect(labels("cadeado")).toContain("Travar ou soltar");
    expect(labels("nada disso existe")).toEqual([]);
  });
  it("uma letra sozinha é uma tecla", () => {
    expect(labels("r")).toEqual(["Retângulo", "Só olhar, sem mexer"]);
    expect(labels("?")).toEqual(["Esta ajuda, no quadro"]);
  });
  it("acha pelas teclas de cada sistema", () => {
    expect(labels("ctrl+d")).toContain("Duplicar");
    expect(labels("command d", true)).toContain("Duplicar");
    expect(labels("ctrl d", true)).toEqual([]);
  });
  it("escreve as teclas como estão no teclado", () => {
    expect(keyNames("Mod+Shift+BracketLeft", false)).toEqual([
      "Ctrl",
      "Shift",
      "[",
    ]);
    expect(
      keyNames("Mod+BracketLeft", false, new Map([["BracketLeft", "´"]])),
    ).toEqual(["Ctrl", "´"]);
    expect(keyNames("Mod+Alt+Enter", true)).toEqual(["⌘", "⌥", "↩"]);
    expect(keyNames("Mod+Plus", false)).toEqual(["Ctrl", "+"]);
  });
  it("não repete um nome dentro do grupo", () => {
    for (const { items } of shortcutGroups)
      expect(new Set(items.map((item) => item.label)).size).toBe(items.length);
  });
});

describe("guia", () => {
  const parts = guide.flatMap(({ topics }) =>
    topics.flatMap((topic) => topic.parts),
  );
  it("separa capítulos, assuntos e partes", () => {
    expect(
      readGuide(
        "# A\n\n## B {#b}\nalso: c d\n\ntexto\n\n```\n# código\n```\n\n### E\nfim\n",
      ),
    ).toEqual([
      {
        title: "A",
        topics: [
          {
            id: "b",
            title: "B",
            also: "c d",
            parts: [
              { id: "b", title: "B", text: "texto\n\n```\n# código\n```" },
              { id: "b-e", title: "E", text: "fim" },
            ],
          },
        ],
      },
    ]);
  });
  it("tem um endereço para cada parte, e os links do texto chegam", () => {
    const ids = parts.map((part) => part.id);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    for (const part of parts)
      for (const [, id] of part.text.matchAll(/\]\(#([\w-]+)\)/g))
        expect(ids).toContain(id);
  });
  it("não deixa marcação no texto da busca", () => {
    for (const part of parts)
      expect(plainText(part.text)).not.toMatch(/\*\*|\[\[|```|\{\{/);
  });
  it("traz primeiro o assunto com aquele nome", () => {
    expect(searchGuide("kanban")[0].id).toBe("kanban");
    expect(searchGuide("como exportar em pdf").map((hit) => hit.id)).toContain(
      "exportar",
    );
    expect(searchGuide("otto")[0].id).toBe("ia");
    expect(searchGuide("espelhar")[0].id).toBe("atalhos");
    expect(searchGuide("xyzw")).toEqual([]);
    expect(searchGuide("")).toEqual([]);
  });
  it("recorta em volta da palavra", () => {
    const text = `${"antes ".repeat(60)}alvo ${"depois ".repeat(60)}`;
    const cut = excerptOf(text, "alvo");
    expect(cut).toContain("alvo");
    expect(cut.length).toBeLessThan(180);
    expect(excerptOf("curto", "nada")).toBe("curto");
  });
});
