import { caixaDe, cruzam, envolver } from "./composicao.mjs";

const PERTO = 70;

function escritos(elementos) {
  const vivos = elementos.filter((e) => !e.isDeleted);
  const mapa = new Map(vivos.map((e) => [e.id, e]));
  return { mapa, vivos, itens: vivos.flatMap((e) => {
    if (e.type === "arrow" || e.type === "frame" || (e.type === "text" && e.containerId)) return [];
    const rotulo = (e.boundElements ?? []).map((b) => b.type === "text" && mapa.get(b.id)).find(Boolean);
    const fonte = e.type === "text" ? e : rotulo;
    const texto = fonte && (fonte.originalText ?? fonte.text)?.trim();
    return texto ? [{ id: e.id, texto, tamanho: fonte.fontSize, moldura: e.frameId, caixa: caixaDe(e) }] : [];
  }) };
}

/** O quadro como texto corrido: agrupa o que está perto, na ordem de leitura. */
export function comoTexto(elementos) {
  const { mapa, vivos, itens } = escritos(elementos);
  const pai = itens.map((_, i) => i);
  const raiz = (i) => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
  for (let i = 0; i < itens.length; i++)
    for (let j = i + 1; j < itens.length; j++) {
      const [a, b] = [itens[i], itens[j]];
      if ((a.moldura ?? "") !== (b.moldura ?? "")) continue;
      if (cruzam(a.caixa, b.caixa, PERTO)) pai[raiz(i)] = raiz(j);
    }
  const blocos = [...Map.groupBy(itens, (_, i) => raiz(i)).values()].map((membros) => {
    membros.sort((a, b) => a.caixa.y - b.caixa.y || a.caixa.x - b.caixa.x);
    const maior = membros.reduce((a, b) => (b.tamanho > a.tamanho * 1.15 ? b : a));
    const titulo = membros.length > 1 && membros.some((m) => m.tamanho < maior.tamanho * 0.87) ? maior : undefined;
    return { membros, titulo, caixa: envolver(membros.map((m) => m.caixa)), moldura: mapa.get(membros[0].moldura)?.name };
  });
  blocos.sort((a, b) => Math.round((a.caixa.y - b.caixa.y) / 250) || a.caixa.x - b.caixa.x);
  const plano = (t) => t.replace(/\s*\n\s*/g, " ");
  const linhas = blocos.map(({ membros, titulo, moldura }) =>
    [
      ...(titulo ? [`## ${plano(titulo.texto)}${moldura ? ` (${moldura})` : ""}`] : []),
      ...membros.filter((m) => m !== titulo).map((m) => `- ${plano(m.texto)}`),
    ].join("\n"),
  );
  const nomeDe = (id) => {
    const achado = itens.find((i) => i.id === id);
    return achado && plano(achado.texto);
  };
  const setas = vivos.flatMap((e) => {
    if (e.type !== "arrow") return [];
    const [de, para] = [nomeDe(e.startBinding?.elementId), nomeDe(e.endBinding?.elementId)];
    if (!de || !para) return [];
    const rotulo = (e.boundElements ?? []).map((b) => mapa.get(b.id)?.text).find(Boolean);
    return [`- ${de} → ${para}${rotulo ? ` (${plano(rotulo)})` : ""}`];
  });
  return [...linhas, ...(setas.length ? [`## Ligações\n${setas.join("\n")}`] : [])].join("\n\n");
}

const FONTES = { 1: "mao", 2: "normal", 3: "codigo", 5: "mao", 6: "normal", 7: "titulo", 8: "codigo", 9: "normal" };
const FUNDOS = { solid: "solido", hachure: "hachura", "cross-hatch": "xadrez" };
const contar = (valores) => {
  const contagem = new Map();
  for (const v of valores) if (v !== undefined && v !== null) contagem.set(v, (contagem.get(v) ?? 0) + 1);
  return [...contagem].sort((a, b) => b[1] - a[1]).map(([v]) => v);
};

/** Hábitos de desenho da pessoa. Ignora pinturas e o que foi feito pelas ferramentas de layout. */
export function lerEstilo(quadros) {
  const todos = quadros.flatMap((elementos) => {
    const vivos = elementos.filter((e) => !e.isDeleted && !e.customData?.drawly);
    const porGrupo = Map.groupBy(vivos, (e) => e.groupIds?.at(-1));
    return vivos.filter((e) => !e.groupIds?.length || porGrupo.get(e.groupIds.at(-1)).length <= 40);
  });
  const formas = todos.filter((e) => ["rectangle", "ellipse", "diamond"].includes(e.type));
  const textos = todos.filter((e) => e.type === "text");
  const setas = todos.filter((e) => e.type === "arrow");
  if (formas.length + textos.length + setas.length < 8) return null;
  const tracados = [...formas, ...setas];
  const fundos = contar(formas.map((e) => e.backgroundColor).filter((c) => c !== "transparent"));
  const tamanhos = textos.map((e) => e.fontSize).sort((a, b) => a - b);
  return {
    aplicar: {
      cor: contar([...textos, ...tracados].map((e) => e.strokeColor))[0],
      fonte: FONTES[contar(textos.map((e) => e.fontFamily))[0]],
      espessura: contar(tracados.map((e) => e.strokeWidth))[0],
      rugosidade: contar(tracados.map((e) => e.roughness))[0],
      arredondado: contar(formas.filter((e) => e.type === "rectangle").map((e) => Boolean(e.roundness)))[0],
      preenchimento: FUNDOS[contar(formas.filter((e) => e.backgroundColor !== "transparent").map((e) => e.fillStyle))[0]],
    },
    observado: {
      elementos: todos.length,
      cores_de_traco: contar([...textos, ...tracados].map((e) => e.strokeColor)).slice(0, 5),
      cores_de_fundo: fundos.slice(0, 6),
      tamanhos_de_letra: tamanhos.length ? [tamanhos[0], tamanhos[tamanhos.length >> 1], tamanhos.at(-1)].map(Math.round) : [],
      textos_soltos_por_caixa: Math.round((textos.filter((e) => !e.containerId).length / Math.max(1, formas.length)) * 10) / 10,
      formas: contar(formas.map((e) => e.type)),
    },
  };
}

const ACEITA = {
  cor: ["retangulo", "elipse", "losango", "texto", "seta", "linha", "traco", "cursiva"],
  fonte: ["retangulo", "elipse", "losango", "nota", "texto", "seta"],
  espessura: ["retangulo", "elipse", "losango", "seta"],
  rugosidade: ["retangulo", "elipse", "losango", "seta"],
  arredondado: ["retangulo"],
  preenchimento: ["retangulo", "elipse", "losango"],
};
/** Completa só o que não foi pedido. */
export function comEstilo(item, estilo) {
  if (!estilo) return item;
  const faltam = Object.entries(estilo).filter(([campo, v]) => v !== undefined && v !== null && item[campo] === undefined && ACEITA[campo]?.includes(item.tipo));
  return { ...item, ...Object.fromEntries(faltam) };
}
