import {
  convertToExcalidrawElements,
  FONT_FAMILY,
} from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  desenharCircuito,
  desenharTabela,
  desenharTecnico,
  desenharVitrine,
  itensDaPintura,
  lugarLivre,
  PINOS,
  TIPOS_DE_PECA,
  TRACOS_TECNICOS,
  type Desenhar,
  type Item,
  type Medir,
} from "../../mcp/desenhos.mjs";
import type { Foco, Pintura } from "../../mcp/pintura.mjs";
import type { Tool } from "./aiKey";

/** The same drawings the connected computer makes, for who brings a key. */
const measureAll: Medir = async (texts) => {
  await document.fonts.load("24px Excalifont", "Aa").catch(() => undefined);
  const pen = new OffscreenCanvas(1, 1).getContext("2d")!;
  return texts.map(({ texto, tamanho_fonte }) => {
    pen.font = `${tamanho_fonte}px Excalifont, Xiaolai, sans-serif`;
    const lines = texto.split("\n");
    return {
      largura: Math.max(...lines.map((line) => pen.measureText(line).width)),
      altura: lines.length * tamanho_fonte * 1.25,
    };
  });
};

export function piecesOf(items: Item[]): ExcalidrawElement[] {
  const groups = new Map<string, string>();
  const skeletons = items.map((item) => {
    if (item.grupo && !groups.has(item.grupo))
      groups.set(item.grupo, crypto.randomUUID());
    const look = {
      groupIds: item.grupo ? [groups.get(item.grupo)!] : [],
      strokeColor: item.cor ?? "#1e1e1e",
      backgroundColor: item.fundo ?? "transparent",
      fillStyle: "solid" as const,
      strokeWidth: item.espessura ?? 2,
      roughness: item.rugosidade ?? 1,
      angle: ((item.angulo ?? 0) * Math.PI) / 180,
    };
    if (item.tipo === "texto")
      return {
        ...look,
        type: "text",
        x: item.x,
        y: item.y,
        text: item.texto,
        fontSize: item.tamanho_fonte,
        fontFamily:
          FONT_FAMILY[item.fonte === "titulo" ? "Lilita One" : "Excalifont"],
      };
    if (item.tipo === "linha") {
      const [x, y] = item.pontos![0];
      return {
        ...look,
        type: "line",
        x,
        y,
        points: item.pontos!.map(([px, py]) => [px - x, py - y]),
        roundness: item.arredondado ? { type: 2 } : null,
      };
    }
    return {
      ...look,
      type: item.tipo === "elipse" ? "ellipse" : "rectangle",
      x: item.x,
      y: item.y,
      width: item.largura,
      height: item.altura,
      roundness: item.arredondado ? { type: 3 } : null,
    };
  });
  return convertToExcalidrawElements(
    skeletons as unknown as Parameters<typeof convertToExcalidrawElements>[0],
  ) as ExcalidrawElement[];
}

function paint(request: {
  base64: string;
  pecas: number;
  foco?: Foco[];
}): Promise<Pintura> {
  return new Promise((done, fail) => {
    const worker = new Worker(new URL("./paint.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.pintura) done(data.pintura);
      else fail(new Error(data.erro));
    };
    worker.onerror = () => {
      worker.terminate();
      fail(new Error("Não consegui copiar esta imagem."));
    };
    worker.postMessage({ claridade: 1, ...request });
  });
}

// ---------- What the model reads
const text = { type: "string" };
const number = { type: "number" };
const flag = { type: "boolean" };
const point = { type: "array", items: number, minItems: 2, maxItems: 2 };
const list = (items: object) => ({ type: "array", items });
const shape = (properties: object, required: string[]) => ({
  type: "object",
  properties,
  required,
});
const head = {
  titulo: { ...text, description: "De 2 a 5 palavras" },
  subtitulo: { ...text, description: "Meia frase com o que importa" },
};
const side = list(text);

const drawings: {
  name: string;
  step: string;
  description: string;
  schema: ReturnType<typeof shape>;
  draw: Desenhar;
}[] = [
  {
    name: "tabela",
    step: "Montou a tabela",
    description:
      "Tabela no quadro: comparação, preços, especificação, horários. De 3 a 6 colunas, células de 1 a 5 palavras com a unidade. 'sim' e 'não' viram sinais. destaque é o nome da coluna recomendada.",
    schema: shape(
      {
        ...head,
        colunas: list(text),
        linhas: list(list(text)),
        destaque: text,
        nota: text,
      },
      ["titulo", "colunas", "linhas"],
    ),
    draw: desenharTabela,
  },
  {
    name: "design_system",
    step: "Montou o design system",
    description:
      'Design system inteiro numa chamada: cores, tipografia, botões, campos, espaços, cantos, cartões e de 2 a 4 regras de uso. Lugar e contraste são calculados. Para refazer um que já está no quadro, passe em apagar os ids dele, ou ["tudo"] se o quadro é só ele, e traga tudo que o antigo tinha. hex com seis dígitos; principal em uma cor só, a da marca.',
    schema: shape(
      {
        ...head,
        apagar: list(text),
        cores: list(
          shape({ nome: text, hex: text, principal: flag }, ["nome", "hex"]),
        ),
        tipografia: list(
          shape({ nome: text, tamanho: number, negrito: flag }, [
            "nome",
            "tamanho",
          ]),
        ),
        botoes: list(
          shape(
            {
              texto: text,
              tipo: {
                type: "string",
                enum: [
                  "primario",
                  "secundario",
                  "perigo",
                  "texto",
                  "desativado",
                ],
              },
              nome: text,
            },
            ["texto", "tipo"],
          ),
        ),
        campos: list(
          shape(
            {
              texto: text,
              estado: {
                type: "string",
                enum: ["normal", "foco", "erro", "desativado"],
              },
              ajuda: text,
            },
            ["texto"],
          ),
        ),
        espacos: list(number),
        cantos: list(number),
        cartoes: list(
          shape({ titulo: text, texto: text, botao: text }, ["titulo"]),
        ),
        regras: list(text),
      },
      ["titulo"],
    ),
    draw: desenharVitrine,
  },
  {
    name: "circuito",
    step: "Desenhou o esquema",
    description: `Esquema elétrico ou eletrônico com símbolos de verdade. Peças numa grade; os fios se desenham sozinhos. Energia à esquerda ou em cima, terra embaixo. giro 0: pino a à esquerda e b à direita; giro 90: a em cima e b embaixo. a é o positivo ou o anodo. Uma coluna entre peças deitadas, uma linha entre as de pé. valor sempre com unidade. Todo caminho fecha. Pinos de cada tipo: ${PINOS}; ci: os que você criar em pinos.`,
    schema: shape(
      {
        ...head,
        pecas: list(
          shape(
            {
              id: text,
              tipo: { type: "string", enum: TIPOS_DE_PECA },
              coluna: number,
              linha: number,
              giro: { type: "integer", enum: [0, 90, 180, 270] },
              valor: text,
              nome: text,
              pinos: shape(
                { esquerda: side, direita: side, cima: side, baixo: side },
                [],
              ),
              destaque: flag,
            },
            ["id", "tipo", "coluna", "linha"],
          ),
        ),
        fios: list(
          shape({ de: { ...text, description: "peça.pino" }, para: text }, [
            "de",
            "para",
          ]),
        ),
        notas: list(text),
      },
      ["titulo", "pecas", "fios"],
    ),
    draw: desenharCircuito,
  },
  {
    name: "desenho_tecnico",
    step: "Fez o desenho técnico",
    description:
      "Engenharia e arquitetura em medida real: vistas, cortes, fachadas, peças, com cotas. Cada vista começa em 0,0 e y cresce para baixo. Vistas na mesma coluna ou linha ficam alinhadas. Forma com hachura é material cortado; vazio é furo. Cada medida é cotada uma vez; círculo e canto com em e raio.",
    schema: shape(
      {
        ...head,
        unidade: { type: "string", enum: ["mm", "cm", "m"] },
        vistas: list(
          shape(
            {
              nome: text,
              coluna: { type: "integer" },
              linha: { type: "integer" },
              formas: list(
                shape(
                  {
                    tipo: {
                      type: "string",
                      enum: [
                        "retangulo",
                        "circulo",
                        "arco",
                        "linha",
                        "poligono",
                      ],
                    },
                    x: number,
                    y: number,
                    largura: number,
                    altura: number,
                    raio: number,
                    inicio: number,
                    fim: number,
                    pontos: list(point),
                    traco: { type: "string", enum: TRACOS_TECNICOS },
                    hachura: flag,
                    vazio: flag,
                    destaque: flag,
                  },
                  ["tipo"],
                ),
              ),
              cotas: list(
                shape(
                  {
                    de: point,
                    para: point,
                    lado: {
                      type: "string",
                      enum: ["cima", "baixo", "esquerda", "direita"],
                    },
                    em: point,
                    raio: number,
                    texto: text,
                  },
                  [],
                ),
              ),
              chamadas: list(
                shape({ texto: text, em: point }, ["texto", "em"]),
              ),
            },
            ["nome", "formas"],
          ),
        ),
        notas: list(text),
      },
      ["titulo", "vistas"],
    ),
    draw: desenharTecnico,
  },
];

/** Models leave empty what they do not use; here empty means absent. */
const clean = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(clean)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.entries(value)
            .filter(([, item]) => item !== null && item !== "")
            .map(([key, item]) => [key, clean(item)]),
        )
      : value;

/**
 * Each tool draws at once and says what is wrong, so the AI can fix it: the
 * same title again replaces the first try.
 */
export function drawingTools(
  current: readonly ExcalidrawElement[],
  ready: Map<string, ExcalidrawElement[]>,
  onStep: (step: string) => void,
  photo?: string,
  /** What the new drawings take the place of. */
  gone = new Map<string, string[]>(),
): Tool[] {
  const around = (name: string) => [
    ...current,
    ...[...ready].flatMap(([key, pieces]) => (key === name ? [] : pieces)),
  ];
  const tools: Tool[] = drawings.map(
    ({ name, step, description, schema, draw }) => ({
      name,
      description,
      schema,
      run: async (input) => {
        const request = clean(input) as Record<string, unknown>;
        if (name === "tabela") request.linhas = input.linhas;
        const key = `${name} ${request.titulo}`;
        const made = await draw(around(key), request, measureAll);
        ready.set(key, piecesOf(made.adicionar));
        gone.set(key, made.apagar ?? []);
        onStep(step);
        return {
          feito: true,
          problemas: made.problemas,
          avisos: made.relatorio.avisos,
        };
      },
    }),
  );
  if (photo)
    tools.push({
      name: "pintar",
      description:
        "Copia a foto ou ilustração que a pessoa mandou, com peças de cor editáveis e as cores dela. Não use para papel escrito, diagrama, tabela ou esquema: esses se refazem com as outras ferramentas. foco são as áreas que pedem detalhe, em frações da foto.",
      schema: shape(
        {
          foco: list(
            shape({ x: number, y: number, largura: number, altura: number }, [
              "x",
              "y",
              "largura",
              "altura",
            ]),
          ),
        },
        [],
      ),
      run: async (input) => {
        const foco = (Array.isArray(input.foco) ? input.foco : []) as Foco[];
        const pintura = await paint({
          base64: photo.replace(/^data:[^,]*,/, ""),
          pecas: 2000,
          foco,
        });
        const place = { ...lugarLivre(around("pintura")), largura: 1200 };
        const { itens, altura } = itensDaPintura(pintura, place);
        ready.set("pintura", piecesOf(itens));
        onStep("Pintou a imagem");
        return { feito: true, area: { ...place, altura } };
      },
    });
  return tools;
}
