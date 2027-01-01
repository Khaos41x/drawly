// Roda dentro do navegador invisível, com o SDK oficial do Excalidraw.
import {
  convertToExcalidrawElements,
  exportScene,
  FONT_FAMILY,
  Fonts,
  getCommonBounds,
  restoreElements,
} from "@excalidraw/excalidraw";
import { curvaturaDe, rotaDaSeta } from "./geometria.mjs";
import { vetorizar } from "./pintura.mjs";

const TIPOS = {
  retangulo: "rectangle",
  elipse: "ellipse",
  losango: "diamond",
  nota: "stickynote",
  texto: "text",
  seta: "arrow",
  linha: "line",
  traco: "freedraw",
};
const FONTES = {
  mao: FONT_FAMILY.Excalifont,
  normal: FONT_FAMILY.Nunito,
  codigo: FONT_FAMILY["Comic Shanns"],
  titulo: FONT_FAMILY["Lilita One"],
};
const PONTAS = { nenhuma: null, seta: "arrow", triangulo: "triangle", bolinha: "circle", barra: "bar" };
const PREENCHIMENTOS = { solido: "solid", hachura: "hachure", xadrez: "cross-hatch" };
const TRACADOS = { continuo: "solid", tracejado: "dashed", pontilhado: "dotted" };
const ALINHAMENTOS = { esquerda: "left", centro: "center", direita: "right" };

const definidos = (objeto) =>
  Object.fromEntries(Object.entries(objeto).filter(([, valor]) => valor !== undefined));
const sorteio = () => Math.floor(Math.random() * 2 ** 31);
const novoId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 20);
const ehForma = (e) => ["rectangle", "ellipse", "diamond", "stickynote", "image", "text", "frame"].includes(e.type);

const estilo = (item) =>
  definidos({
    strokeColor: item.cor,
    backgroundColor: item.fundo,
    fillStyle: PREENCHIMENTOS[item.preenchimento],
    strokeWidth: item.espessura,
    strokeStyle: TRACADOS[item.tracado],
    roughness: item.rugosidade,
    opacity: item.opacidade,
    angle: item.angulo === undefined ? undefined : (item.angulo * Math.PI) / 180,
    roundness:
      item.arredondado === undefined ? undefined : item.arredondado ? { type: 3 } : null,
  });
const letra = (item) =>
  definidos({
    text: item.texto,
    fontSize: item.tamanho_fonte,
    fontFamily: FONTES[item.fonte],
    textAlign: ALINHAMENTOS[item.alinhamento],
  });

async function converter(esqueletos) {
  const opcoes = { regenerateIds: false };
  // A primeira conversão descobre as fontes; a segunda mede com elas carregadas.
  await Fonts.loadElementsFonts(convertToExcalidrawElements(structuredClone(esqueletos), opcoes));
  await document.fonts.ready;
  return convertToExcalidrawElements(esqueletos, opcoes);
}

function esqueleto(item, id) {
  const base = { id, type: TIPOS[item.tipo], x: item.x ?? 0, y: item.y ?? 0, ...estilo(item) };
  if (item.tipo === "texto") return { ...base, fontFamily: FONTES.mao, ...letra(item) };
  if (item.tipo === "linha" || item.tipo === "traco") {
    const [x, y] = item.pontos[0];
    const pontos = item.pontos.map(([px, py]) => [px - x, py - y]);
    if (item.tipo === "linha")
      return { ...base, x, y, points: pontos, roundness: item.arredondado ? { type: 2 } : null };
    const xs = pontos.map((p) => p[0]);
    const ys = pontos.map((p) => p[1]);
    return {
      ...base,
      x,
      y,
      points: pontos,
      pressures: item.pressoes ?? [],
      simulatePressure: !item.pressoes,
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    };
  }
  return definidos({
    ...base,
    width: item.largura,
    height: item.altura,
    label: item.texto ? definidos({ fontFamily: FONTES.mao, strokeColor: item.cor_letra, ...letra(item) }) : undefined,
  });
}

const EM_BRUTO = ["imagem", "moldura", "kanban"];
/** Tipos que a conversão do SDK não monta sozinha. */
function elementoBruto(item, id) {
  const base = { id, x: item.x, y: item.y, width: item.largura, height: item.altura };
  if (item.tipo === "moldura") return { ...base, type: "frame", name: item.titulo };
  // O mesmo elemento que o site cria em BoardKanban.tsx.
  if (item.tipo === "kanban")
    return {
      ...base,
      type: "embeddable",
      link: `https://usedrawly.vercel.app/#kanban=${item.kanban}`,
      strokeColor: "#ced4da",
      strokeWidth: 1,
      roughness: 0,
      roundness: { type: 3, value: 16 },
      customData: { kanban: item.kanban },
    };
  return { ...base, type: "image", fileId: item.arquivo, status: "saved", scale: [1, 1], strokeColor: "transparent" };
}
function emoldurar(moldura, mapa) {
  for (const [id, e] of mapa) {
    if (e.isDeleted || e.frameId || e.type === "frame") continue;
    const [x1, y1, x2, y2] = getCommonBounds([e]);
    const dentro =
      x1 >= moldura.x && y1 >= moldura.y && x2 <= moldura.x + moldura.width && y2 <= moldura.y + moldura.height;
    if (dentro) mapa.set(id, { ...e, frameId: moldura.id });
  }
}

function ligar(forma, seta) {
  const atuais = forma.boundElements ?? [];
  if (atuais.some((b) => b.id === seta.id)) return forma;
  return { ...forma, boundElements: [...atuais, { id: seta.id, type: "arrow" }] };
}
const ligacao = (id) => ({ elementId: id, fixedPoint: [0.5001, 0.5001], mode: "orbit" });

async function criarSeta(item, id, mapa) {
  const de = item.de && mapa.get(item.de);
  const para = item.para && mapa.get(item.para);
  const pontos = rotaDaSeta({ de, para, pontos: item.pontos ?? [], curva: item.curva ?? 0 });
  const [x, y] = pontos[0];
  const criados = await converter([
    definidos({
      ...estilo(item),
      id,
      type: "arrow",
      x,
      y,
      points: pontos.map(([px, py]) => [px - x, py - y]),
      roundness: { type: 2 },
      startArrowhead: PONTAS[item.ponta_inicio ?? "nenhuma"],
      endArrowhead: PONTAS[item.ponta_fim ?? "seta"],
      label: item.texto ? definidos({ fontFamily: FONTES.mao, strokeColor: item.cor_letra, ...letra(item) }) : undefined,
    }),
  ]);
  const seta = criados.find((e) => e.id === id);
  if (de) {
    seta.startBinding = ligacao(de.id);
    mapa.set(de.id, ligar(de, seta));
  }
  if (para) {
    const alvo = mapa.get(para.id);
    seta.endBinding = ligacao(para.id);
    mapa.set(para.id, ligar(alvo, seta));
  }
  return criados;
}

async function editar(mudanca, mapa) {
  const antigo = mapa.get(mudanca.id);
  const alterado = { ...antigo, ...estilo(mudanca) };
  const dx = mudanca.x === undefined ? 0 : mudanca.x - antigo.x;
  const dy = mudanca.y === undefined ? 0 : mudanca.y - antigo.y;
  alterado.x += dx;
  alterado.y += dy;
  if (mudanca.largura !== undefined) alterado.width = mudanca.largura;
  if (mudanca.altura !== undefined) alterado.height = mudanca.altura;

  const mudouLetra = Object.keys(letra(mudanca)).length > 0;
  if (antigo.type === "text") {
    if (mudouLetra) {
      const [novo] = await converter([
        { ...alterado, ...letra(mudanca), originalText: undefined, width: undefined, height: undefined },
      ]);
      Object.assign(alterado, novo, { boundElements: antigo.boundElements });
    }
    mapa.set(antigo.id, alterado);
    return;
  }
  mapa.set(antigo.id, alterado);

  const rotulo = (antigo.boundElements ?? [])
    .filter((b) => b.type === "text")
    .map((b) => mapa.get(b.id))
    .find((e) => e && !e.isDeleted);
  const redimensionou = mudanca.largura !== undefined || mudanca.altura !== undefined;
  if (mudouLetra || (rotulo && redimensionou)) {
    const idRotulo = rotulo?.id ?? novoId();
    const criados = await converter([
      {
        ...alterado,
        boundElements: null,
        label: {
          id: idRotulo,
          text: rotulo?.originalText ?? rotulo?.text ?? "",
          fontSize: rotulo?.fontSize,
          fontFamily: rotulo?.fontFamily ?? FONTES.mao,
          textAlign: rotulo?.textAlign,
          verticalAlign: rotulo?.verticalAlign,
          strokeColor: rotulo?.strokeColor,
          ...letra(mudanca),
        },
      },
    ]);
    const forma = criados.find((e) => e.id === antigo.id);
    const texto = criados.find((e) => e.type === "text");
    const setas = (antigo.boundElements ?? []).filter((b) => b.type !== "text");
    mapa.set(antigo.id, {
      ...alterado,
      width: forma.width,
      height: forma.height,
      boundElements: [...setas, { id: texto.id, type: "text" }],
    });
    // Com ícone ao lado, o nome fica um pouco para a direita.
    mapa.set(texto.id, { ...rotulo, ...texto, x: texto.x + (mudanca.recuo ?? 0), y: texto.y + (mudanca.recuo_y ?? 0), index: rotulo?.index ?? null, groupIds: antigo.groupIds });
  } else if (rotulo && (dx || dy)) {
    mapa.set(rotulo.id, { ...rotulo, x: rotulo.x + dx, y: rotulo.y + dy });
  }
}

function refazerSetas(idsMexidos, mapa, avisos, { soltarCaminhos, curvas = {} }) {
  for (const seta of [...mapa.values()]) {
    if (seta.type !== "arrow" || seta.isDeleted) continue;
    const pontas = [seta.startBinding?.elementId, seta.endBinding?.elementId];
    if (!pontas.some((id) => idsMexidos.has(id))) continue;
    if (seta.elbowed || (seta.points.length > 3 && !soltarCaminhos)) {
      avisos.push(`A seta ${seta.id} tem um caminho próprio e não foi refeita; confira na imagem.`);
      continue;
    }
    const absolutos = seta.points.map(([x, y]) => [seta.x + x, seta.y + y]);
    const vivo = (id) => (id && !mapa.get(id)?.isDeleted ? mapa.get(id) : undefined);
    const de = vivo(pontas[0]);
    const para = vivo(pontas[1]);
    const pontos = rotaDaSeta({
      de,
      para,
      pontos: [...(de ? [] : [absolutos[0]]), ...(para ? [] : [absolutos.at(-1)])],
      curva: curvas[seta.id] ?? curvaturaDe(absolutos),
    });
    const [x, y] = pontos[0];
    const relativos = pontos.map(([px, py]) => [px - x, py - y]);
    const xs = relativos.map((p) => p[0]);
    const ys = relativos.map((p) => p[1]);
    const meio = relativos.length === 3 ? relativos[1] : [relativos[1][0] / 2, relativos[1][1] / 2];
    mapa.set(seta.id, {
      ...seta,
      x,
      y,
      points: relativos,
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    });
    for (const { id, type } of seta.boundElements ?? []) {
      const texto = mapa.get(id);
      if (type === "text" && texto)
        mapa.set(id, { ...texto, x: x + meio[0] - texto.width / 2, y: y + meio[1] - texto.height / 2 });
    }
  }
}

function apagar(ids, mapa) {
  const alvos = new Set(ids);
  for (const id of ids)
    for (const b of mapa.get(id).boundElements ?? []) if (b.type === "text") alvos.add(b.id);
  for (const [id, e] of mapa) {
    if (alvos.has(id)) {
      mapa.set(id, { ...e, isDeleted: true });
      continue;
    }
    const mudancas = {};
    if (e.boundElements?.some((b) => alvos.has(b.id)))
      mudancas.boundElements = e.boundElements.filter((b) => !alvos.has(b.id));
    if (alvos.has(e.startBinding?.elementId)) mudancas.startBinding = null;
    if (alvos.has(e.endBinding?.elementId)) mudancas.endBinding = null;
    if (alvos.has(e.containerId)) mudancas.containerId = null;
    if (alvos.has(e.frameId)) mudancas.frameId = null;
    if (Object.keys(mudancas).length) mapa.set(id, { ...e, ...mudancas });
  }
}

/** Aplica criações, edições e remoções; devolve a cena completa na ordem das camadas. */
async function compor({ elementos, adicionar = [], editar: mudancas = [], apagar: remover = [], soltarCaminhos, curvas }) {
  const originais = new Map(elementos.map((e) => [e.id, e]));
  const mapa = new Map(originais);
  const avisos = [];
  const refs = {};
  const exigir = (id, onde) => {
    if (!mapa.has(id) || mapa.get(id).isDeleted) throw new Error(`${onde}: não existe elemento "${id}" neste quadro.`);
  };

  remover.forEach((id) => exigir(id, "apagar"));
  if (remover.length) apagar(remover, mapa);
  // Peça nova no grupo de uma antiga entra no grupo que ela já tem.
  const grupos = {};
  for (const mudanca of mudancas) {
    exigir(mudanca.id, "editar");
    if (mudanca.grupo) {
      const antigo = mapa.get(mudanca.id);
      grupos[mudanca.grupo] = antigo.groupIds?.length ? antigo.groupIds : [novoId()];
      mapa.set(mudanca.id, { ...antigo, groupIds: grupos[mudanca.grupo] });
    }
    await editar(mudanca, mapa);
  }
  refazerSetas(new Set(mudancas.map((m) => m.id)), mapa, avisos, { soltarCaminhos, curvas });

  const itens = adicionar.map((item) => ({ item, id: novoId() }));
  for (const { item, id } of itens) {
    if (!item.ref) continue;
    if (refs[item.ref] || mapa.has(item.ref)) throw new Error(`A ref "${item.ref}" está repetida.`);
    refs[item.ref] = id;
  }
  const resolver = (nome) => (nome === undefined ? undefined : (refs[nome] ?? nome));
  const frente = [];
  const fundo = [];
  const incluir = (item, criados) => {
    if (item.grupo) grupos[item.grupo] ??= [novoId()];
    for (const e of criados) {
      mapa.set(e.id, {
        ...e,
        ...(e.containerId && item.tipo !== "seta" && { x: e.x + (item.recuo ?? 0), y: e.y + (item.recuo_y ?? 0) }),
        index: null,
        groupIds: item.grupo ? grupos[item.grupo] : [],
        ...(item.link && { link: item.link }),
        ...(item.camada && { customData: item.camada }),
        ...(item.marca && !e.containerId && { customData: { drawly: item.marca } }),
      });
      (item.atras ? fundo : frente).push(e.id);
    }
  };
  const formas = itens.filter((i) => i.item.tipo !== "seta");
  const comuns = formas.filter(({ item }) => !EM_BRUTO.includes(item.tipo));
  const convertidos = comuns.length ? await converter(comuns.map(({ item, id }) => esqueleto(item, id))) : [];
  const porForma = Map.groupBy(convertidos, (e) => e.containerId ?? e.id);
  for (const { item, id } of formas) incluir(item, porForma.get(id) ?? [elementoBruto(item, id)]);
  // Setas por último: elas precisam das formas já medidas.
  for (const { item, id } of itens.filter((i) => i.item.tipo === "seta")) {
    const seta = { ...item, de: resolver(item.de), para: resolver(item.para) };
    for (const ponta of [seta.de, seta.para]) {
      if (!ponta) continue;
      exigir(ponta, "seta");
      if (!ehForma(mapa.get(ponta))) throw new Error("Uma seta só pode ser presa a uma forma, texto ou imagem.");
    }
    incluir(item, await criarSeta(seta, id, mapa));
  }

  for (const { item, id } of formas) if (item.tipo === "moldura") emoldurar(mapa.get(id), mapa);

  const novos = new Set([...fundo, ...frente]);
  const antigos = [...mapa.keys()].filter((id) => !novos.has(id));
  const sequencia = [...fundo, ...antigos, ...frente].map((id) => mapa.get(id));
  const restaurados = new Map(restoreElements(structuredClone(sequencia), null).map((e) => [e.id, e]));
  const tocados = [];
  const resultado = sequencia.map((e) => {
    const original = originais.get(e.id);
    if (original === e) return e;
    tocados.push(e.id);
    return {
      ...(e.isDeleted ? e : (restaurados.get(e.id) ?? e)),
      version: (original?.version ?? 0) + 1,
      versionNonce: sorteio(),
      updated: Date.now(),
    };
  });
  return { elementos: resultado, refs, tocados, avisos };
}

async function fotografar({ elementos, arquivos, fundo, escuro, regiao, recortar, tamanho = 1400 }) {
  let visiveis = elementos.filter((e) => !e.isDeleted);
  if (regiao)
    visiveis = visiveis.filter((e) => {
      const [x1, y1, x2, y2] = getCommonBounds([e]);
      return x1 < regiao.x + regiao.largura && x2 > regiao.x && y1 < regiao.y + regiao.altura && y2 > regiao.y;
    });
  if (!visiveis.length) return null;
  const limites = getCommonBounds(visiveis);
  const [maiorLado, ampliacao] = recortar ? [Math.max(regiao.largura, regiao.altura), 4] : [0, 2];
  let blob = await exportScene({
    type: "png",
    data: { elements: restoreElements(structuredClone(visiveis), null), files: arquivos },
    config: {
      theme: escuro ? "dark" : "light",
      canvasBackgroundColor: fundo ?? "#ffffff",
      padding: 40,
      scale: (largura, altura) => Math.min(ampliacao, tamanho / (maiorLado || Math.max(largura, altura))),
    },
  });
  if (recortar) {
    const foto = await createImageBitmap(blob);
    const escala = foto.width / (limites[2] - limites[0] + 80);
    const corte = new OffscreenCanvas(Math.round(regiao.largura * escala), Math.round(regiao.altura * escala));
    const tela = corte.getContext("2d");
    tela.fillStyle = corDoPapel(foto);
    tela.fillRect(0, 0, corte.width, corte.height);
    tela.drawImage(foto, (limites[0] - 40 - regiao.x) * escala, (limites[1] - 40 - regiao.y) * escala);
    blob = await corte.convertToBlob({ type: "image/png" });
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binario = "";
  for (let i = 0; i < bytes.length; i += 32768) binario += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { png: btoa(binario), limites };
}

/** Cor do papel já no tema pedido: a margem de 40 da exportação nunca tem desenho. */
function corDoPapel(foto) {
  const ponto = new OffscreenCanvas(1, 1).getContext("2d");
  ponto.drawImage(foto, 0, 0);
  const [r, g, b] = ponto.getImageData(0, 0, 1, 1).data;
  return `rgb(${r} ${g} ${b})`;
}

/** Largura e altura reais de cada texto, com as fontes do editor. */
async function medir(textos) {
  if (!textos.length) return [];
  const criados = await converter(textos.map((item, i) => esqueleto({ ...item, tipo: "texto", x: 0, y: 0 }, `m${i}`)));
  return criados.map(({ width, height }) => ({ largura: width, altura: height }));
}

async function dimensoes(base64) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const { width, height } = await createImageBitmap(new Blob([bytes])).catch(() => {
    throw new Error("Não consegui abrir a imagem. Use PNG, JPEG ou WebP.");
  });
  return { largura: width, altura: height };
}

/** Abre a foto e devolve as peças de cor, em pixels da imagem reduzida. Recorte e foco vêm em frações de 0 a 1. */
async function decompor({ base64, recorte, foco = [], pecas, claridade, piso = 0, lado = 1200 }) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const foto = await createImageBitmap(new Blob([bytes])).catch(() => {
    throw new Error("Não consegui abrir a imagem. Use PNG, JPEG ou WebP.");
  });
  const escala = Math.min(1, lado / Math.max(foto.width, foto.height));
  const largura = Math.max(1, Math.round(foto.width * escala));
  const altura = Math.max(1, Math.round(foto.height * escala));
  const quadro = new OffscreenCanvas(largura, altura).getContext("2d", { willReadFrequently: true });
  quadro.imageSmoothingQuality = "high";
  quadro.drawImage(foto, 0, 0, largura, altura);
  const { data: dados } = quadro.getImageData(0, 0, largura, altura);

  // Foto noturna perde tudo na penumbra: por padrão, abre as sombras até um meio-tom legível.
  if (!claridade) {
    const luzes = Float32Array.from({ length: largura * altura }, (_, i) =>
      (dados[i * 4] * 0.3 + dados[i * 4 + 1] * 0.59 + dados[i * 4 + 2] * 0.11) / 255,
    ).sort();
    const mediana = Math.min(0.99, Math.max(0.01, luzes[luzes.length >> 1]));
    claridade = Math.min(1.4, Math.max(1, Math.log(mediana) / Math.log(0.3)));
  }
  const tom = Uint8ClampedArray.from({ length: 256 }, (_, v) => 255 * (piso + (1 - piso) * (v / 255) ** (1 / claridade)));
  for (let i = 0; i < dados.length; i++) if (i % 4 < 3) dados[i] = tom[dados[i]];

  const mascara = new Uint8Array(largura * altura);
  quadro.clearRect(0, 0, largura, altura);
  quadro.beginPath();
  for (const [x, y] of recorte ?? [[0, 0], [1, 0], [1, 1], [0, 1]]) quadro.lineTo(x * largura, y * altura);
  quadro.fill();
  const { data: dentro } = quadro.getImageData(0, 0, largura, altura);
  for (let i = 0; i < mascara.length; i++) mascara[i] = dentro[i * 4 + 3] > 127 && dados[i * 4 + 3] > 127;

  const peso = new Float32Array(largura * altura).fill(1);
  for (const { x, y, largura: l, altura: a, peso: p = 6 } of foco)
    for (let py = Math.floor(y * altura); py < Math.min(altura, (y + a) * altura); py++)
      peso.fill(p, py * largura + Math.floor(x * largura), py * largura + Math.min(largura, Math.ceil((x + l) * largura)));
  return { largura, altura, claridade, pecas: vetorizar({ dados, largura, altura, mascara, peso }, { pecas }) };
}

window.drawly = { compor, decompor, dimensoes, fotografar, medir };
