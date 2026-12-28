import { describe, expect, it } from "vitest";
import { diagramFromText, parseDiagram, placeDiagram } from "./diagram";
import { readFileSync } from "node:fs";
import {
  addIcons,
  askedIcon,
  findIcons,
  iconFor,
  iconRequest,
  icons,
  type Icon,
} from "./icons";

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
describe("ícone pedido por texto", () => {
  const nodes = (text: string) =>
    parseDiagram(text).nodes.map((n) => [n.text, n.icon]);
  it("entende o lado, de qualquer jeito que a pessoa escreva", () => {
    for (const [words, place] of [
      ["e do lado esquerdo seu icone", "left"],
      ["e do lado direito seu icone", "right"],
      ["encima seu icone", "top"],
      ["e em cima seu ícone", "top"],
      ["embaixo seu icone", "bottom"],
      ["com o ícone à direita", "right"],
      [", ícone embaixo", "bottom"],
      ["(logo em cima)", "top"],
      ["sem ícone", "none"],
    ])
      expect(nodes(`Pedido > Site > API da Loja > Postgres ${words}`)).toEqual([
        ["Pedido", undefined],
        ["Site", undefined],
        ["API da Loja", undefined],
        ["Postgres", place],
      ]);
  });
  it("vale para cada peça, para todas no plural e com nome na seta", () => {
    expect(
      nodes("Site com ícone em cima > Postgres ícone embaixo: grava"),
    ).toEqual([
      ["Site", "top"],
      ["Postgres", "bottom"],
    ]);
    expect(nodes("Site > Redis\ncom os ícones em cima")).toEqual([
      ["Site", "top"],
      ["Redis", "top"],
    ]);
    expect(
      parseDiagram("Site > Redis: guarda com ícone à esquerda").links[0].text,
    ).toBe("guarda");
  });
  it("não mexe em nomes parecidos", () => {
    expect(nodes("Biblioteca de ícones > Menu à esquerda")).toEqual([
      ["Biblioteca de ícones", undefined],
      ["Menu à esquerda", undefined],
    ]);
  });
});
describe("ícones", () => {
  addIcons(
    JSON.parse(readFileSync("src/lib/icons-mais.json", "utf8")) as Icon[],
  );
  it("acha com erro de digitação", () => {
    expect(findIcons("supabse")[0].id).toBe("supabase");
    expect(findIcons("postgers")[0].id).toBe("postgresql");
    expect(askedIcon("Supabsae")?.id).toBe("supabase");
    expect(askedIcon("API da Loja")?.grupo).toBe("geral");
    expect(askedIcon("Pedido")?.id).toBe("l-shoppingcart");
    expect(askedIcon("Site")?.id).toBe("l-globe");
    expect(askedIcon("Uber Eats")?.id).toBe("ubereats");
  });
  it("nenhum nome comum ganha logo sozinho", () => {
    for (const name of ["Ana", "Meta", "Caixa", "Nota", "Fila de pedidos"])
      expect(iconFor(name)?.nome).toBeUndefined();
  });
  it("traz a biblioteca inteira sem repetir", () => {
    const count = (group: string) =>
      icons.filter((icon) => icon.grupo === group).length;
    expect(count("tecnologia")).toBeGreaterThanOrEqual(500);
    expect(count("servicos")).toBeGreaterThanOrEqual(500);
    expect(new Set(icons.map((icon) => icon.id)).size).toBe(icons.length);
  });
  it("reconhece o pedido escrito no quadro", () => {
    expect(iconRequest("/icone Supabase")).toBe("Supabase");
    expect(iconRequest("/supabase icone")).toBe("supabase");
    expect(iconRequest("/ícone do Uber Eats")).toBe("Uber Eats");
    expect(iconRequest("/icoen redis")).toBe("redis");
    expect(iconRequest("/icone")).toBe("");
    expect(iconRequest("/api/pedidos")).toBeNull();
    expect(iconRequest("icone Supabase")).toBeNull();
  });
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
