import { describe, expect, it } from "vitest";
import { diagramFromText, parseDiagram, placeDiagram } from "./diagram";
import { findIcons, iconFor } from "./icons";

describe("diagrama por texto", () => {
  it("lê setas, nomes, formas e grupos", () => {
    const { title, nodes, links } = parseDiagram(
      "# Loja\n(Cliente) > Site\nSite > *API da loja*: pedido\nAPI da loja --> Discord\nPago? <-> API da loja\nDados {\n  Postgres\n}\nAPI da loja > Postgres, Redis",
    );
    expect(title).toBe("Loja");
    expect(nodes.map((n) => [n.text, n.shape])).toEqual([
      ["Cliente", "ellipse"],
      ["Site", "rectangle"],
      ["API da loja", "rectangle"],
      ["Discord", "rectangle"],
      ["Pago?", "diamond"],
      ["Postgres", "rectangle"],
      ["Redis", "rectangle"],
    ]);
    expect(nodes[2].strong).toBe(true);
    expect(nodes[5].group).toBe("Dados");
    expect(links).toHaveLength(6);
    expect(links[1]).toMatchObject({
      from: "site",
      to: "api da loja",
      text: "pedido",
    });
    expect(links[2].dashed).toBe(true);
    expect(links[3].both).toBe(true);
  });
  it("aceita correntes, seta ao contrário e não repete ligação nem laço", () => {
    expect(
      parseDiagram("A > B > C\nA > B\nA > A\nC <- D").links.map(
        (l) => l.from + l.to,
      ),
    ).toEqual(["ab", "bc", "dc"]);
  });
  it("transforma lista em passos e frases em ideias", () => {
    expect(diagramFromText("1. Escolher\n2. Pagar\n3. Receber")).toBe(
      "Escolher > Pagar > Receber",
    );
    expect(diagramFromText("Frete\n- rápido\n- barato")).toBe(
      "Frete > rápido\nFrete > barato",
    );
  });
  it("coloca as peças sem sobrepor", () => {
    const diagram = parseDiagram("A > B\nA > C\nB > D\nC > D");
    const boxes = placeDiagram(
      diagram,
      new Map(diagram.nodes.map((n) => [n.key, { width: 120, height: 60 }])),
      diagram.links.map(() => null),
    );
    const all = [...boxes.values()];
    for (const a of all)
      for (const b of all)
        if (a !== b)
          expect(
            a.x + a.width <= b.x ||
              b.x + b.width <= a.x ||
              a.y + a.height <= b.y ||
              b.y + b.height <= a.y,
          ).toBe(true);
  });
});
describe("ícones", () => {
  it("encontra pelo nome da peça sem confundir palavras comuns", () => {
    expect(iconFor("Postgres")?.id).toBe("postgresql");
    expect(iconFor("Bot do Discord")?.id).toBe("discord");
    expect(iconFor("Mercado Pago")?.id).toBe("mercadopago");
    expect(iconFor("Cliente")).toBeUndefined();
    expect(iconFor("Nota C")).toBeUndefined();
  });
  it("busca sem acento e por apelido", () => {
    expect(findIcons("usuario")[0].grupo).toBe("geral");
    expect(findIcons("k8s")[0].id).toBe("kubernetes");
  });
});
