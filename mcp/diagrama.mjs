import { AREA } from "./arrumado.mjs";
import { afastar, caixaDe, cruzam, encaixarPerto, envolver, equilibrar, lugarLivre, quebrar, rotear } from "./composicao.mjs";
import { corta, distribuir } from "./distribuir.mjs";
import { achar, ehMarca } from "./icones.mjs";
import { AZUL, ehDesenho, marcar } from "./identidade.mjs";

// Cada forma diz uma coisa: caixa é etapa, cilindro guarda, fila espera a vez, losango decide, rosto é gente.
const DESTAQUE = { cor: AZUL, fundo: "#dfe8ff", preenchimento: "solido" };
const CINZA = "#6e6e73";
const FORMAS = {
  sistema: { tipo: "retangulo", arredondado: true },
  pessoa: { tipo: "elipse", fator: Math.SQRT2 },
  banco: { tipo: "retangulo" },
  fila: { tipo: "retangulo", arredondado: true },
  externo: { tipo: "retangulo", arredondado: true },
  decisao: { tipo: "losango" },
  texto: { tipo: "texto" },
};
const NATIVA = { elipse: "ellipse", losango: "diamond", retangulo: "rectangle" };
export const TIPOS_DE_NO = Object.keys(FORMAS);

// Poucas peças: letra grande e ar dentro delas. Muitas: tudo encolhe junto, para ainda caber na tela.
const SOLTO = { letra: 24, manda: 40, seta: 18, nota: 20, area: 20, titulo: 72, apoio: 26, icone: 34, rosto: 116, aba: 32, fila: [184, 60], folga: [80, 56], folgaManda: [120, 88], folgaLosango: [44, 30], linha: 260 };
const DENSO = { letra: 20, manda: 30, seta: 16, nota: 18, area: 20, titulo: 56, apoio: 22, icone: 28, rosto: 84, aba: 24, fila: [150, 48], folga: [48, 36], folgaManda: [76, 56], folgaLosango: [30, 24], linha: 230 };
const CABE_SOLTO = 16;
const AREAS_SOLTO = 2;
const VAO = 12;
/** Gente comum, com cabelo que se reconhece de longe. */
const GENTE = ["rosto-caio", "rosto-maya", "rosto-gil", "rosto-duda", "rosto-tom", "rosto-june"];

/** "system-design-x" é nome de arquivo: na tela vira "System design x". */
const tituloDe = (nome) => {
  const limpo = /\s/.test(nome) ? nome : nome.replace(/[-_]+/g, " ").trim();
  return limpo.charAt(0).toUpperCase() + limpo.slice(1);
};
const areaDe = (membros) => {
  const c = envolver(membros);
  return { x: c.x - AREA.lado, y: c.y - AREA.cima, largura: c.largura + AREA.lado * 2, altura: c.altura + AREA.cima + AREA.baixo };
};
/** Cilindro em volta da caixa, que fica sem traço e guarda o nome. */
function cilindro({ x, y, largura, altura }, aba, estilo, fundo) {
  const meia = aba / 2;
  const arco = Array.from({ length: 13 }, (_, i) => {
    const t = (Math.PI * i) / 12;
    return [Math.round((x + largura / 2 - Math.cos(t) * (largura / 2)) * 10) / 10, Math.round((y + altura - meia + Math.sin(t) * meia) * 10) / 10];
  });
  const cheio = fundo && { fundo, preenchimento: "solido" };
  return [
    ...(fundo ? [{ tipo: "linha", pontos: [[x, y + meia], ...arco, [x + largura, y + meia], [x, y + meia]], ...estilo, cor: "transparent", ...cheio }] : []),
    { tipo: "linha", pontos: [[x, y + meia], ...arco, [x + largura, y + meia]], ...estilo },
    { tipo: "elipse", x, y, largura, altura: aba, ...estilo, ...cheio },
  ];
}
const divisorias = ({ x, y, largura }, altura, estilo) =>
  [0.27, 0.51, 0.75].map((f) => ({ tipo: "linha", pontos: [[Math.round(x + largura * f), y], [Math.round(x + largura * f), y + altura]], ...estilo }));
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
export async function diagramar(elementos, { nome, titulo, subtitulo, nos: pedidos, ligacoes = [], notas = [], direcao, x, y }, medir) {
  const conhecidos = new Set();
  for (const { id } of pedidos) {
    if (conhecidos.has(id)) throw new Error(`O nó "${id}" está repetido.`);
    conhecidos.add(id);
  }
  for (const id of [...ligacoes.flatMap((l) => [l.de, l.para]), ...notas.map((n) => n.perto_de)])
    if (!conhecidos.has(id)) throw new Error(`Não existe nó com id "${id}". Os ids são: ${[...conhecidos].join(", ")}.`);
  const laco = ligacoes.find((l) => l.de === l.para);
  if (laco) throw new Error(`"${laco.de}" está ligado a ele mesmo. Escreva isso como nota.`);

  const meus = elementos.filter((e) => !e.isDeleted && e.customData?.drawly?.diagrama === nome);
  const antigos = new Map(meus.filter((e) => e.customData.drawly.no).map((e) => [e.customData.drawly.no, e]));
  const T = pedidos.length <= CABE_SOLTO ? SOLTO : DENSO;
  const { nos, semArea } = escolherAreas(pedidos);
  const avisos = [];
  const semIcone = [];
  let pessoas = 0;
  const desenhos = nos.map((n) => {
    const velho = antigos.get(n.id);
    if (n.tipo === "pessoa" && (velho?.type ?? "image") === "image") {
      const antes = velho?.fileId;
      return { retrato: n.icone?.startsWith("rosto-") && ehDesenho(n.icone) ? n.icone : (antes ?? GENTE[pessoas++ % GENTE.length]) };
    }
    // Peça de um desenho antigo continua com a forma que tinha.
    const nova = !velho || velho.strokeColor === "transparent" || velho.customData.drawly.forma === n.tipo;
    const forma = nova && (n.tipo === "banco" || n.tipo === "fila") ? n.tipo : undefined;
    const icone = n.icone && (ehDesenho(n.icone) ? n.icone : achar(n.icone));
    if (n.icone && !icone) semIcone.push(n.icone);
    // Desenho genérico em toda caixa é enfeite: quem diz o que a peça é são a forma e o nome.
    return { forma, icone: icone && (ehDesenho(icone) || ehMarca(icone)) ? icone : undefined };
  });
  const letraDe = (n) => (n.destaque ? T.manda : n.tipo === "texto" ? T.nota : T.letra);
  const textos = nos.map((n) => ({ texto: equilibrar(n.texto, n.destaque ? T.linha * 1.5 : n.tipo === "decisao" ? T.linha * 0.7 : T.linha, letraDe(n)), tamanho_fonte: letraDe(n) }));
  const escritos = ligacoes.map((l) => l.texto && { texto: quebrar(l.texto, 170, T.seta), tamanho_fonte: T.seta });
  const comentarios = notas.map((n) => ({ texto: equilibrar(n.texto, 290, T.nota), tamanho_fonte: T.nota }));
  const cabeca = titulo ?? tituloDe(nome);
  const medidas = await medir([...textos, ...escritos.filter(Boolean), ...comentarios, { texto: cabeca, tamanho_fonte: T.titulo }, { texto: subtitulo ?? " ", tamanho_fonte: T.apoio }]);
  const [alturaTitulo, apoio] = [medidas.at(-2), medidas.at(-1)];
  let proxima = nos.length;
  const rotulos = escritos.map((e) => e && medidas[proxima++]);

  const medidasDasNotas = notas.map((_, i) => medidas[proxima + i]);

  const caixas = nos.map((n, i) => {
    const { tipo, fator = 1 } = FORMAS[n.tipo ?? "sistema"];
    const { retrato, icone, forma } = desenhos[i];
    const letras = medidas[i];
    const folga = n.destaque ? T.folgaManda : T.folga;
    const linha = { largura: letras.largura + (icone ? T.icone + VAO : 0), altura: Math.max(letras.altura, icone ? T.icone : 0) };
    const comum = { ...n, ...textos[i], retrato, icone, letras, linha, desenho: forma, forma: NATIVA[tipo] };
    // Rosto e fila levam o nome embaixo: a figura fala primeiro.
    if (retrato || forma === "fila") {
      const figura = retrato ? [T.rosto, T.rosto] : [Math.max(T.fila[0], Math.round(linha.largura)), T.fila[1] * (n.destaque ? 1.4 : 1)];
      return { ...comum, figura, forma: "rectangle", largura: Math.round(Math.max(figura[0], linha.largura)), altura: Math.round(figura[1] + 10 + linha.altura) };
    }
    if (n.tipo === "texto") return { ...comum, icone: undefined, largura: Math.round(letras.largura), altura: Math.round(letras.altura) };
    // No losango só cabe o que está no meio: metade da largura e metade da altura.
    if (n.tipo === "decisao") {
      const largura = Math.round(Math.max(linha.largura * 2 + 28 + T.folgaLosango[0], T.letra * 7));
      return { ...comum, largura, altura: Math.round(Math.max(linha.altura * 2 + 24 + T.folgaLosango[1], largura * 0.56)) };
    }
    return {
      ...comum,
      largura: Math.round((linha.largura + folga[0]) * fator),
      altura: Math.round((linha.altura + folga[1]) * fator + (forma === "banco" ? T.aba * 0.8 : 0)),
    };
  });
  const base = lugarLivre(elementos.filter((e) => !meus.includes(e)));
  const ladoALado = alturaTitulo.largura + apoio.largura < 1300;
  const altoTitulo = alturaTitulo.altura + (subtitulo && !ladoALado ? apoio.altura + 44 : 0) + 76;
  let caminhos = [];
  const lugarDaNota = [];
  if (!antigos.size) {
    const aMao = T === SOLTO;
    const soltas = aMao ? medidasDasNotas.map((m, i) => ({ ...m, id: `nota ${i}`, nota: true })) : [];
    const feito = distribuir(
      [...caixas, ...soltas],
      [...ligacoes.map((l, k) => ({ ...l, ...rotulos[k] })), ...soltas.map((n, i) => ({ de: n.id, para: notas[i].perto_de }))],
      direcao,
      { aMao },
    );
    const { lugares } = feito;
    const canto = envolver([...caixas, ...soltas].map((c) => ({ ...c, ...lugares.get(c.id) })));
    const margem = nos.some((n) => n.grupo) ? AREA.cima : 0;
    for (const c of caixas) {
      const l = lugares.get(c.id);
      c.x = Math.round((x ?? base.x) + l.x - canto.x + (margem ? AREA.lado : 0));
      c.y = Math.round((y ?? base.y) + altoTitulo + margem + l.y - canto.y);
    }
    const [ox, oy] = [caixas[0].x - lugares.get(caixas[0].id).x, caixas[0].y - lugares.get(caixas[0].id).y];
    // Comentário fica onde foi arrumado, a não ser que o arranjo tenha vindo das colunas.
    if (aMao && !feito.caminhos.length) for (const n of soltas) lugarDaNota.push({ x: lugares.get(n.id).x + ox, y: lugares.get(n.id).y + oy, largura: n.largura, altura: n.altura });
    caminhos = feito.caminhos.slice(0, ligacoes.length).map((pontos) => pontos.map(([px, py]) => [px + ox, py + oy]));
  } else {
    for (const c of caixas) {
      const velho = antigos.get(c.id);
      if (!velho) continue;
      const atual = caixaDe(velho);
      if (c.figura) {
        // O que tem lugar próprio é a figura; o nome segue embaixo dele.
        Object.assign(c, { x: atual.x + (atual.largura - c.largura) / 2, y: atual.y });
        continue;
      }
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
  const nomeDe = (id) => `nome:${id}`;
  // Seta que desce de uma pessoa sai de baixo do nome, sem riscar as letras.
  const pontaDe = (id, outro) => {
    const [a, b] = [caixas[indice.get(id)], caixas[indice.get(outro)]];
    if (!a.figura) return refDe(id);
    const [dx, dy] = [b.x + b.largura / 2 - a.x - a.largura / 2, b.y + b.altura / 2 - a.y - a.figura[1] / 2];
    return dy > 0 && dy * a.figura[0] > Math.abs(dx) * a.figura[1] ? nomeDe(id) : refDe(id);
  };
  const pontaDaNota = (id, lugar) => {
    const a = caixas[indice.get(id)];
    return a.figura && lugar.y > a.y + a.altura ? nomeDe(id) : refDe(id);
  };
  const rotas = rotear(caixas, ligacoes.map((l, i) => ({ de: indice.get(l.de), para: indice.get(l.para), rotulo: rotulos[i] })), T === SOLTO ? 0.05 : 0);
  const etiquetaDe = (i) => {
    if (!rotulos[i]) return null;
    const [mx, my] = rotas[i].meio ?? rotas[i].caminho[12];
    return { x: mx - rotulos[i].largura / 2, y: my - rotulos[i].altura / 2, ...rotulos[i] };
  };
  rotas.forEach((rota, i) => {
    const outras = rotas.flatMap((_, k) => (k === i ? [] : (etiquetaDe(k) ?? [])));
    desviar(rota, caminhos[i], caixas, [indice.get(ligacoes[i].de), indice.get(ligacoes[i].para)], rotulos[i], outras, rotas.filter((r) => r !== rota).map((r) => r.caminho));
  });
  const adicionar = [];
  const editar = [];
  const molduras = [];
  for (const grupo of new Set(nos.map((n) => n.grupo).filter(Boolean))) {
    const area = areaDe(caixas.filter((n) => n.grupo === grupo));
    molduras.push(area);
    adicionar.push(
      { tipo: "retangulo", ...area, cor: CINZA, tracado: "tracejado", espessura: 1, arredondado: true, atras: true, marca: marca({ area: grupo }) },
      { tipo: "texto", x: area.x + 20, y: area.y + 16, texto: grupo, tamanho_fonte: T.area, cor: CINZA, marca: marca({}) },
    );
  }
  for (const c of caixas) {
    const { fator: _, ...forma } = FORMAS[c.tipo ?? "sistema"];
    const velho = antigos.get(c.id);
    const grupo = c.figura || c.icone || c.desenho ? `junto:${c.id}` : undefined;
    const no = marca({ no: c.id, ...(c.desenho && { forma: c.desenho }) });
    const traco = { grupo, espessura: 2, cor: c.destaque ? AZUL : "#1e1e1e", marca: marca({}) };
    const logo = (x, y) => c.icone && adicionar.push({ tipo: "imagem", arquivo: ehDesenho(c.icone) ? c.icone : `icone-${c.icone}`, grupo, x, y, largura: T.icone, altura: T.icone, marca: marca({}) });
    // Figura e nome, ou caixa e logo, andam juntos quando a pessoa arrasta.
    if (c.figura) {
      const [largura, altura] = c.figura;
      const lugar = { x: c.x + (c.largura - largura) / 2, y: c.y, largura, altura };
      if (velho) editar.push({ id: velho.id, grupo });
      else if (c.retrato) adicionar.push({ tipo: "imagem", arquivo: c.retrato, ref: refDe(c.id), grupo, ...lugar, marca: no });
      else adicionar.push({ tipo: "retangulo", ref: refDe(c.id), ...lugar, ...traco, ...(c.destaque && DESTAQUE), marca: no });
      if (!c.retrato) adicionar.push(...divisorias(lugar, altura, traco));
      const inicio = c.x + (c.largura - c.linha.largura) / 2;
      const topo = c.y + altura + 10;
      logo(inicio, topo + (c.linha.altura - T.icone) / 2);
      // Texto centralizado se prende pelo meio.
      adicionar.push({ tipo: "texto", ref: nomeDe(c.id), grupo, x: inicio + c.linha.largura - c.letras.largura / 2, y: topo + (c.linha.altura - c.letras.altura) / 2, texto: c.texto, tamanho_fonte: c.tamanho_fonte, alinhamento: "centro", ...(c.destaque && { cor: AZUL }), marca: marca({}) });
      continue;
    }
    if (c.tipo === "texto") {
      if (velho) editar.push({ id: velho.id, texto: c.texto });
      else adicionar.push({ tipo: "texto", ref: refDe(c.id), x: c.x, y: c.y, texto: c.texto, tamanho_fonte: c.tamanho_fonte, marca: no });
      continue;
    }
    const recuo = c.icone ? (T.icone + VAO) / 2 : 0;
    const recuo_y = c.desenho === "banco" ? T.aba * 0.4 : 0;
    const { x, y, largura, altura, texto, tamanho_fonte } = c;
    // O fundo do cilindro principal entra antes do nome.
    if (c.desenho === "banco" && c.destaque) adicionar.push(...cilindro(c, T.aba, traco, DESTAQUE.fundo));
    if (velho) editar.push({ id: velho.id, largura, altura, texto, recuo, recuo_y, ...(grupo && { grupo }) });
    else
      adicionar.push({
        ...forma,
        ...(c.destaque && DESTAQUE),
        espessura: c.destaque ? 3 : 2,
        // Quem aparece é o cilindro; a caixa segura o nome e as setas.
        ...(c.desenho === "banco" && { cor: "transparent", fundo: "transparent", cor_letra: traco.cor }),
        ref: refDe(c.id),
        grupo,
        x, y, largura, altura, texto, tamanho_fonte, recuo, recuo_y,
        marca: no,
      });
    if (c.desenho === "banco" && !c.destaque) adicionar.push(...cilindro(c, T.aba, traco));
    // Depois da caixa, senão o fundo dela cobre o logo.
    logo(x + (largura - c.linha.largura) / 2, y + recuo_y + (altura - T.icone) / 2);
  }
  ligacoes.forEach((l, i) =>
    adicionar.push({
      tipo: "seta",
      de: pontaDe(l.de, l.para),
      para: pontaDe(l.para, l.de),
      ...(rotas[i].pontos ? { pontos: rotas[i].pontos } : { curva: rotas[i].curva }),
      ...(escritos[i] ?? {}),
      ...(l.tracejada && { tracado: "tracejado" }),
      // Ideia em volta de ideia não vai a lugar nenhum: é um fio, sem ponta.
      ...(direcao === "volta" && { ponta_fim: "nenhuma" }),
      marca: marca({}),
    }),
  );
  const etiquetas = rotas.flatMap((_, i) => etiquetaDe(i) ?? []);
  const ocupados = [...caixas, ...etiquetas, ...molduras.flatMap(bordas), ...lugarDaNota];
  notas.forEach((n, i) => {
    const alvo = caixas[indice.get(n.perto_de)];
    const lugar = lugarDaNota[i] ?? encaixarPerto(alvo, medidasDasNotas[i], ocupados, rotas.map((r) => r.caminho), 64);
    if (!lugarDaNota[i]) ocupados.push(lugar);
    const ref = `comentario:${i}`;
    // A letra é da mão que desenhou; a setinha azul diz de quem ela fala.
    adicionar.push(
      { tipo: "texto", ref, x: lugar.x, y: lugar.y, ...comentarios[i], marca: marca({}) },
      { tipo: "seta", de: ref, para: pontaDaNota(n.perto_de, lugar), curva: i % 2 ? -0.16 : 0.16, cor: AZUL, espessura: 2, marca: marca({}) },
    );
  });
  const tudo = envolver([...ocupados, ...molduras]);
  // Vai na frente: quem desenha à mão começa pelo título.
  const [tx, ty] = [tudo.x, tudo.y - altoTitulo];
  // O risco é a assinatura: passa embaixo da última palavra, não da frase toda.
  const ultima = cabeca.split(" ").at(-1);
  const risco = Math.min(300, Math.max(120, alturaTitulo.largura * (ultima.length / cabeca.length)));
  adicionar.unshift(
    { tipo: "texto", x: tx, y: ty, texto: cabeca, tamanho_fonte: T.titulo, marca: marca({}) },
    ...marcar({ marca: "sublinhado", x: tx + alturaTitulo.largura - risco, y: ty + alturaTitulo.altura - 8, largura: risco, altura: risco * 0.2, espessura: 6 }, nome).map((traco) => ({ ...traco, marca: marca({}) })),
    ...(subtitulo
      ? [{ tipo: "texto", ...(ladoALado ? { x: tx + alturaTitulo.largura + 48, y: ty + alturaTitulo.altura - apoio.altura - 14 } : { x: tx, y: ty + alturaTitulo.altura + 50 }), texto: subtitulo, tamanho_fonte: T.apoio, cor: CINZA, marca: marca({}) }]
      : []),
  );
  if (semIcone.length) avisos.push(`Sem logo com o nome: ${semIcone.join(", ")}. O diagrama ficou sem eles.`);
  if (semArea.length) avisos.push(`Áreas demais viram cerca: ficaram sem contorno ${semArea.join(", ")}.`);
  const ficam = new Set(caixas.map((c) => antigos.get(c.id)?.id));
  return {
    adicionar,
    editar,
    apagar: meus.filter((e) => !ficam.has(e.id) && !(e.type === "text" && e.containerId)).map((e) => e.id),
    arquivos: caixas.flatMap((c) => c.retrato ?? c.icone ?? []),
    relatorio: {
      nome,
      atualizado: antigos.size > 0,
      novos: caixas.filter((c) => !antigos.has(c.id)).map((c) => c.id),
      removidos: [...antigos.keys()].filter((id) => !conhecidos.has(id)),
      ...(avisos.length && { avisos }),
      setas_que_atravessam: ligacoes.filter((_, i) => rotas[i].atravessa).map((l) => `${l.de} → ${l.para}`),
    },
  };
}

/** Com poucas peças, só as áreas que contam algo: a da peça principal e a maior das outras. */
function escolherAreas(pedidos) {
  if (pedidos.length > CABE_SOLTO) return { nos: pedidos, semArea: [] };
  const grupos = [...Map.groupBy(pedidos.filter((n) => n.grupo), (n) => n.grupo)]
    .map(([nome, membros]) => ({ nome, vale: membros.length < 2 ? -1 : membros.length + (membros.some((n) => n.destaque) ? 100 : 0) }))
    .sort((a, b) => b.vale - a.vale);
  const ficam = new Set(grupos.filter((g) => g.vale > 0).slice(0, AREAS_SOLTO).map((g) => g.nome));
  return {
    nos: pedidos.map((n) => (n.grupo && !ficam.has(n.grupo) ? { ...n, grupo: undefined } : n)),
    semArea: grupos.filter((g) => g.vale > 0 && !ficam.has(g.nome)).map((g) => g.nome),
  };
}

/** Pontos a distâncias iguais ao longo do caminho, com as duas pontas. */
function percorrer(pontos, partes) {
  const trechos = pontos.slice(1).map((p, i) => Math.hypot(p[0] - pontos[i][0], p[1] - pontos[i][1]));
  const total = trechos.reduce((a, b) => a + b, 0);
  return Array.from({ length: partes + 1 }, (_, k) => {
    let falta = (total * k) / partes;
    let i = 0;
    while (i < trechos.length - 1 && falta > trechos[i]) falta -= trechos[i++];
    const t = trechos[i] ? falta / trechos[i] : 0;
    return [0, 1].map((e) => pontos[i][e] + (pontos[i + 1][e] - pontos[i][e]) * t);
  });
}

/** Seta que passaria por cima de um nó, ou daria uma volta enorme, segue o caminho calculado entre eles. */
function desviar(rota, caminho, caixas, pontas, rotulo, etiquetas, setas) {
  if (!caminho || caminho.length < 3 || (!rota.atravessa && Math.abs(rota.curva) < 0.28)) return;
  const inicio = [caixas[pontas[0]].x + caixas[pontas[0]].largura / 2, caixas[pontas[0]].y + caixas[pontas[0]].altura / 2];
  const fim = [caixas[pontas[1]].x + caixas[pontas[1]].largura / 2, caixas[pontas[1]].y + caixas[pontas[1]].altura / 2];
  const livre = (pontos) => pontos.every((p, i) => !i || caixas.every((c, k) => pontas.includes(k) || !corta(pontos[i - 1], p, c, 4)));
  // Menos pontos, curva mais bonita: só ficam os que fazem falta.
  let meio = caminho.slice(1, -1);
  if (!livre([inicio, ...meio, fim])) return;
  for (let i = 0; i < meio.length && meio.length > 1; ) {
    const sem = meio.toSpliced(i, 1);
    if (livre([inicio, ...sem, fim])) meio = sem;
    else i++;
  }
  // O nome da seta fica no meio dela: um passo para o lado evita que caia em cima de outro.
  const vao = Math.hypot(fim[0] - inicio[0], fim[1] - inicio[1]) || 1;
  const normal = [(inicio[1] - fim[1]) / vao, (fim[0] - inicio[0]) / vao];
  const meioDe = (p) => percorrer(p, 2)[1];
  const pesoDe = (p) => {
    const [mx, my] = meioDe(p);
    const e = { x: mx - rotulo.largura / 2, y: my - rotulo.altura / 2, ...rotulo };
    return (
      etiquetas.filter((o) => cruzam(e, o, 12)).length * 10 +
      caixas.filter((c) => cruzam(e, c, 4)).length * 10 +
      setas.filter((s) => s.some((q, k) => k && corta(s[k - 1], q, e, 4))).length * 6
    );
  };
  if (rotulo) {
    let melhor;
    for (const passo of [0, 40, -40, 80, -80, 130, -130, 180, -180])
      for (const avanco of [0, 80, -80, 160, -160, 240, -240]) {
        const lado = meio.map((p) => [p[0] + normal[0] * passo + normal[1] * avanco, p[1] + normal[1] * passo - normal[0] * avanco]);
        const pontos = [inicio, ...lado, fim];
        if (!livre(pontos)) continue;
        const peso = pesoDe(pontos) + (Math.abs(passo) + Math.abs(avanco)) / 100;
        if (!melhor || peso < melhor.peso) melhor = { peso, lado };
      }
    if (melhor) meio = melhor.lado;
  }
  const todos = [inicio, ...meio, fim];
  rota.meio = meioDe(todos);
  rota.caminho = percorrer(todos, 24);
  rota.pontos = meio.map((p) => p.map(Math.round));
  rota.atravessa = false;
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
