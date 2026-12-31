import { afastar, caixaDe, cruzam, encaixarPerto, envolver, lugarLivre, quebrar, rotear } from "./composicao.mjs";
import { corta, distribuir } from "./distribuir.mjs";
import { achar } from "./icones.mjs";
import { AZUL, ehDesenho, marcar } from "./identidade.mjs";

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

const ICONE = 28;
const ROSTO = 84;
const VAO = 10;
/** Gente comum, com cabelo que se reconhece de longe. */
const GENTE = ["rosto-nina", "rosto-teo", "rosto-maya", "rosto-caio", "rosto-june", "rosto-davi"];

/** "system-design-x" é nome de arquivo: na tela vira "System design x". */
const tituloDe = (nome) => {
  const limpo = /\s/.test(nome) ? nome : nome.replace(/[-_]+/g, " ").trim();
  return limpo.charAt(0).toUpperCase() + limpo.slice(1);
};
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
  const semIcone = [];
  let pessoas = 0;
  const desenhos = nos.map((n) => {
    const pessoa = n.tipo === "pessoa" && (antigos.get(n.id)?.type ?? "image") === "image";
    if (pessoa) {
      const antes = antigos.get(n.id)?.fileId;
      return { retrato: n.icone?.startsWith("rosto-") && ehDesenho(n.icone) ? n.icone : (antes ?? GENTE[pessoas++ % GENTE.length]) };
    }
    if (!n.icone) return {};
    const icone = ehDesenho(n.icone) ? n.icone : achar(n.icone);
    if (!icone) semIcone.push(n.icone);
    return { icone };
  });
  const textos = nos.map((n) => ({ texto: quebrar(n.texto, 230, 20), tamanho_fonte: n.destaque ? 28 : 20 }));
  const escritos = ligacoes.map((l) => l.texto && { texto: quebrar(l.texto, 170, 16), tamanho_fonte: 16 });
  const medidas = await medir([
    ...textos,
    ...escritos.filter(Boolean),
    ...notas.map((n) => ({ texto: quebrar(n.texto, 260, 18), tamanho_fonte: 18 })),
    { texto: titulo ?? tituloDe(nome), tamanho_fonte: 48 },
  ]);
  let proxima = nos.length;
  const rotulos = escritos.map((e) => e && medidas[proxima++]);

  const caixas = nos.map((n, i) => {
    const forma = FORMAS[n.tipo ?? "sistema"];
    const fator = forma.fator ?? 1;
    const { retrato, icone } = desenhos[i];
    if (retrato)
      return { ...n, ...textos[i], retrato, icone: undefined, letras: medidas[i], forma: "rectangle", largura: Math.round(Math.max(ROSTO, medidas[i].largura)), altura: Math.round(ROSTO + 8 + medidas[i].altura) };
    if (icone)
      return {
        ...n,
        ...textos[i],
        icone,
        letras: medidas[i],
        forma: NATIVA[forma.tipo],
        largura: Math.round((medidas[i].largura + ICONE + VAO + forma.folga[0]) * fator),
        altura: Math.round((Math.max(medidas[i].altura, ICONE) + forma.folga[1]) * fator),
      };
    return {
      ...n,
      ...textos[i],
      icone: undefined,
      forma: NATIVA[forma.tipo],
      largura: Math.round((medidas[i].largura + forma.folga[0]) * fator),
      altura: Math.round((medidas[i].altura + forma.folga[1]) * fator),
    };
  });
  const base = lugarLivre(elementos.filter((e) => !meus.includes(e)));
  const altoTitulo = medidas.at(-1).altura + 60;
  let caminhos = [];
  if (!antigos.size) {
    const feito = distribuir(caixas, ligacoes.map((l, k) => ({ ...l, ...rotulos[k] })), direcao);
    const { lugares } = feito;
    const canto = envolver(caixas.map((c) => ({ ...c, ...lugares.get(c.id) })));
    const margem = nos.some((n) => n.grupo) ? 70 : 0;
    for (const c of caixas) {
      const l = lugares.get(c.id);
      c.x = Math.round((x ?? base.x) + l.x - canto.x + (margem ? 28 : 0));
      c.y = Math.round((y ?? base.y) + altoTitulo + margem + l.y - canto.y);
    }
    const [ox, oy] = [caixas[0].x - lugares.get(caixas[0].id).x, caixas[0].y - lugares.get(caixas[0].id).y];
    caminhos = feito.caminhos.map((pontos) => pontos.map(([px, py]) => [px + ox, py + oy]));
  } else {
    for (const c of caixas) {
      const velho = antigos.get(c.id);
      if (!velho) continue;
      const atual = caixaDe(velho);
      if (c.retrato) {
        // O que tem lugar próprio é o rosto; o nome segue embaixo dele.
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
    if (!a.retrato) return refDe(id);
    const [dx, dy] = [b.x + b.largura / 2 - a.x - a.largura / 2, b.y + b.altura / 2 - a.y - a.altura / 2];
    return dy > 0 && dy * a.largura > Math.abs(dx) * a.altura ? nomeDe(id) : refDe(id);
  };
  const rotas = rotear(caixas, ligacoes.map((l, i) => ({ de: indice.get(l.de), para: indice.get(l.para), rotulo: rotulos[i] })));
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
      { tipo: "retangulo", ...area, cor: "#adb5bd", tracado: "tracejado", espessura: 1, arredondado: true, atras: true, marca: marca({ area: grupo }) },
      { tipo: "texto", x: area.x + 16, y: area.y + 12, texto: grupo, tamanho_fonte: 20, cor: "#868e96", marca: marca({}) },
    );
  }
  for (const c of caixas) {
    const { fator: _, folga: __, ...forma } = FORMAS[c.tipo ?? "sistema"];
    const velho = antigos.get(c.id);
    // Rosto e nome, ou caixa e ícone, andam juntos quando a pessoa arrasta.
    const grupo = c.retrato || c.icone ? `junto:${c.id}` : undefined;
    if (c.retrato) {
      if (velho) editar.push({ id: velho.id, grupo });
      else
        adicionar.push({ tipo: "imagem", arquivo: c.retrato, ref: refDe(c.id), grupo, x: c.x + (c.largura - ROSTO) / 2, y: c.y, largura: ROSTO, altura: ROSTO, marca: marca({ no: c.id }) });
      // Texto centralizado se prende pelo meio.
      adicionar.push({ tipo: "texto", ref: nomeDe(c.id), grupo, x: c.x + c.largura / 2, y: c.y + ROSTO + 8, texto: c.texto, tamanho_fonte: c.tamanho_fonte, alinhamento: "centro", marca: marca({}) });
      continue;
    }
    if (velho) {
      const { largura, altura, texto } = c;
      editar.push({ id: velho.id, largura, altura, texto, ...(c.icone && { grupo, recuo: (ICONE + VAO) / 2 }) });
    } else {
      adicionar.push({
        ...forma,
        ...(c.destaque && DESTAQUE),
        ref: refDe(c.id),
        grupo,
        x: c.x,
        y: c.y,
        largura: c.largura,
        altura: c.altura,
        texto: c.texto,
        tamanho_fonte: c.tamanho_fonte,
        ...(c.icone && { recuo: (ICONE + VAO) / 2 }),
        marca: marca({ no: c.id }),
      });
    }
    // Depois da caixa, senão o fundo dela cobre o ícone.
    if (c.icone) {
      const bloco = c.letras.largura + ICONE + VAO;
      adicionar.push({ tipo: "imagem", arquivo: ehDesenho(c.icone) ? c.icone : `icone-${c.icone}`, grupo, x: c.x + (c.largura - bloco) / 2, y: c.y + (c.altura - ICONE) / 2, largura: ICONE, altura: ICONE, marca: marca({}) });
    }
  }
  ligacoes.forEach((l, i) =>
    adicionar.push({
      tipo: "seta",
      de: pontaDe(l.de, l.para),
      para: pontaDe(l.para, l.de),
      ...(rotas[i].pontos ? { pontos: rotas[i].pontos } : { curva: rotas[i].curva }),
      ...(escritos[i] ?? {}),
      ...(l.tracejada && { tracado: "tracejado" }),
      marca: marca({}),
    }),
  );
  const etiquetas = rotas.flatMap((_, i) => etiquetaDe(i) ?? []);
  const ocupados = [...caixas, ...etiquetas, ...molduras.flatMap(bordas)];
  notas.forEach((n) => {
    const medida = medidas[proxima++];
    const lugar = encaixarPerto(caixas[indice.get(n.perto_de)], medida, ocupados, rotas.map((r) => r.caminho));
    ocupados.push(lugar);
    adicionar.push({ tipo: "texto", x: lugar.x, y: lugar.y, texto: quebrar(n.texto, 260, 18), tamanho_fonte: 18, cor: "#868e96", marca: marca({}) });
  });
  const tudo = envolver([...ocupados, ...molduras]);
  // Vai na frente: quem desenha à mão começa pelo título.
  adicionar.unshift({
    tipo: "texto",
    x: tudo.x,
    y: tudo.y - altoTitulo,
    texto: titulo ?? tituloDe(nome),
    tamanho_fonte: 48,
    marca: marca({}),
  }, ...marcar({ marca: "sublinhado", x: tudo.x + 4, y: tudo.y - altoTitulo + medidas.at(-1).altura + 4, largura: Math.min(220, medidas.at(-1).largura * 0.6) }, nome).map((traco) => ({ ...traco, marca: marca({}) })));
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
      ...(semIcone.length && { avisos: [`Sem ícone com o nome: ${semIcone.join(", ")}. O diagrama ficou sem eles.`] }),
      setas_que_atravessam: ligacoes.filter((_, i) => rotas[i].atravessa).map((l) => `${l.de} → ${l.para}`),
    },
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
