const NOMES = {
  rectangle: "retangulo",
  ellipse: "elipse",
  diamond: "losango",
  stickynote: "nota",
  text: "texto",
  arrow: "seta",
  line: "linha",
  freedraw: "traco",
  image: "imagem",
  frame: "moldura",
};
const arredondar = (n) => Math.round(n);

const MUITAS_PECAS = 40;

/** Desenhos feitos de muitas peças (pintura, luz, cursiva) aparecem como uma linha só. */
export function juntarPecas(resumo, elementos) {
  // Linha e traço guardam o primeiro ponto, não o canto.
  const cantos = new Map(
    elementos.map((e) => [e.id, [0, 1].map((k) => Math.min(0, ...(e.points ?? []).map((p) => p[k])) + (k ? e.y : e.x))]),
  );
  const grupos = Map.groupBy(resumo, (e) => e.grupo);
  const vistos = new Set();
  return resumo.flatMap((e) => {
    const membros = grupos.get(e.grupo);
    const soTraco = e.grupo && membros.length > MUITAS_PECAS && membros.every((m) => ["linha", "traco"].includes(m.tipo));
    if (!soTraco) return [e];
    if (vistos.has(e.grupo)) return [];
    vistos.add(e.grupo);
    const canto = (m) => cantos.get(m.id);
    const x = Math.round(Math.min(...membros.map((m) => canto(m)[0])));
    const y = Math.round(Math.min(...membros.map((m) => canto(m)[1])));
    return [{
      id: e.grupo,
      tipo: "desenho",
      pecas: membros.length,
      x,
      y,
      largura: Math.round(Math.max(...membros.map((m) => canto(m)[0] + m.largura)) - x),
      altura: Math.round(Math.max(...membros.map((m) => canto(m)[1] + m.altura)) - y),
    }];
  });
}

/** Resumo legível da cena; o texto de dentro de uma forma aparece na própria forma. */
export function resumir(elementos) {
  const mapa = new Map(elementos.map((e) => [e.id, e]));
  return elementos
    .filter((e) => !e.isDeleted && !(e.type === "text" && e.containerId))
    .map((e) => {
      const rotulo = (e.boundElements ?? []).map((b) => b.type === "text" && mapa.get(b.id)).find(Boolean);
      const texto = e.type === "text" ? (e.originalText ?? e.text) : rotulo && (rotulo.originalText ?? rotulo.text);
      return {
        id: e.id,
        tipo: NOMES[e.type] ?? e.type,
        x: arredondar(e.x),
        y: arredondar(e.y),
        largura: arredondar(e.width),
        altura: arredondar(e.height),
        ...(texto && { texto }),
        cor: e.strokeColor,
        ...(e.backgroundColor !== "transparent" && { fundo: e.backgroundColor }),
        ...(e.startBinding && { de: e.startBinding.elementId }),
        ...(e.endBinding && { para: e.endBinding.elementId }),
        ...(e.customData?.kanban && { tipo: "kanban", kanban: e.customData.kanban }),
        ...(e.groupIds?.length && { grupo: e.groupIds.at(-1) }),
      };
    });
}

const cruza = (a, b, folga = 0) =>
  a.x + folga < b.x + b.width &&
  a.x + a.width - folga > b.x &&
  a.y + folga < b.y + b.height &&
  a.y + a.height - folga > b.y;
const contem = (a, b) =>
  a.x <= b.x && a.y <= b.y && a.x + a.width >= b.x + b.width && a.y + a.height >= b.y + b.height;
const rotuloCurto = (e, mapa) => {
  const interno = (e.boundElements ?? []).map((b) => b.type === "text" && mapa.get(b.id)).find(Boolean);
  const texto = e.text ?? interno?.text;
  return texto ? `"${texto.replace(/\s+/g, " ").slice(0, 30)}"` : e.id;
};
function setaAtravessa(seta, forma) {
  for (let i = 1; i < seta.points.length; i++)
    for (let t = 0; t <= 1; t += 0.05) {
      const x = seta.x + seta.points[i - 1][0] * (1 - t) + seta.points[i][0] * t;
      const y = seta.y + seta.points[i - 1][1] * (1 - t) + seta.points[i][1] * t;
      if (x > forma.x + 4 && x < forma.x + forma.width - 4 && y > forma.y + 4 && y < forma.y + forma.height - 4)
        return true;
    }
  return false;
}
const agrupar = (lista, chave) => {
  const grupos = new Map();
  for (const item of lista) grupos.set(chave(item), [...(grupos.get(chave(item)) ?? []), item]);
  return [...grupos.values()];
};

/** Problemas de leitura e sinais de composição mecânica entre os elementos tocados. */
export function revisar(elementos, tocados) {
  const mapa = new Map(elementos.map((e) => [e.id, e]));
  const mexidos = new Set(tocados);
  const visiveis = elementos.filter((e) => !e.isDeleted);
  const caixas = visiveis.filter((e) => ["rectangle", "ellipse", "diamond", "stickynote"].includes(e.type));
  const blocos = [...caixas, ...visiveis.filter((e) => e.type === "text" && !e.containerId)];
  const avisos = [];

  for (let i = 0; i < blocos.length; i++)
    for (let j = i + 1; j < blocos.length; j++) {
      const [a, b] = [blocos[i], blocos[j]];
      if (!mexidos.has(a.id) && !mexidos.has(b.id)) continue;
      if (cruza(a, b, 4) && !contem(a, b) && !contem(b, a))
        avisos.push(`${rotuloCurto(a, mapa)} e ${rotuloCurto(b, mapa)} estão sobrepostos.`);
    }
  for (const seta of visiveis.filter((e) => e.type === "arrow")) {
    const pontas = [seta.startBinding?.elementId, seta.endBinding?.elementId];
    const presas = pontas.map((id) => mapa.get(id)).filter(Boolean);
    for (const bloco of blocos) {
      if (pontas.includes(bloco.id) || presas.some((p) => contem(bloco, p))) continue;
      if (!mexidos.has(seta.id) && !mexidos.has(bloco.id)) continue;
      if (setaAtravessa(seta, bloco)) avisos.push(`Uma seta passa por cima de ${rotuloCurto(bloco, mapa)}.`);
    }
  }

  const novas = caixas.filter((e) => mexidos.has(e.id));
  if (novas.length >= 5) {
    const iguais = agrupar(novas, (e) => `${Math.round(e.width / 8)}x${Math.round(e.height / 8)}`);
    const maior = Math.max(...iguais.map((g) => g.length));
    if (maior / novas.length > 0.6)
      avisos.push(`Cara de IA: ${maior} de ${novas.length} caixas têm o mesmo tamanho. Dê mais peso ao que importa e solte o resto.`);
    const colunas = agrupar(novas, (e) => Math.round((e.x + e.width / 2) / 12)).filter((g) => g.length >= 3);
    const linhas = agrupar(novas, (e) => Math.round((e.y + e.height / 2) / 12)).filter((g) => g.length >= 3);
    if (colunas.length >= 2 || linhas.length >= 2)
      avisos.push("Cara de IA: as caixas formam uma grade. Quebre o alinhamento de algum bloco ou mude a estrutura.");
    const soltos = visiveis.filter((e) => mexidos.has(e.id) && e.type === "text" && !e.containerId);
    if (soltos.length < novas.length / 4)
      avisos.push("Cara de IA: quase todo texto está dentro de caixa. Deixe parte dele solta, como anotação.");
  }
  return avisos.slice(0, 15);
}
