import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { addIcons, askedIcon, findIcons, iconFor, type Icon } from "./icons";

const read = (file: string) => JSON.parse(readFileSync(file, "utf8")) as Icon[];

it("acha as marcas brasileiras sem colar logo em palavra comum", () => {
  addIcons(read("src/lib/icons-mais.json"));
  for (const [text, id] of [
    ["Itaú", "itau"],
    ["Pagar no Bradesco", "bradesco"],
    ["Banco do Brasil", "bancodobrasil"],
    ["Mercado Livre", "mercadolivre"],
    ["Magazine Luiza", "magalu"],
    ["Correios", "correios"],
    ["Gov.br", "govbr"],
    ["SendGrid", "sendgrid"],
  ])
    expect(iconFor(text)?.id, text).toBe(id);
  for (const text of [
    "Banco",
    "Caixa",
    "Claro",
    "Email",
    "Inter",
    "Stone",
    "Natura",
    "Governo",
    "Texto claro",
  ])
    expect(iconFor(text)?.nome, text).toBeUndefined();
  for (const [term, id] of [
    ["caixa econ", "caixaeconomica"],
    ["claro", "claro"],
    ["99", "app99"],
    ["disney", "disney"],
  ])
    expect(findIcons(term).map((icon) => icon.id)).toContain(id);
  expect(askedIcon("banco")?.grupo).toBe("geral");
});
it("as marcas extras são só desenho, sem script nem endereço de fora", () => {
  for (const { id, svg } of read("scripts/marcas-extras.json")) {
    expect(svg, id).not.toMatch(
      /<(script|style|image|foreignObject)|\son\w+=|https?:/i,
    );
    expect(svg!.length, id).toBeLessThan(12000);
  }
});
