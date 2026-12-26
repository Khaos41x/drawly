import { caixaDe, cruzam, empacotar, envolver, rotear } from "./composicao.mjs";

const TITULO = { 3: 44, 2: 32, 1: 24 };
const DEGRAUS = [0, 26, 10, 34];
const RISCOS = ["line", "freedraw", "arrow"];

/** Junta em uma unidade só o que anda junto: grupo, forma com texto, risco em cima de uma nota. */
function separar(elementos) {
  const vivos = elementos.filter((e) => !e.isDeleted && e.type !== "frame" && !(e.type === "text" && e.containerId));
  const unidades = new Map();
  const riscos = [];
  for (const e of vivos) {
    if (e.type === "arrow" && (e.startBinding || e.endBinding)) continue;
    const grupo = e.groupIds?.at(-1);
    if (!grupo && RISCOS.includes(e.type)) {
      riscos.push(e);
      continue;
    }
    const chave = grupo ?? e.id;
    if (!unidades.has(chave)) unidades.set(chave, { chave, membros: [] });
    unidades.get(chave).membros.push(e);
  }
  const lista = [...unidades.values()];
  for (const u of lista) {
    u.caixa = envolver(u.membros.map(caixaDe));
    u.temTexto = u.membros.some((e) => e.type === "text" || e.boundElements?.some((b) => b.type === "text"));
  }
  const soltos = [];
  for (const risco of riscos) {
    const dona = lista.find((u) => cruzam(caixaDe(risco), u.caixa, 20));
    if (dona) dona.membros.push(risco);
    else soltos.push(caixaDe(risco));
  }
  for (const u of lista) u.caixa = envolver(u.membros.map(caixaDe));
  return { unidades: lista, soltos };
}

function montarGrupo(unidades, titulo, medida) {
  const area = unidades.reduce((s, u) => s + (u.caixa.largura + 28) * (u.caixa.altura + 28), 0);
  const comum = unidades.map((u) => u.caixa.largura).sort((a, b) => a - b)[unidades.length >> 1];
  const quantas = Math.min(4, unidades.length, Math.max(1, Math.round(Math.sqrt(area * 1.4) / (comum + 28))));
  const topo = titulo ? medida.altura + 30 : 0;
  const colunas = Array.from({ length: quantas }, (_, i) => ({ y: topo + (quantas > 1 ? DEGRAUS[i] : 0), largura: 0, itens: [] }));
  for (const u of unidades) {
    const coluna = colunas.reduce((a, b) => (b.y < a.y - 40 ? b : a));
    coluna.itens.push({ u, y: coluna.y });
    coluna.y += u.caixa.altura + 28;
    coluna.largura = Math.max(coluna.largura, u.caixa.largura);
  }
  let x = 0;
  const lugares = [];
  for (const coluna of colunas) {
    for (const { u, y } of coluna.itens) lugares.push({ u, x, y });
    if (coluna.itens.length) x += coluna.largura + 28;
  }
  return {
    lugares,
    largura: Math.max(x - 28, titulo ? medida.largura : 0),
    altura: Math.max(...colunas.filter((c) => c.itens.length).map((c) => c.y)) - 28,
  };
}

export async function arrumar(elementos, { titulo, grupos }, medir) {
  const { unidades, soltos } = separar(elementos);
  const donaDe = new Map();
  for (const u of unidades) {
    donaDe.set(u.chave, u);
    for (const e of u.membros) {
      donaDe.set(e.id, u);
      for (const b of e.boundElements ?? []) if (b.type === "text") donaDe.set(b.id, u);
    }
  }
  const usadas = new Set();
  const prontos = grupos.map((g) => {
    const minhas = [];
    for (const id of g.ids) {
      const u = donaDe.get(id);
      if (!u) throw new Error(`"${id}" não existe neste quadro ou é uma seta. Use os ids de ler_quadro.`);
      if (minhas.includes(u)) continue;
      if (usadas.has(u)) throw new Error(`"${id}" aparece em mais de um grupo.`);
      usadas.add(u);
      minhas.push(u);
    }
    return { titulo: g.titulo, importancia: g.importancia ?? 2, unidades: minhas };
  });
  const sobras = unidades.filter((u) => u.temTexto && !usadas.has(u));
  if (sobras.length) prontos.push({ titulo: "Sem grupo", importancia: 1, unidades: sobras });
  prontos.sort((a, b) => b.importancia - a.importancia);

  const textos = [
    ...prontos.map((g) => ({ texto: g.titulo, tamanho_fonte: TITULO[g.importancia] })),
    ...(titulo ? [{ texto: titulo, tamanho_fonte: 64 }] : []),
  ];
  const medidas = await medir(textos);
  const blocos = prontos.map((g, i) => montarGrupo(g.unidades, g.titulo, medidas[i]));
  const postos = empacotar(blocos, 110);

  const movidas = prontos.flatMap((g) => g.unidades);
  let { x: ox, y: oy } = envolver(movidas.map((u) => u.caixa));
  const altoTitulo = titulo ? medidas.at(-1).altura + 70 : 0;
  const total = envolver(postos);
  const parados = [...unidades.filter((u) => !movidas.includes(u)).map((u) => u.caixa), ...soltos];
  const area = { x: ox, y: oy, largura: total.largura, altura: total.altura + altoTitulo };
  if (parados.some((c) => cruzam(area, c, 60))) {
    const fixo = envolver(parados);
    ox = fixo.x + fixo.largura + 160;
  }

  const adicionar = titulo ? [{ tipo: "texto", x: ox, y: oy, texto: titulo, tamanho_fonte: 64 }] : [];
  const editar = [];
  prontos.forEach((g, i) => {
    const [gx, gy] = [ox + postos[i].x, oy + altoTitulo + postos[i].y];
    adicionar.push({ tipo: "texto", x: gx, y: gy, texto: g.titulo, tamanho_fonte: TITULO[g.importancia] });
    if (g.importancia === 3) {
      const { largura, altura } = medidas[i];
      const passos = Math.max(6, Math.round(largura / 16));
      adicionar.push({
        tipo: "traco",
        espessura: 1,
        pontos: Array.from({ length: passos + 1 }, (_, k) => [
          gx + (largura * k) / passos,
          gy + altura + 6 + Math.sin(k * 0.9) * 2 - k * 0.15,
        ]),
      });
    }
    for (const { u, x, y } of blocos[i].lugares) {
      const [dx, dy] = [gx + x - u.caixa.x, gy + y - u.caixa.y];
      u.destino = { ...u.caixa, x: gx + x, y: gy + y };
      for (const e of u.membros) editar.push({ id: e.id, x: e.x + dx, y: e.y + dy });
    }
  });
  const mapa = new Map(elementos.map((e) => [e.id, e]));
  const presas = elementos.flatMap((e) => {
    if (e.isDeleted || e.type !== "arrow") return [];
    const [de, para] = [e.startBinding, e.endBinding].map((b) => unidades.indexOf(donaDe.get(b?.elementId)));
    if (de < 0 || para < 0 || de === para) return [];
    const texto = (e.boundElements ?? []).map((b) => mapa.get(b.id)).find((t) => t?.type === "text");
    return [{ id: e.id, de, para, rotulo: texto && { largura: texto.width, altura: texto.height } }];
  });
  const rotas = rotear(unidades.map((u) => u.destino ?? u.caixa), presas);
  return {
    adicionar,
    editar,
    curvas: Object.fromEntries(presas.map(({ id }, i) => [id, rotas[i].curva])),
    soltarCaminhos: true,
    relatorio: {
      avisos: rotas.some((r) => r.atravessa) ? ["Há seta passando por cima de uma nota: aproxime os grupos ligados ou reveja a seta."] : [],
      grupos: prontos.map((g) => ({ titulo: g.titulo, itens: g.unidades.length })),
      ...(sobras.length && { ficaram_sem_grupo: sobras.map((u) => u.chave) }),
    },
  };
}
