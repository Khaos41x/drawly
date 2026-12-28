import { Graph, layout } from "@dagrejs/dagre";
import { afastar, caixaDe, encaixarPerto, envolver, lugarLivre, quebrar, rotear } from "./composicao.mjs";
import { AZUL } from "./identidade.mjs";

const DESTAQUE = { cor: AZUL, fundo: "#e6eeff", preenchimento: "solido" };
const FORMAS = {
  sistema: { tipo: "retangulo", arredondado: true, folga: [44, 34] },
  pessoa: { tipo: "elipse", folga: [40, 34], fator: Math.SQRT2 },
  banco: { tipo: "retangulo", folga: [48, 40], fundo: "#dee2e6", preenchimento: "hachura" },
  fila: { tipo: "retangulo", folga: [60, 26], fundo: "#efeff1", preenchimento: "solido", arredondado: true },
  externo: { tipo: "retangulo", folga: [44, 34], tracado: "tracejado" },
  decisao: { tipo: "losango", folga: [30, 24], fator: 2 },
};
const NATIVA = { elipse: "ellipse", losango: "diamond", retangulo: "rectangle" };
export const TIPOS_DE_NO = Object.keys(FORMAS);

function distribuir(nos, ligacoes, rotulos, direcao) {
  const grafo = new Graph({ compound: true, multigraph: true });
  const temGrupo = nos.some((n) => n.grupo);
  grafo.setGraph({ rankdir: direcao === "baixo" ? "TB" : "LR", nodesep: temGrupo ? 90 : 56, ranksep: temGrupo ? 120 : 96 });
  grafo.setDefaultEdgeLabel(() => ({}));
  for (const n of nos) {
    grafo.setNode(n.id, { width: n.largura, height: n.altura });
    if (!n.grupo) continue;
    grafo.setNode(`grupo:${n.grupo}`, {});
    grafo.setParent(n.id, `grupo:${n.grupo}`);
  }
  ligacoes.forEach((l, i) =>
    grafo.setEdge(l.de, l.para, { width: rotulos[i]?.largura ?? 0, height: rotulos[i]?.altura ?? 0, labelpos: "c" }, String(i)),
  );
  layout(grafo);
  return new Map(
    nos.map((n) => {
      const { x, y } = grafo.node(n.id);
      return [n.id, { x: x - n.largura / 2, y: y - n.altura / 2 }];
    }),
  );
}

const areaDe = (membros) => {
  const c = envolver(membros);
  return { x: c.x - 28, y: c.y - 58, largura: c.largura + 56, altura: c.altura + 86 };
};
const bordas = ({ x, y, largura, altura }) => [
  { x, y, largura, altura: 40 },
  { x, y: y + altura - 2, largura, altura: 4 },
  { x: x - 2, y, largura: 4, altura },
  { x: x + largura - 2, y, largura: 4, altura },
];

/**
 * Cria o diagrama ou, se `nome` já existe no quadro, atualiza: quem continua fica onde a pessoa
 * deixou, quem saiu é apagado e quem entrou vai para perto dos vizinhos.
 */
export async function diagramar(elementos, { nome, titulo, nos, ligacoes = [], notas = [], direcao, x, y }, medir) {
  const conhecidos = new Set();
  for (const { id } of nos) {
    if (conhecidos.has(id)) throw new Error(`O nó "${id}" está repetido.`);
    conhecidos.add(id);
  }
  for (const id of [...ligacoes.flatMap((l) => [l.de, l.para]), ...notas.map((n) => n.perto_de)])
    if (!conhecidos.has(id)) throw new Error(`Não existe nó com id "${id}". Os ids são: ${[...conhecidos].join(", ")}.`);
  const laco = ligacoes.find((l) => l.de === l.para);
  if (laco) throw new Error(`"${laco.de}" está ligado a ele mesmo. Escreva isso como nota.`);

  const meus = elementos.filter((e) => !e.isDeleted && e.customData?.drawly?.diagrama === nome);
  const antigos = new Map(meus.filter((e) => e.customData.drawly.no).map((e) => [e.customData.drawly.no, e]));
  const textos = nos.map((n) => ({ texto: quebrar(n.texto, 230, 20), tamanho_fonte: n.destaque ? 28 : 20 }));
  const escritos = ligacoes.map((l) => l.texto && { texto: quebrar(l.texto, 170, 16), tamanho_fonte: 16 });
  const medidas = await medir([
    ...textos,
    ...escritos.filter(Boolean),
    ...notas.map((n) => ({ texto: quebrar(n.texto, 260, 18), tamanho_fonte: 18 })),
    { texto: titulo ?? nome, tamanho_fonte: 48 },
  ]);
  let proxima = nos.length;
  const rotulos = escritos.map((e) => e && medidas[proxima++]);

  const caixas = nos.map((n, i) => {
    const forma = FORMAS[n.tipo ?? "sistema"];
    const fator = forma.fator ?? 1;
    return {
      ...n,
      ...textos[i],
      forma: NATIVA[forma.tipo],
      largura: Math.round((medidas[i].largura + forma.folga[0]) * fator),
      altura: Math.round((medidas[i].altura + forma.folga[1]) * fator),
    };
  });
  const base = lugarLivre(elementos.filter((e) => !meus.includes(e)));
  const altoTitulo = medidas.at(-1).altura + 60;
  if (!antigos.size) {
    // Sem direção pedida, fica a que mais se aproxima de uma tela: nem tripa, nem torre.
    const opcoes = (direcao ? [direcao] : ["direita", "baixo"]).map((d) => {
      const lugares = distribuir(caixas, ligacoes, rotulos, d);
      const canto = envolver(caixas.map((c) => ({ ...c, ...lugares.get(c.id) })));
      return { lugares, canto, desvio: Math.abs(Math.log(canto.largura / canto.altura / 1.7)) };
    });
    const { lugares, canto } = opcoes.reduce((a, b) => (b.desvio < a.desvio ? b : a));
    const margem = nos.some((n) => n.grupo) ? 70 : 0;
    for (const c of caixas) {
      const l = lugares.get(c.id);
      c.x = Math.round((x ?? base.x) + l.x - canto.x + (margem ? 28 : 0));
      c.y = Math.round((y ?? base.y) + altoTitulo + margem + l.y - canto.y);
    }
  } else {
    for (const c of caixas) {
      const velho = antigos.get(c.id);
      if (!velho) continue;
      const atual = caixaDe(velho);
      Object.assign(c, { x: atual.x, y: atual.y, largura: Math.max(atual.largura, c.largura), altura: Math.max(atual.altura, c.altura) });
    }
    for (const c of caixas) {
      if (c.x !== undefined) continue;
      const postas = caixas.filter((o) => o.x !== undefined);
      const vizinha =
        postas.find((o) => ligacoes.some((l) => (l.de === c.id && l.para === o.id) || (l.para === c.id && l.de === o.id))) ??
        postas.find((o) => o.grupo && o.grupo === c.grupo) ??
        postas[0];
      const outrosGrupos = [...Map.groupBy(postas.filter((o) => o.grupo && o.grupo !== c.grupo), (o) => o.grupo).values()];
      const ocupadas = [...postas, ...outrosGrupos.map(areaDe), ...elementos.filter((e) => !e.isDeleted && !meus.includes(e)).map(caixaDe)];
      Object.assign(c, vizinha ? encaixarPerto(vizinha, c, ocupadas, [], 70) : base);
    }
  }

  const marca = (extra) => ({ diagrama: nome, ...extra });
  const refDe = (id) => antigos.get(id)?.id ?? `no:${id}`;
  const indice = new Map(caixas.map((c, i) => [c.id, i]));
  const rotas = rotear(caixas, ligacoes.map((l, i) => ({ de: indice.get(l.de), para: indice.get(l.para), rotulo: rotulos[i] })));
  const adicionar = [];
  const editar = [];
  const molduras = [];
  for (const grupo of new Set(nos.map((n) => n.grupo).filter(Boolean))) {
    const area = areaDe(caixas.filter((n) => n.grupo === grupo));
    molduras.push(area);
    adicionar.push(
      { tipo: "retangulo", ...area, cor: "#adb5bd", tracado: "tracejado", espessura: 1, arredondado: true, atras: true, marca: marca({ area: grupo }) },
      { tipo: "texto", x: area.x + 16, y: area.y + 12, texto: grupo, tamanho_fonte: 20, cor: "#868e96", marca: marca({}) },
    );
  }
  for (const c of caixas) {
    const { fator: _, folga: __, ...forma } = FORMAS[c.tipo ?? "sistema"];
    const velho = antigos.get(c.id);
    if (velho) {
      const { largura, altura, texto } = c;
      editar.push({ id: velho.id, largura, altura, texto });
      continue;
    }
    adicionar.push({
      ...forma,
      ...(c.destaque && DESTAQUE),
      ref: refDe(c.id),
      x: c.x,
      y: c.y,
      largura: c.largura,
      altura: c.altura,
      texto: c.texto,
      tamanho_fonte: c.tamanho_fonte,
      marca: marca({ no: c.id }),
    });
  }
  ligacoes.forEach((l, i) =>
    adicionar.push({
      tipo: "seta",
      de: refDe(l.de),
      para: refDe(l.para),
      curva: rotas[i].curva,
      ...(escritos[i] ?? {}),
      ...(l.tracejada && { tracado: "tracejado" }),
      marca: marca({}),
    }),
  );
  const etiquetas = rotas.flatMap((r, i) => {
    if (!rotulos[i]) return [];
    const [mx, my] = r.caminho[12];
    return [{ x: mx - rotulos[i].largura / 2, y: my - rotulos[i].altura / 2, ...rotulos[i] }];
  });
  const ocupados = [...caixas, ...etiquetas, ...molduras.flatMap(bordas)];
  notas.forEach((n) => {
    const medida = medidas[proxima++];
    const lugar = encaixarPerto(caixas[indice.get(n.perto_de)], medida, ocupados, rotas.map((r) => r.caminho));
    ocupados.push(lugar);
    adicionar.push({ tipo: "texto", x: lugar.x, y: lugar.y, texto: quebrar(n.texto, 260, 18), tamanho_fonte: 18, cor: "#868e96", marca: marca({}) });
  });
  const tudo = envolver([...ocupados, ...molduras]);
  adicionar.push({
    tipo: "texto",
    x: tudo.x,
    y: tudo.y - altoTitulo,
    texto: titulo ?? nome,
    tamanho_fonte: 48,
    marca: marca({}),
  });
  const ficam = new Set(caixas.map((c) => antigos.get(c.id)?.id));
  return {
    adicionar,
    editar,
    apagar: meus.filter((e) => !ficam.has(e.id) && !(e.type === "text" && e.containerId)).map((e) => e.id),
    relatorio: {
      nome,
      atualizado: antigos.size > 0,
      novos: caixas.filter((c) => !antigos.has(c.id)).map((c) => c.id),
      removidos: [...antigos.keys()].filter((id) => !conhecidos.has(id)),
      setas_que_atravessam: ligacoes.filter((_, i) => rotas[i].atravessa).map((l) => `${l.de} → ${l.para}`),
    },
  };
}

const LETRA = { titulo: 44, normal: 22, pequeno: 16 };
/** Foto de caderno ou lousa: posições em frações da foto, corrigidas para nada ficar sobreposto. */
export async function transcrever(elementos, { proporcao, blocos, ligacoes = [], x, y }, medir) {
  const [W, H] = [1400, 1400 / proporcao];
  const indice = new Map(blocos.map((b, i) => [b.id, i]));
  if (indice.size < blocos.length) throw new Error("Há blocos com o mesmo id.");
  for (const id of ligacoes.flatMap((l) => [l.de, l.para])) if (!indice.has(id)) throw new Error(`Não existe bloco com id "${id}".`);
  const textos = blocos.map((b) => {
    const tamanho = LETRA[b.tamanho ?? "normal"];
    return { texto: quebrar(b.texto, Math.max(b.largura * W, tamanho * 9), tamanho), tamanho_fonte: tamanho };
  });
  const escritos = ligacoes.map((l) => l.texto && { texto: l.texto, tamanho_fonte: 16 });
  const medidas = await medir([...textos, ...escritos.filter(Boolean)]);
  const caixas = afastar(
    blocos.map((b, i) => {
      const nativa = NATIVA[b.tipo];
      const fator = { ellipse: Math.SQRT2, diamond: 2 }[nativa] ?? 1;
      const largura = nativa ? Math.max(b.largura * W, (medidas[i].largura + 32) * fator) : medidas[i].largura;
      const altura = nativa ? Math.max(b.altura * H, (medidas[i].altura + 26) * fator) : medidas[i].altura;
      return { x: b.x * W, y: b.y * H, largura, altura, forma: nativa };
    }),
    22,
  );
  let k = blocos.length;
  const rotas = rotear(caixas, ligacoes.map((l, i) => ({ de: indice.get(l.de), para: indice.get(l.para), rotulo: escritos[i] && medidas[k++] })));
  const base = lugarLivre(elementos);
  const canto = envolver(caixas);
  const [ox, oy] = [(x ?? base.x) - canto.x, (y ?? base.y) - canto.y];
  return {
    adicionar: [
      ...blocos.map((b, i) => ({
        tipo: b.tipo,
        ref: b.id,
        x: caixas[i].x + ox,
        y: caixas[i].y + oy,
        ...(b.tipo !== "texto" && { largura: caixas[i].largura, altura: caixas[i].altura }),
        ...textos[i],
        ...(b.cor && { cor: b.cor }),
      })),
      ...ligacoes.map((l, i) => ({ tipo: "seta", de: l.de, para: l.para, curva: rotas[i].curva, ...(escritos[i] ?? {}), ...(l.sem_ponta && { ponta_fim: "nenhuma" }) })),
    ],
  };
}
