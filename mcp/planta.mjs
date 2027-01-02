import { cruzam, encaixarPerto, envolver } from "./composicao.mjs";
import { AZUL, AZUL_CLARO, cabecalho, TINTA } from "./folha.mjs";

const PAREDE = 0.12;
const CINZA = "#48484a";
// Largura, profundidade e altura usuais, em metros.
const MOVEIS = {
  mesa: [1.4, 0.7, 0.75], mesa_redonda: [1.1, 1.1, 0.75], cadeira: [0.6, 0.6, 1], sofa: [2, 0.9, 0.85],
  poltrona: [0.85, 0.85, 0.9], cama_solteiro: [0.88, 1.88, 0.5], cama_casal: [1.38, 1.88, 0.5], criado_mudo: [0.45, 0.4, 0.55],
  armario: [1.6, 0.6, 2.2], estante: [1, 0.35, 1.8], tapete: [2, 1.4, 0], vaso_planta: [0.45, 0.45, 1],
  tv: [1.2, 0.12, 0.7], monitor: [0.8, 0.22, 0.5], notebook: [0.36, 0.25, 0.25], geladeira: [0.7, 0.7, 1.8],
  fogao: [0.6, 0.6, 0.9], bancada: [1.8, 0.6, 0.9], pia: [0.6, 0.5, 0.9], vaso_sanitario: [0.4, 0.65, 0.8],
  chuveiro: [0.9, 0.9, 0], outro: [0.8, 0.5, 0.8],
};
export const TIPOS_DE_MOVEL = Object.keys(MOVEIS);
const CHAO = new Set(["tapete"]);
const EM_CIMA = new Set(["tv", "monitor", "notebook"]);
const PUXAVEL = new Set(["cadeira"]);
const MESAS = new Set(["mesa", "mesa_redonda", "bancada"]);
const GIRO = { cima: 0, direita: 90, baixo: 180, esquerda: 270 };

const girar = ([x, y], graus) => {
  const a = (graus * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};
const metros = (v) => `${v.toFixed(2).replace(".", ",")} m`;

/** Quanto dois polígonos convexos se invadem, em metros (0 se não se tocam). */
function invasao(a, b) {
  let menor = Infinity;
  for (const poligono of [a, b])
    for (let i = 0; i < poligono.length; i++) {
      const [p, q] = [poligono[i], poligono[(i + 1) % poligono.length]];
      const tamanho = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (tamanho < 1e-6) continue;
      const eixo = [(q[1] - p[1]) / tamanho, (p[0] - q[0]) / tamanho];
      const faixa = (pts) => {
        const v = pts.map((t) => t[0] * eixo[0] + t[1] * eixo[1]);
        return [Math.min(...v), Math.max(...v)];
      };
      const [[a1, a2], [b1, b2]] = [faixa(a), faixa(b)];
      menor = Math.min(menor, a2 - b1, b2 - a1);
      if (menor <= 0) return 0;
    }
  return menor;
}
function distancia([x, y], poligono) {
  let dentro = true;
  let menor = Infinity;
  let sinal = 0;
  poligono.forEach(([ax, ay], i) => {
    const [bx, by] = poligono[(i + 1) % poligono.length];
    const [dx, dy] = [bx - ax, by - ay];
    const lado = Math.sign(dx * (y - ay) - dy * (x - ax));
    if (lado && sinal && lado !== sinal) dentro = false;
    sinal ||= lado;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    menor = Math.min(menor, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  });
  return dentro ? 0 : menor;
}

/** Traços de cada móvel em coordenadas próprias, com as costas em y=0. */
function simbolo(tipo, w, d) {
  const ret = (x, y, l, a) => [[x, y], [x + l, y], [x + l, y + a], [x, y + a], [x, y]];
  const oval = (cx, cy, rx, ry) =>
    Array.from({ length: 25 }, (_, i) => [cx + rx * Math.cos((i * Math.PI) / 12), cy + ry * Math.sin((i * Math.PI) / 12)]);
  const corpo = ret(0, 0, w, d);
  const b = Math.min(0.18, d * 0.25);
  const desenhos = {
    mesa_redonda: [oval(w / 2, d / 2, w / 2, d / 2)],
    cadeira: [ret(w * 0.08, d * 0.16, w * 0.84, d * 0.8), ret(0, 0, w, d * 0.18)],
    sofa: [corpo, ret(0, 0, w, b), ret(0, b, b * 0.8, d - b), ret(w - b * 0.8, b, b * 0.8, d - b), [[w / 2, b], [w / 2, d]]],
    poltrona: [corpo, ret(0, 0, w, b), ret(0, b, b * 0.8, d - b), ret(w - b * 0.8, b, b * 0.8, d - b)],
    cama_solteiro: [corpo, ret(w * 0.15, 0.08, w * 0.7, 0.35), [[0, d * 0.34], [w, d * 0.34]]],
    cama_casal: [corpo, ret(w * 0.07, 0.08, w * 0.4, 0.35), ret(w * 0.53, 0.08, w * 0.4, 0.35), [[0, d * 0.34], [w, d * 0.34]]],
    armario: [corpo, [[w / 2, 0], [w / 2, d]], [[w / 2 - 0.05, d * 0.8], [w / 2 - 0.05, d * 0.95]], [[w / 2 + 0.05, d * 0.8], [w / 2 + 0.05, d * 0.95]]],
    estante: [corpo, [[w / 3, 0], [w / 3, d]], [[(2 * w) / 3, 0], [(2 * w) / 3, d]]],
    tapete: [corpo, ret(0.08, 0.08, w - 0.16, d - 0.16)],
    vaso_planta: [
      oval(w / 2, d / 2, w * 0.22, d * 0.22),
      ...[0, 1, 2, 3, 4, 5].map((i) => {
        const [x, y] = girar([1, 0], i * 60 + 10);
        const [px, py] = [-y * w * 0.1, x * w * 0.1];
        return [
          [w / 2 + x * w * 0.12, d / 2 + y * w * 0.12],
          [w / 2 + x * w * 0.32 + px, d / 2 + y * w * 0.32 + py],
          [w / 2 + x * w * 0.5, d / 2 + y * w * 0.5],
          [w / 2 + x * w * 0.32 - px, d / 2 + y * w * 0.32 - py],
          [w / 2 + x * w * 0.12, d / 2 + y * w * 0.12],
        ];
      }),
    ],
    notebook: [corpo, [[0, d * 0.35], [w, d * 0.35]]],
    geladeira: [corpo, [[0, d * 0.88], [w, d * 0.88]]],
    fogao: [corpo, ...[[0.28, 0.3], [0.72, 0.3], [0.28, 0.7], [0.72, 0.7]].map(([x, y]) => oval(w * x, d * y, w * 0.14, w * 0.14))],
    pia: [corpo, oval(w / 2, d * 0.55, w * 0.34, d * 0.3)],
    vaso_sanitario: [ret(0, 0, w, d * 0.28), oval(w / 2, d * 0.63, w * 0.42, d * 0.37)],
    chuveiro: [corpo, [[0, 0], [w, d]], [[w, 0], [0, d]], oval(w / 2, d / 2, 0.06, 0.06)],
  };
  return desenhos[tipo] ?? [corpo];
}

function lado(comodo, parede) {
  const { x, y, largura: w, profundidade: p } = comodo;
  return {
    cima: { inicio: [x, y], rumo: [1, 0], dentro: [0, 1], extensao: w },
    baixo: { inicio: [x, y + p], rumo: [1, 0], dentro: [0, -1], extensao: w },
    esquerda: { inicio: [x, y], rumo: [0, 1], dentro: [1, 0], extensao: p },
    direita: { inicio: [x + w, y], rumo: [0, 1], dentro: [-1, 0], extensao: p },
  }[parede];
}
const andar = ([x, y], [dx, dy], quanto) => [x + dx * quanto, y + dy * quanto];

function situarMovel(m, i, comodo) {
  const [w0, d0, h0] = MOVEIS[m.tipo];
  const [w, d, h] = [m.largura ?? w0, m.profundidade ?? d0, m.altura ?? h0];
  const nome = m.nome ?? `${m.tipo.replaceAll("_", " ")} ${i + 1}`;
  let angulo = m.angulo ?? 0;
  let centro;
  if (m.encostado) {
    angulo = GIRO[m.encostado];
    const parede = lado(comodo, m.encostado);
    const aoLongo = (m.posicao ?? (parede.extensao - w) / 2) + w / 2;
    centro = andar(andar(parede.inicio, parede.rumo, aoLongo), parede.dentro, d / 2 + (m.afastado ?? 0));
  } else {
    if (m.x === undefined || m.y === undefined) throw new Error(`Informe "encostado" ou "x" e "y" para ${nome}.`);
    const deitado = Math.abs(Math.round(angulo / 90)) % 2 === 1 && angulo % 90 === 0;
    centro = [comodo.x + m.x + (deitado ? d : w) / 2, comodo.y + m.y + (deitado ? w : d) / 2];
  }
  const levar = ([x, y]) => {
    const [a, b] = girar([x - w / 2, y - d / 2], angulo);
    return [centro[0] + a, centro[1] + b];
  };
  return { ...m, nome, nomeado: Boolean(m.nome), w, d, h, angulo, centro, levar, comodo, poligono: [[0, 0], [w, 0], [w, d], [0, d]].map(levar) };
}
function situarPorta(p, i, comodo) {
  const parede = lado(comodo, p.parede);
  const largura = p.largura ?? 0.8;
  const [a, b] = [andar(parede.inicio, parede.rumo, p.posicao), andar(parede.inicio, parede.rumo, p.posicao + largura)];
  const [eixo, ponta] = p.dobradica === "fim" ? [b, a] : [a, b];
  const normal = p.abre === "fora" ? parede.dentro.map((v) => -v) : parede.dentro;
  const fechada = [(ponta[0] - eixo[0]) / largura, (ponta[1] - eixo[1]) / largura];
  const arco = Array.from({ length: 13 }, (_, k) => {
    const t = (k * Math.PI) / 24;
    return [0, 1].map((e) => eixo[e] + largura * (fechada[e] * Math.cos(t) + normal[e] * Math.sin(t)));
  });
  return { ...p, nome: `porta ${i + 1} (${comodo.nome})`, comodo, largura, parede, a, b, eixo, arco, folha: [eixo, ...arco] };
}

/** Dá para andar da porta até cada móvel com 50 cm de passagem? */
function inalcancaveis(comodo, portas, moveis) {
  const passo = 0.05;
  const [nx, ny] = [Math.floor(comodo.largura / passo), Math.floor(comodo.profundidade / passo)];
  const fixos = moveis.filter((m) => !CHAO.has(m.tipo) && !EM_CIMA.has(m.tipo) && !PUXAVEL.has(m.tipo) && m.h > 0);
  const ponto = (i) => [comodo.x + ((i % nx) + 0.5) * passo, comodo.y + (Math.floor(i / nx) + 0.5) * passo];
  const livre = new Uint8Array(nx * ny);
  for (let i = 0; i < livre.length; i++) {
    const [x, y] = ponto(i);
    const parede = Math.min(x - comodo.x, y - comodo.y, comodo.x + comodo.largura - x, comodo.y + comodo.profundidade - y);
    livre[i] = parede >= 0.25 && fixos.every((m) => distancia([x, y], m.poligono) >= 0.25);
  }
  const visto = new Uint8Array(livre.length);
  const fila = [];
  const bloqueadas = [];
  for (const porta of portas) {
    const meio = [(porta.a[0] + porta.b[0]) / 2, (porta.a[1] + porta.b[1]) / 2];
    const perto = [];
    for (let i = 0; i < livre.length; i++) {
      const [x, y] = ponto(i);
      if (livre[i] && Math.hypot(x - meio[0], y - meio[1]) < 0.45) perto.push(i);
    }
    if (!perto.length) bloqueadas.push(porta.nome);
    for (const i of perto) if (!visto[i]) (visto[i] = 1), fila.push(i);
  }
  for (let k = 0; k < fila.length; k++) {
    const i = fila[k];
    for (const j of [i % nx ? i - 1 : -1, i % nx < nx - 1 ? i + 1 : -1, i - nx, i + nx])
      if (j >= 0 && j < livre.length && livre[j] && !visto[j]) (visto[j] = 1), fila.push(j);
  }
  const alcance = fila.map(ponto);
  return { bloqueadas, longe: fixos.filter((m) => !alcance.some((p) => distancia(p, m.poligono) < 0.45)).map((m) => m.nome) };
}

function conferir(comodos, portas, janelas, moveis) {
  const problemas = [];
  const avisos = [];
  const caixa = (c) => ({ x: c.x, y: c.y, largura: c.largura, altura: c.profundidade });
  comodos.forEach((a, i) =>
    comodos.slice(i + 1).forEach((b) => cruzam(caixa(a), caixa(b), -0.02) && problemas.push(`${a.nome} e ${b.nome} ocupam o mesmo espaço.`)),
  );
  for (const v of [...portas, ...janelas])
    if (v.posicao < 0 || v.posicao + v.largura > v.parede.extensao + 0.01)
      problemas.push(`${v.nome}: não cabe na parede, que tem ${metros(v.parede.extensao)}.`);
  for (const m of moveis) {
    const c = m.comodo;
    const fora = Math.max(
      ...m.poligono.flatMap(([x, y]) => [c.x - x, c.y - y, x - c.x - c.largura, y - c.y - c.profundidade]),
    );
    if (fora > 0.01) problemas.push(`${m.nome} passa ${metros(fora)} da parede de ${c.nome}.`);
  }
  const solidos = moveis.filter((m) => !CHAO.has(m.tipo) && !EM_CIMA.has(m.tipo));
  solidos.forEach((a, i) =>
    solidos.slice(i + 1).forEach((b) => {
      const encaixa = (PUXAVEL.has(a.tipo) && MESAS.has(b.tipo)) || (PUXAVEL.has(b.tipo) && MESAS.has(a.tipo));
      const quanto = invasao(a.poligono, b.poligono);
      if (quanto > (encaixa ? 0.45 : 0.02)) problemas.push(`${a.nome} e ${b.nome} se batem: afaste ${metros(quanto)}.`);
    }),
  );
  for (const porta of portas)
    for (const m of solidos) if (invasao(porta.folha, m.poligono) > 0.02) problemas.push(`${porta.nome} bate em ${m.nome} ao abrir.`);
  portas.forEach((a, i) =>
    portas.slice(i + 1).forEach((b) => invasao(a.folha, b.folha) > 0.05 && avisos.push(`${a.nome} e ${b.nome} se batem se abrirem juntas.`)),
  );
  for (const c of comodos) {
    // Uma porta na parede comum serve aos dois cômodos.
    const minhas = portas.filter((p) =>
      [p.a, p.b].every(([x, y]) => x > c.x - 0.02 && x < c.x + c.largura + 0.02 && y > c.y - 0.02 && y < c.y + c.profundidade + 0.02),
    );
    const daqui = moveis.filter((m) => m.comodo === c);
    if (!minhas.length) {
      avisos.push(`${c.nome} está sem porta; não deu para conferir a circulação.`);
      continue;
    }
    const { bloqueadas, longe } = inalcancaveis(c, minhas, daqui);
    problemas.push(...bloqueadas.map((n) => `${n} está bloqueada em ${c.nome}.`));
    if (!bloqueadas.length) problemas.push(...longe.map((n) => `Não dá para chegar em ${n}: falta passagem de 50 cm.`));
    const vao = Math.max(...minhas.map((p) => p.largura)) - 0.03;
    for (const m of daqui) {
      const [menor, medio] = [m.w, m.d, m.h].sort((p, q) => p - q);
      if (!CHAO.has(m.tipo) && (menor > vao || medio > 2.05))
        avisos.push(`${m.nome} não passa montado pela porta de ${metros(vao + 0.03)}: precisa entrar desmontado.`);
    }
  }
  for (const j of janelas)
    for (const m of solidos)
      if (m.h > 1.2 && invasao(j.faixa, m.poligono) > 0.02) avisos.push(`${m.nome} tampa parte da ${j.nome}.`);
  return { problemas, avisos };
}

/** Paredes comuns viram uma só, já com os vãos de portas e janelas. */
function paredes(comodos, vaos) {
  const linhas = new Map();
  for (const c of comodos)
    for (const nome of Object.keys(GIRO)) {
      const { inicio, rumo, extensao } = lado(c, nome);
      const deitada = rumo[0] === 1;
      const fixo = inicio[deitada ? 1 : 0];
      const chave = `${deitada}:${fixo.toFixed(3)}`;
      if (!linhas.has(chave)) linhas.set(chave, { deitada, fixo, trechos: [] });
      const comeco = inicio[deitada ? 0 : 1];
      linhas.get(chave).trechos.push([comeco, comeco + extensao]);
    }
  const saida = [];
  for (const { deitada, fixo, trechos } of linhas.values()) {
    trechos.sort((a, b) => a[0] - b[0]);
    let unidos = [];
    for (const [a, b] of trechos) {
      if (unidos.length && a <= unidos.at(-1)[1] + 0.001) unidos.at(-1)[1] = Math.max(unidos.at(-1)[1], b);
      else unidos.push([a, b]);
    }
    for (const v of vaos) {
      const [k, outro] = deitada ? [0, 1] : [1, 0];
      if (Math.abs(v.a[outro] - fixo) > 0.001 || Math.abs(v.b[outro] - fixo) > 0.001) continue;
      const [ini, fim] = [Math.min(v.a[k], v.b[k]), Math.max(v.a[k], v.b[k])];
      unidos = unidos.flatMap(([a, b]) => (fim <= a || ini >= b ? [[a, b]] : [[a, ini], [fim, b]].filter(([p, q]) => q - p > 0.01)));
    }
    for (const [a, b] of unidos) saida.push(deitada ? [[a, fixo], [b, fixo]] : [[fixo, a], [fixo, b]]);
  }
  return saida;
}

export async function desenharPlanta(elementos, { titulo, subtitulo, comodos, portas = [], janelas = [], moveis = [], pixels_por_metro: E = 120, x, y }, medir) {
  const porNome = new Map(comodos.map((c) => [c.nome, { ...c, x: c.x ?? 0, y: c.y ?? 0 }]));
  if (porNome.size < comodos.length) throw new Error("Há cômodos com o mesmo nome.");
  const achar = (nome) => {
    if (!nome && porNome.size === 1) return [...porNome.values()][0];
    if (!porNome.has(nome)) throw new Error(`Não existe o cômodo "${nome}". Os cômodos são: ${[...porNome.keys()].join(", ")}.`);
    return porNome.get(nome);
  };
  const salas = [...porNome.values()];
  const portasProntas = portas.map((p, i) => situarPorta(p, i, achar(p.comodo)));
  const janelasProntas = janelas.map((j, i) => {
    const comodo = achar(j.comodo);
    const parede = lado(comodo, j.parede);
    const largura = j.largura ?? 1.2;
    const [a, b] = [andar(parede.inicio, parede.rumo, j.posicao), andar(parede.inicio, parede.rumo, j.posicao + largura)];
    return {
      ...j, largura, parede, a, b, nome: `janela ${i + 1} (${comodo.nome})`,
      faixa: [a, b, andar(b, parede.dentro, 0.3), andar(a, parede.dentro, 0.3)],
    };
  });
  const moveisProntos = moveis.map((m, i) => situarMovel(m, i, achar(m.comodo)));
  const { problemas, avisos } = conferir(salas, portasProntas, janelasProntas, moveisProntos);

  const area = envolver(salas.map((c) => ({ x: c.x, y: c.y, largura: c.largura, altura: c.profundidade })));
  const inicio = await cabecalho(elementos, { titulo, subtitulo, x, y }, medir, { folga: 30 });
  const [ox, oy] = [inicio.x + 90 - area.x * E, inicio.y + 90 - area.y * E];
  const px = ([mx, my]) => [Math.round((ox + mx * E) * 10) / 10, Math.round((oy + my * E) * 10) / 10];
  const linha = (pontos, estilo) => ({ tipo: "linha", rugosidade: 0, cor: CINZA, espessura: 1.5, ...estilo, pontos: pontos.map(px) });
  const adicionar = [];
  const camada = (m) => (CHAO.has(m.tipo) ? 0 : PUXAVEL.has(m.tipo) ? 1 : EM_CIMA.has(m.tipo) ? 3 : 2);
  for (const m of [...moveisProntos].sort((a, b) => camada(a) - camada(b))) {
    const fundo = CHAO.has(m.tipo) ? "#f5f5f7" : m.destaque ? AZUL_CLARO : "#ffffff";
    simbolo(m.tipo, m.w, m.d).forEach((traco, i) => {
      const fechado = traco.length > 2;
      if (!fechado && m.nomeado && ["sofa", "estante"].includes(m.tipo)) return;
      // A divisa das portas passaria por cima do nome.
      if (m.nomeado && m.tipo === "armario" && traco.length === 2 && traco[0][1] === 0) return;
      adicionar.push(
        linha(traco.map(m.levar), {
          grupo: `movel-${m.nome}`,
          ...(fechado && { fundo: i ? "transparent" : fundo, preenchimento: "solido" }),
          ...(m.destaque && { cor: AZUL }),
        }),
      );
    });
  }
  for (const p of portasProntas) adicionar.push(linha([p.eixo, p.arco.at(-1)], { espessura: 3 }), linha(p.arco, { espessura: 1 }));
  for (const j of janelasProntas)
    for (const s of [-0.5, 0, 0.5])
      adicionar.push(linha([j.a, j.b].map((q) => andar(q, j.parede.dentro, s * PAREDE)), { espessura: 1.2 }));
  for (const trecho of paredes(salas, [...portasProntas, ...janelasProntas])) adicionar.push(linha(trecho, { espessura: PAREDE * E, cor: TINTA }));

  const nomeaveis = moveisProntos.filter((m) => m.nomeado && !PUXAVEL.has(m.tipo) && !EM_CIMA.has(m.tipo));
  const cota = (v) => metros(v);
  const medidas = await medir([
    ...nomeaveis.map((m) => ({ texto: m.nome, tamanho_fonte: 16 })),
    ...salas.flatMap((c) => [
      { texto: c.nome, tamanho_fonte: 24 },
      { texto: `${cota(c.largura)} x ${cota(c.profundidade)}`, tamanho_fonte: 16 },
    ]),
    { texto: cota(area.largura), tamanho_fonte: 18 },
    { texto: cota(area.altura), tamanho_fonte: 18 },
  ]);
  const ocupadas = moveisProntos.filter((m) => !CHAO.has(m.tipo)).map((m) => envolver(m.poligono.map((q) => ({ x: px(q)[0], y: px(q)[1], largura: 0, altura: 0 }))));
  ocupadas.push(...portasProntas.map((p) => envolver(p.folha.map((q) => ({ x: px(q)[0], y: px(q)[1], largura: 0, altura: 0 })))));
  const semEspaco = [];
  const emCima = moveisProntos.filter((m) => EM_CIMA.has(m.tipo)).map((m) => envolver(m.poligono.map((q) => ({ x: px(q)[0], y: px(q)[1], largura: 0, altura: 0 }))));
  nomeaveis.forEach((m, i) => {
    const { largura, altura } = medidas[i];
    const dePe = Math.abs(Math.sin((m.angulo * Math.PI) / 180)) > 0.7;
    const [comprido, estreito] = [m.w * E, m.d * E];
    const deitadoCabe = largura < (dePe ? estreito : comprido) - 10 && altura < (dePe ? comprido : estreito) - 4;
    const giradoCabe = largura < (dePe ? comprido : estreito) - 6 && altura < (dePe ? estreito : comprido) - 4;
    if (!deitadoCabe && !giradoCabe) return semEspaco.push(m);
    const [l, a] = deitadoCabe ? [largura, altura] : [altura, largura];
    const lugares = [0.5, 0.66, 0.78, 0.34, 0.22].map((v) => {
      const [cx, cy] = px(m.levar([m.w / 2, m.d * v]));
      return { cx, cy, x: cx - l / 2, y: cy - a / 2, largura: l, altura: a };
    });
    const caixa = envolver(m.poligono.map((q) => ({ x: px(q)[0], y: px(q)[1], largura: 0, altura: 0 })));
    const cabe = (c) => c.x >= caixa.x && c.y >= caixa.y && c.x + l <= caixa.x + caixa.largura && c.y + a <= caixa.y + caixa.altura;
    const { cx, cy } = lugares.find((c) => cabe(c) && !emCima.some((o) => cruzam(c, o, 2))) ?? lugares[0];
    adicionar.push({ tipo: "texto", x: cx - largura / 2, y: cy - altura / 2, texto: m.nome, tamanho_fonte: 16, ...(!deitadoCabe && { angulo: -90 }) });
  });
  salas.forEach((c, i) => {
    const [nome, tamanho] = [medidas[nomeaveis.length + i * 2], medidas[nomeaveis.length + i * 2 + 1]];
    const [largura, altura] = [Math.max(nome.largura, tamanho.largura), nome.altura + tamanho.altura];
    const [x0, y0] = px([c.x, c.y]);
    let melhor;
    for (let a = 0; a <= 24; a++)
      for (let b = 0; b <= 24; b++) {
        const lugar = {
          x: x0 + 14 + ((c.largura * E - largura - 28) * a) / 24,
          y: y0 + 14 + ((c.profundidade * E - altura - 28) * b) / 24,
          largura,
          altura,
        };
        const nota = ocupadas.filter((o) => cruzam(lugar, o, 6)).length * 100 + Math.hypot(a - 12, b - 12);
        if (!melhor || nota < melhor.nota) melhor = { nota, lugar };
      }
    if (melhor.nota >= 100) avisos.push(`O nome de ${c.nome} ficou por cima de um móvel, por falta de espaço livre.`);
    ocupadas.push(melhor.lugar);
    adicionar.push(
      { tipo: "texto", x: melhor.lugar.x, y: melhor.lugar.y, texto: c.nome, tamanho_fonte: 24 },
      { tipo: "texto", x: melhor.lugar.x, y: melhor.lugar.y + nome.altura, texto: `${cota(c.largura)} x ${cota(c.profundidade)}`, tamanho_fonte: 16, cor: "#6e6e73" },
    );
  });
  for (const m of semEspaco) {
    const c = envolver(m.poligono.map((q) => ({ x: px(q)[0], y: px(q)[1], largura: 0, altura: 0 })));
    const lugar = encaixarPerto(c, medidas[nomeaveis.indexOf(m)], ocupadas, [], 5);
    ocupadas.push(lugar);
    adicionar.push({ tipo: "texto", x: lugar.x, y: lugar.y, texto: m.nome, tamanho_fonte: 16, cor: "#6e6e73" });
  }
  const [x1, y1] = px([area.x, area.y]);
  const [x2, y2] = px([area.x + area.largura, area.y + area.altura]);
  const [largo, alto] = medidas.slice(-2);
  const risco = (pontos) => ({ tipo: "linha", pontos, cor: "#6e6e73", espessura: 1, rugosidade: 0 });
  adicionar.push(
    risco([[x1, y1 - 42], [x2, y1 - 42]]), risco([[x1, y1 - 50], [x1, y1 - 34]]), risco([[x2, y1 - 50], [x2, y1 - 34]]),
    risco([[x1 - 42, y1], [x1 - 42, y2]]), risco([[x1 - 50, y1], [x1 - 34, y1]]), risco([[x1 - 50, y2], [x1 - 34, y2]]),
    { tipo: "texto", x: (x1 + x2 - largo.largura) / 2, y: y1 - 48 - largo.altura, texto: cota(area.largura), tamanho_fonte: 18 },
    { tipo: "texto", x: x1 - 52 - (alto.largura + alto.altura) / 2, y: (y1 + y2 - alto.altura) / 2, texto: cota(area.altura), tamanho_fonte: 18, angulo: -90 },
  );
  adicionar.unshift(...inicio.pecas);
  return { adicionar, problemas, relatorio: { area_total_m2: Math.round(salas.reduce((s, c) => s + c.largura * c.profundidade, 0) * 100) / 100, avisos } };
}
