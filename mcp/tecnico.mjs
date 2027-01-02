import { cruzam, envolver, equilibrar } from "./composicao.mjs";
import { AZUL, AZUL_CLARO, arredondar, cabecalho, CINZA, TINTA } from "./folha.mjs";

const TRACO = {
  visivel: { espessura: 3 },
  fina: { espessura: 1.25 },
  oculta: { espessura: 1.5, tracejado: [9, 6] },
  eixo: { espessura: 1.25, tracejado: [22, 5, 4, 5], cor: CINZA },
  corte: { espessura: 3.5, tracejado: [26, 6, 6, 6] },
};
export const TRACOS_TECNICOS = Object.keys(TRACO);
const volta = (cx, cy, r, de = 0, ate = 360) => { const n = Math.max(8, Math.ceil(Math.abs(ate - de) / 7.5)); return Array.from({ length: n + 1 }, (_, i) => { const a = ((de + ((ate - de) * i) / n) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }); };

/** Pontos da forma, na unidade do desenho. */
function contorno(f) {
  const falta = (...campos) => { const c = campos.find((k) => f[k] === undefined); if (c) throw new Error(`Uma forma do tipo ${f.tipo} está sem "${c}".`); };
  if (f.tipo === "retangulo") {
    falta("x", "y", "largura", "altura");
    const { x, y, largura: l, altura: a } = f;
    const r = Math.min(f.raio ?? 0, l / 2, a / 2);
    if (!r) return [[x, y], [x + l, y], [x + l, y + a], [x, y + a], [x, y]];
    return [...volta(x + l - r, y + r, r, -90, 0), ...volta(x + l - r, y + a - r, r, 0, 90), ...volta(x + r, y + a - r, r, 90, 180), ...volta(x + r, y + r, r, 180, 270), [x + l - r, y]];
  }
  if (f.tipo === "circulo") { falta("x", "y", "raio"); return volta(f.x, f.y, f.raio); }
  if (f.tipo === "arco") { falta("x", "y", "raio", "inicio", "fim"); return volta(f.x, f.y, f.raio, f.inicio, f.fim < f.inicio ? f.fim + 360 : f.fim); }
  falta("pontos");
  return f.tipo === "poligono" ? [...f.pontos, f.pontos[0]] : f.pontos;
}
/** Traço e ponto de verdade: o editor só tem tracejado igual. */
function tracejar(pontos, ritmo) {
  const saida = [];
  let [k, resta] = [0, ritmo[0]];
  let atual = [pontos[0]];
  for (let i = 1; i < pontos.length; i++) {
    let a = pontos[i - 1];
    const b = pontos[i];
    for (let d = Math.hypot(b[0] - a[0], b[1] - a[1]); d > 1e-6; ) {
      const passo = Math.min(d, resta);
      a = [a[0] + ((b[0] - a[0]) * passo) / d, a[1] + ((b[1] - a[1]) * passo) / d];
      d -= passo; resta -= passo;
      if (k % 2 === 0) atual.push(a);
      if (resta < 1e-6) { if (k % 2 === 0) saida.push(atual); k = (k + 1) % ritmo.length; resta = ritmo[k]; atual = [a]; }
    }
  }
  if (k % 2 === 0 && atual.length > 1) saida.push(atual);
  return saida;
}
/** Hachura de corte a 45 graus, riscada linha a linha. */
function hachurar(pontos, vao = 11) {
  const giro = ([x, y]) => [(x + y) / Math.SQRT2, (y - x) / Math.SQRT2];
  const desgiro = ([u, v]) => [(u - v) / Math.SQRT2, (u + v) / Math.SQRT2];
  const g = pontos.map(giro);
  const riscos = [];
  for (let u = Math.min(...g.map((p) => p[0])) + vao / 2; u < Math.max(...g.map((p) => p[0])); u += vao) {
    const cortes = [];
    for (let i = 1; i < g.length; i++) { const [a, b] = [g[i - 1], g[i]]; if (a[0] <= u !== b[0] <= u) cortes.push(a[1] + ((u - a[0]) / (b[0] - a[0])) * (b[1] - a[1])); }
    cortes.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cortes.length; i += 2) if (cortes[i + 1] - cortes[i] > 2) riscos.push([desgiro([u, cortes[i]]), desgiro([u, cortes[i + 1]])]);
  }
  return riscos;
}
const distancia = ([x, y], [ax, ay], [bx, by]) => { const [dx, dy] = [bx - ax, by - ay]; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
const dentro = ([x, y], p) => p.slice(1).filter((b, i) => p[i][1] > y !== b[1] > y && x < p[i][0] + ((y - p[i][1]) / (b[1] - p[i][1])) * (b[0] - p[i][0])).length % 2 === 1;
const numero = (v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2, useGrouping: false });
const seta = (ponta, [dx, dy], t = 11) => [[ponta[0] - dx * t - dy * 3.2, ponta[1] - dy * t + dx * 3.2], ponta, [ponta[0] - dx * t + dy * 3.2, ponta[1] - dy * t - dx * 3.2], [ponta[0] - dx * t - dy * 3.2, ponta[1] - dy * t + dx * 3.2]];

/** Vistas, cortes e detalhes em medida real, com as cotas puxadas para fora da peça. */
export async function desenharTecnico(elementos, { titulo, subtitulo, unidade = "mm", vistas, notas = [], x, y }, medir) {
  const prontas = vistas.map((v, i) => {
    const formas = v.formas.map((f) => ({ ...f, pontos: contorno(f) }));
    const todos = formas.flatMap((f) => f.pontos);
    return { coluna: i, linha: 0, ...v, formas, x1: Math.min(...todos.map((p) => p[0])), y1: Math.min(...todos.map((p) => p[1])), x2: Math.max(...todos.map((p) => p[0])), y2: Math.max(...todos.map((p) => p[1])) };
  });
  const maior = Math.max(...prontas.map((v) => Math.max(v.x2 - v.x1, (v.y2 - v.y1) * 1.2)));
  if (!(maior > 0)) throw new Error("As formas não têm tamanho. Informe as medidas reais.");
  // Todas as vistas na mesma escala, com a maior em uns 620 de largura.
  const E = 620 / maior;
  const avisos = [];
  const montadas = [];
  for (const v of prontas) {
    const px = ([a, b]) => [(a - v.x1) * E, (b - v.y1) * E];
    const [L, A] = [(v.x2 - v.x1) * E, (v.y2 - v.y1) * E];
    const pecas = [];
    const grupo = `vista-${v.nome}`;
    const linha = (pontos, extra) => pecas.push({ tipo: "linha", grupo, rugosidade: 0, cor: TINTA, ...extra, pontos });
    const ocupado = [];
    const fechadas = v.formas.filter((f) => f.tipo !== "linha" && f.tipo !== "arco");
    for (const f of v.formas) {
      const pontos = f.pontos.map(px);
      const { tracejado, ...estilo } = TRACO[f.traco ?? "visivel"];
      const cor = f.destaque ? AZUL : (estilo.cor ?? TINTA);
      if (f.destaque && fechadas.includes(f)) linha(pontos, { cor: AZUL_CLARO, fundo: AZUL_CLARO, preenchimento: "solido", espessura: 1 });
      else if (f.vazio) linha(pontos, { cor: "#ffffff", fundo: "#ffffff", preenchimento: "solido", espessura: 1 });
      if (f.hachura) for (const r of hachurar(pontos)) linha(r, { espessura: 1, cor: f.destaque ? AZUL : CINZA, risco: true });
      for (const t of tracejado ? tracejar(pontos, tracejado) : [pontos]) linha(t, { ...estilo, cor });
      if (f.tipo === "circulo" && f.eixos !== false && f.raio * E > 7) {
        const [[cx, cy], r] = [px([f.x, f.y]), f.raio * E + 10];
        for (const t of [[[cx - r, cy], [cx + r, cy]], [[cx, cy - r], [cx, cy + r]]]) for (const p of tracejar(t, r > 40 ? TRACO.eixo.tracejado : [10, 3, 3, 3])) linha(p, { espessura: 1, cor: CINZA });
      }
      if (f.nome) ocupado.push(f);
    }
    // Cotas: as menores perto da peça, as maiores por fora, sem uma passar por cima da outra.
    const pilhas = { cima: [], baixo: [], esquerda: [], direita: [] };
    const cotas = (v.cotas ?? []).filter((c) => !c.raio).map((c) => {
      const [a, b] = [px(c.de), px(c.para)];
      const sentido = c.sentido ?? (Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? "horizontal" : "vertical");
      const reto = sentido === "horizontal" ? Math.abs(c.para[0] - c.de[0]) : Math.abs(c.para[1] - c.de[1]);
      if (reto < 1e-9) throw new Error(`Uma cota ${sentido} da vista ${v.nome} mede zero. Confira "de" e "para".`);
      const meio = sentido === "horizontal" ? (a[1] + b[1]) / 2 : (a[0] + b[0]) / 2;
      const lado = c.lado ?? (sentido === "horizontal" ? (meio < A / 2 ? "cima" : "baixo") : meio < L / 2 ? "esquerda" : "direita");
      if ((sentido === "horizontal") !== (lado === "cima" || lado === "baixo")) throw new Error(`Cota ${sentido} fica em ${sentido === "horizontal" ? "cima ou baixo" : "esquerda ou direita"}, não em ${lado}.`);
      return { a, b, sentido, lado, reto, texto: c.texto ?? numero(reto) };
    });
    const medidas = await medir([...cotas.map((c) => ({ texto: c.texto, tamanho_fonte: 18 })), ...(v.cotas ?? []).filter((c) => c.raio).map((c) => ({ texto: c.texto ?? `${c.diametro === false ? "R" : "Ø"} ${numero(c.diametro === false ? c.raio : c.raio * 2)}`, tamanho_fonte: 18 })), ...(v.chamadas ?? []).map((c) => ({ texto: equilibrar(c.texto, 200, 18), tamanho_fonte: 18 })), { texto: v.nome, tamanho_fonte: 24 }]);
    cotas.map((c, i) => ({ ...c, m: medidas[i] })).sort((p, q) => p.reto - q.reto).forEach((c) => {
      const deitada = c.sentido === "horizontal";
      const k = deitada ? 0 : 1;
      const [ini, fim] = [Math.min(c.a[k], c.b[k]), Math.max(c.a[k], c.b[k])];
      const pilha = pilhas[c.lado];
      const cabe = fim - ini > c.m.largura + 34;
      const faixa = [Math.min(ini, (ini + fim) / 2 - c.m.largura / 2) - 6, Math.max(fim, (ini + fim) / 2 + c.m.largura / 2) + 6];
      let nivel = 0;
      while (pilha.some((o) => o.nivel === nivel && o.faixa[0] < faixa[1] && faixa[0] < o.faixa[1])) nivel++;
      pilha.push({ nivel, faixa });
      const fora = 38 + nivel * 40;
      const d = { cima: -fora, baixo: A + fora, esquerda: -fora, direita: L + fora }[c.lado];
      const p = (ao, de) => (deitada ? [ao, de] : [de, ao]);
      const s = c.lado === "cima" || c.lado === "esquerda" ? -1 : 1;
      for (const q of [c.a, c.b]) linha([p(q[k], q[1 - k] + s * 6), p(q[k], d + s * 7)], { espessura: 1, cor: CINZA });
      linha([p(ini, d), p(fim, d)], { espessura: 1.25, cor: CINZA });
      const r = deitada ? [1, 0] : [0, 1];
      const aperta = fim - ini < 30;
      for (const [q, sinal] of [[ini, -1], [fim, 1]]) { const z = aperta ? -sinal : sinal; linha(seta(p(q, d), [r[0] * z, r[1] * z]), { espessura: 1, cor: CINZA, fundo: CINZA, preenchimento: "solido" }); if (aperta) linha([p(q, d), p(q + sinal * 22, d)], { espessura: 1.25, cor: CINZA }); }
      const meio = (ini + fim) / 2;
      // Sem espaço entre as setas, o número vertical fica de pé, do lado de fora.
      const fora_ = !deitada && !cabe;
      const centro = fora_ ? [d + s * (c.m.largura / 2 + 12), meio] : p(meio, d - (c.m.altura / 2 + 3));
      const caixa = deitada || fora_ ? { x: centro[0] - c.m.largura / 2, y: centro[1] - c.m.altura / 2, largura: c.m.largura, altura: c.m.altura } : { x: centro[0] - c.m.altura / 2, y: centro[1] - c.m.largura / 2, largura: c.m.altura, altura: c.m.largura };
      ocupado.push(caixa);
      if (!cabe && fim - ini < c.m.largura && deitada && nivel > 3) avisos.push(`A cota ${c.texto} está apertada na vista ${v.nome}.`);
      pecas.push({ tipo: "texto", grupo, x: centro[0] - c.m.largura / 2, y: centro[1] - c.m.altura / 2, texto: c.texto, tamanho_fonte: 18, ...(!deitada && !fora_ && { angulo: -90 }) });
    });
    const beira = (lado) => 38 + Math.max(0, ...pilhas[lado].map((o) => o.nivel + 1)) * 40;
    // Raio, diâmetro e chamadas saem em diagonal, para o lado livre mais perto.
    const soltas = [
      ...(v.cotas ?? []).filter((c) => c.raio).map((c, i) => ({ alvo: px(c.em ?? c.de), raio: c.raio * E, m: medidas[cotas.length + i], texto: c.texto ?? `${c.diametro === false ? "R" : "Ø"} ${numero(c.diametro === false ? c.raio : c.raio * 2)}` })),
      ...(v.chamadas ?? []).map((c, i) => ({ alvo: px(c.em), raio: 0, m: medidas[medidas.length - 1 - (v.chamadas.length - i)], texto: equilibrar(c.texto, 200, 18), chamada: true })),
    ];
    const tracos = pecas.filter((p) => p.tipo === "linha" && !p.risco).flatMap((p) => p.pontos.slice(1).map((q, i) => ({ x: Math.min(q[0], p.pontos[i][0]), y: Math.min(q[1], p.pontos[i][1]), largura: Math.abs(q[0] - p.pontos[i][0]), altura: Math.abs(q[1] - p.pontos[i][1]) })));
    const bordas = v.formas.map((f) => f.pontos.map(px));
    const riscadas = v.formas.flatMap((f, i) => (f.hachura ? [bordas[i]] : []));
    // Chamada que caiu fora das peças vai para a borda mais próxima.
    const cheias = v.formas.flatMap((f, i) => (f.tipo === "linha" || f.tipo === "arco" ? [] : [bordas[i]]));
    for (const s of soltas) {
      if (!s.chamada || cheias.some((b) => dentro(s.alvo, b))) continue;
      let perto = Infinity;
      const alvo = s.alvo;
      for (const b of bordas)
        for (let i = 1; i < b.length; i++) {
          const [[ax, ay], [dx, dy]] = [b[i - 1], [b[i][0] - b[i - 1][0], b[i][1] - b[i - 1][1]]];
          const t = Math.max(0, Math.min(1, ((alvo[0] - ax) * dx + (alvo[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
          const q = [ax + t * dx, ay + t * dy];
          const longe = Math.hypot(alvo[0] - q[0], alvo[1] - q[1]);
          if (longe < perto) [perto, s.alvo] = [longe, q];
        }
    }
    for (const s of soltas) {
      let melhor;
      const noVazio = (p) => s.raio && !bordas.some((b) => b.some((q, i) => i && distancia(p, b[i - 1], q) < 2));
      for (let ang = 0; ang < 360; ang += 15)
        for (const longe of [44, 80, 120, 170, 230, 300, 380]) {
          const [dx, dy] = [Math.cos((ang * Math.PI) / 180), Math.sin((ang * Math.PI) / 180)];
          if (Math.abs(dx) < 0.2) continue;
          const sai = [s.alvo[0] + dx * s.raio, s.alvo[1] + dy * s.raio];
          const dobra = [sai[0] + dx * longe, sai[1] + dy * longe];
          const lado = dx > 0 ? 1 : -1;
          const caixa = { x: lado > 0 ? dobra[0] + 24 : dobra[0] - 24 - s.m.largura, y: dobra[1] - s.m.altura / 2, largura: s.m.largura, altura: s.m.altura };
          const peso = ocupado.filter((o) => o.largura !== undefined && cruzam(caixa, o, 8)).length * 50 + tracos.filter((o) => cruzam(caixa, o, 5)).length * 20 + (noVazio(sai) ? 200 : 0) + [0, 0.5, 1].filter((t) => riscadas.some((r) => dentro([caixa.x + caixa.largura * t, caixa.y + caixa.altura / 2], r))).length * 25 +
            [0.2, 0.4, 0.6, 0.8, 1].filter((t) => { const p = { x: sai[0] + (dobra[0] - sai[0]) * t, y: sai[1] + (dobra[1] - sai[1]) * t, largura: 1, altura: 1 }; return ocupado.some((o) => o.largura !== undefined && cruzam(p, o, 4)); }).length * 30 + longe / 20 + Math.abs(Math.abs(dy) - 0.7) * 2;
          if (!melhor || peso < melhor.peso) melhor = { peso, sai, dobra, lado, caixa, rumo: [-dx, -dy] };
        }
      ocupado.push(melhor.caixa);
      const cor = s.chamada ? AZUL : CINZA;
      linha([melhor.sai, melhor.dobra, [melhor.dobra[0] + melhor.lado * 18, melhor.dobra[1]]], { espessura: s.chamada ? 2 : 1.25, cor });
      if (s.chamada) pecas.push({ tipo: "elipse", grupo, x: melhor.sai[0] - 4, y: melhor.sai[1] - 4, largura: 8, altura: 8, cor, fundo: cor, preenchimento: "solido", rugosidade: 0, espessura: 1 });
      else linha(seta(melhor.sai, melhor.rumo), { espessura: 1, cor, fundo: cor, preenchimento: "solido" });
      pecas.push({ tipo: "texto", grupo, x: melhor.caixa.x, y: melhor.caixa.y, texto: s.texto, tamanho_fonte: 18 });
    }
    const caixas = [{ x: 0, y: 0, largura: L, altura: A }, ...ocupado.filter((o) => o.largura !== undefined && o.altura !== undefined && o.pontos === undefined)];
    const total = envolver(caixas);
    const fundo = Math.max(total.y + total.altura, A + (pilhas.baixo.length ? beira("baixo") : 0)) + 34;
    const nome = medidas.at(-1);
    pecas.push({ tipo: "texto", grupo, x: L / 2 - nome.largura / 2, y: fundo, texto: v.nome, tamanho_fonte: 24 });
    const esquerda = Math.min(total.x, L / 2 - nome.largura / 2, pilhas.esquerda.length ? -beira("esquerda") : 0);
    const topo = Math.min(total.y, pilhas.cima.length ? -beira("cima") : 0);
    montadas.push({ ...v, pecas, L, A, esquerda, topo, direita: Math.max(total.x + total.largura, L / 2 + nome.largura / 2, pilhas.direita.length ? L + beira("direita") : 0), fim: fundo + nome.altura });
  }
  const inicio = await cabecalho(elementos, { titulo, subtitulo, x, y }, medir);
  const eixos = (chave, antes, depois) => {
    const posto = new Map();
    let anda = 0;
    for (const n of [...new Set(montadas.map((v) => v[chave]))].sort((a, b) => a - b)) {
      const daqui = montadas.filter((v) => v[chave] === n);
      const recuo = Math.max(...daqui.map((v) => -v[antes]));
      posto.set(n, anda + recuo);
      anda += recuo + Math.max(...daqui.map((v) => v[depois])) + 110;
    }
    return [posto, anda - 110];
  };
  // Mesma coluna, mesma linha: as vistas ficam alinhadas, como na projeção ortogonal.
  const [colunas] = eixos("coluna", "esquerda", "direita");
  const [linhas, alto] = eixos("linha", "topo", "fim");
  const celulas = new Set(montadas.map((v) => `${v.coluna},${v.linha}`));
  if (celulas.size < montadas.length) throw new Error("Há duas vistas na mesma coluna e linha.");
  const adicionar = [...inicio.pecas];
  for (const v of montadas) {
    const [ox, oy] = [inicio.x + colunas.get(v.coluna), inicio.y + linhas.get(v.linha)];
    for (const { risco: _, ...p } of v.pecas) adicionar.push(p.pontos ? { ...p, pontos: p.pontos.map(([a, b]) => [arredondar(a + ox), arredondar(b + oy)]) } : { ...p, x: arredondar(p.x + ox), y: arredondar(p.y + oy) });
  }
  const rodape = [`medidas em ${unidade}`, ...notas];
  rodape.forEach((texto, i) => adicionar.push({ tipo: "texto", x: inicio.x, y: inicio.y + alto + 56 + i * 32, texto, tamanho_fonte: 20, cor: CINZA }));
  return { adicionar, relatorio: { vistas: montadas.length, pixels_por_unidade: arredondar(E), avisos } };
}
