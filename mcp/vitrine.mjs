import { envolver, equilibrar } from "./composicao.mjs";
import { fiel } from "./cores.mjs";
import { AZUL, cabecalho, CINZA, FIO, TINTA } from "./folha.mjs";

const COLUNA = 560;
const VAO = 110;
const LINHA = 84;
const ERRO = "#d92d20";
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Amostra de cor sai igual nos dois temas. */
const exata = (hex) => fiel(rgb(hex));
const clara = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => (v / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.36;
};
const sobre = (hex) => exata(clara(hex) ? "#1e1e1e" : "#ffffff");
const caixa = (x, y, largura, altura, extra) => ({ tipo: "retangulo", x, y, largura, altura, arredondado: true, ...extra });
const cheia = (hex) => ({ cor: exata(hex), fundo: exata(hex), preenchimento: "solido", espessura: 1, rugosidade: 0 });

/** Um design system inteiro: a IA diz o que tem, e aqui cada parte ganha o lugar, o tamanho e a cor de letra que se lê. */
export async function desenharVitrine(elementos, pedido, medir) {
  const { titulo, subtitulo, apagar = [], cores = [], tipografia = [], botoes = [], campos = [], espacos = [], cantos = [], cartoes = [], regras = [] } = pedido;
  const vivos = elementos.filter((e) => !e.isDeleted);
  const tudo = apagar.includes("tudo");
  const fora = new Set(tudo ? vivos.map((e) => e.id) : apagar);
  const saem = vivos.filter((e) => fora.has(e.id) || fora.has(e.containerId) || (e.groupIds ?? []).some((g) => fora.has(g)));
  const ficam = vivos.filter((e) => !saem.includes(e));
  // O novo entra onde o antigo estava, se couber sem cobrir o que fica.
  const canto = saem.length && envolver(saem.map((e) => ({ x: e.x, y: e.y, largura: e.width, altura: e.height })));
  const lugar = pedido.x !== undefined || !canto || ficam.length ? { x: pedido.x, y: pedido.y } : { x: canto.x, y: canto.y };
  const inicio = await cabecalho(ficam, { titulo, subtitulo, ...lugar }, medir, { folga: 64 });

  const marca = (cores.find((c) => c.principal) ?? cores[0])?.hex ?? AZUL;
  const perigo = cores.find((c) => /erro|perigo|danger|error/i.test(c.nome))?.hex ?? ERRO;
  const medidas = async (textos) => medir(textos.map(([texto, tamanho_fonte, fonte]) => ({ texto: texto || " ", tamanho_fonte, ...(fonte && { fonte }) })));
  const letra = (x, y, texto, tamanho_fonte, cor = TINTA, extra) => ({ tipo: "texto", x, y, texto, tamanho_fonte, cor, ...extra });
  const noMeio = (b, m, texto, tamanho, cor) => letra(b.x + (b.largura - m.largura) / 2, b.y + (b.altura - m.altura) / 2, texto, tamanho, cor);
  const botao = (x, y, largura, tipo, texto, m) => {
    const b = { x, y, largura, altura: 54 };
    const [forma, cor] = {
      primario: [cheia(marca), sobre(marca)],
      perigo: [cheia(perigo), sobre(perigo)],
      secundario: [{ cor: TINTA, espessura: 2 }, TINTA],
      desativado: [{ cor: FIO, fundo: "#f2f2f4", preenchimento: "solido", espessura: 1, rugosidade: 0 }, CINZA],
      texto: [null, AZUL],
    }[tipo];
    return [...(forma ? [caixa(x, y, largura, 54, forma)] : []), noMeio(b, m, texto, 20, cor)];
  };

  const secoes = [];
  const secao = (nome, montar) => secoes.push({ nome, montar });
  if (tipografia.length)
    secao("Tipografia", async () => {
      const pecas = [];
      let y = 0;
      const tamanho = (t) => Math.min(64, t.tamanho);
      const ms = await medidas(tipografia.flatMap((t) => [[t.nome, tamanho(t), t.negrito && "titulo"], [`${t.tamanho}`, 16]]));
      tipografia.forEach((t, i) => {
        const [a, b] = [ms[i * 2], ms[i * 2 + 1]];
        pecas.push(letra(0, y, t.nome, tamanho(t), TINTA, t.negrito && { fonte: "titulo" }), letra(COLUNA - b.largura, y + (a.altura - b.altura) / 2, `${t.tamanho}`, 16, CINZA));
        y += a.altura + 16;
      });
      return pecas;
    });
  if (botoes.length)
    secao("Botões", async () => {
      const pecas = [];
      const ms = await medidas(botoes.flatMap((b) => [[b.texto, 20], [b.nome, 16]]));
      let [x, y] = [0, 0];
      botoes.forEach((b, i) => {
        const [m, n] = [ms[i * 2], ms[i * 2 + 1]];
        const largura = Math.max(140, m.largura + 56);
        const passo = Math.max(largura, b.nome ? n.largura : 0);
        if (x && x + passo > COLUNA) [x, y] = [0, y + 110];
        pecas.push(...botao(x, y, largura, b.tipo ?? "secundario", b.texto, m), ...(b.nome ? [letra(x, y + 64, b.nome, 16, CINZA)] : []));
        x += passo + 28;
      });
      return pecas;
    });
  if (campos.length)
    secao("Campos", async () => {
      const pecas = [];
      let y = 0;
      for (const { texto, estado = "normal", ajuda } of campos) {
        const cor = { normal: TINTA, foco: exata(marca), erro: exata(perigo), desativado: FIO }[estado];
        pecas.push(
          caixa(0, y, 380, 56, { cor, espessura: estado === "foco" ? 4 : 2, ...(estado === "desativado" && { fundo: "#f2f2f4", preenchimento: "solido" }) }),
          letra(20, y + 15.5, texto, 20, estado === "desativado" ? CINZA : TINTA),
          letra(404, y + 18, { normal: "Normal", foco: "Foco", erro: "Erro", desativado: "Desativado" }[estado], 16, CINZA),
        );
        y += 66;
        if (ajuda) {
          const frase = equilibrar(ajuda, 380, 16);
          pecas.push(letra(4, y, frase, 16, estado === "erro" ? exata(perigo) : CINZA));
          y += frase.split("\n").length * 20 + 8;
        }
        y += 14;
      }
      return pecas;
    });
  if (espacos.length)
    secao("Espaços", async () => {
      const ms = await medidas(espacos.map((e) => [`${e}`, 16]));
      const alto = Math.min(96, Math.max(...espacos));
      let x = 0;
      return espacos.flatMap((e, i) => {
        const lado = Math.min(96, e);
        const vaga = Math.max(lado, ms[i].largura);
        const par = [{ ...caixa(x + (vaga - lado) / 2, alto - lado, lado, lado, cheia(marca)), arredondado: false }, letra(x + (vaga - ms[i].largura) / 2, alto + 12, `${e}`, 16, CINZA)];
        x += vaga + 34;
        return par;
      });
    });
  if (cantos.length)
    secao("Cantos", async () => {
      const ms = await medidas(cantos.map((c) => [`${c}`, 16]));
      return cantos.flatMap((c, i) => {
        const [x, r] = [i * 128, Math.min(48, c)];
        // Canto de verdade, em medida: a curva cabe no raio pedido.
        const arco = Array.from({ length: 9 }, (_, k) => (k / 8) * (Math.PI / 2)).map((a) => [x + r - r * Math.cos(a), r - r * Math.sin(a)]);
        return [{ tipo: "linha", pontos: [[x, 84], ...(r ? arco : [[x, 0]]), [x + 92, 0]], cor: TINTA, espessura: 3, rugosidade: 0 }, letra(x + 46 - ms[i].largura / 2, 40, `${c}`, 16, CINZA)];
      });
    });
  if (cartoes.length)
    secao(cartoes.length > 1 ? "Cartões" : "Cartão", async () => {
      const pecas = [];
      for (const [i, c] of cartoes.entries()) {
        const x = (i % 2) * 290;
        const y = Math.floor(i / 2) * 380;
        const nome = equilibrar(c.titulo, 210, 22);
        const linhas = nome.split("\n").length;
        const [m] = await medidas([[c.botao, 20]]);
        const alto = 150 + linhas * 28 + (c.texto ? 32 : 0) + (c.botao ? 76 : 0) + 34;
        pecas.push(
          caixa(x, y, 260, alto, { cor: TINTA, espessura: 2 }),
          caixa(x + 16, y + 16, 228, 124, { cor: "#ececef", fundo: "#ececef", preenchimento: "solido", espessura: 1, rugosidade: 0 }),
          letra(x + 20, y + 156, nome, 22),
          ...(c.texto ? [letra(x + 20, y + 160 + linhas * 28, c.texto, 18, CINZA)] : []),
          ...(c.botao ? botao(x + 16, y + alto - 70, 228, "primario", c.botao, m) : []),
        );
      }
      return pecas;
    });
  if (regras.length)
    secao("Regras", async () => {
      let y = 0;
      return regras.map((r) => {
        const frase = equilibrar(r, COLUNA, 20);
        const peca = letra(0, y, frase, 20, CINZA);
        y += frase.split("\n").length * 25 + 14;
        return peca;
      });
    });

  const grupo = (pecas, nome) => pecas.map((p) => ({ ...p, grupo: nome }));
  const mover = (p, x, y) => (p.pontos ? { ...p, pontos: p.pontos.map(([a, b]) => [a + x, b + y]) } : { ...p, x: p.x + x, y: p.y + y });
  const adicionar = [...inicio.pecas];
  let topo = inicio.y;
  if (cores.length) {
    // A cor da marca manda: a amostra dela é bem maior que as outras.
    const total = COLUNA * 2 + VAO;
    const grande = cores.length > 1 ? 300 : 420;
    const outras = cores.filter((c) => c.hex !== marca);
    const porLinha = Math.min(outras.length, outras.length > 6 ? Math.ceil(outras.length / 2) : 6) || 1;
    const lado = Math.min(170, (total - grande - 28 * porLinha) / porLinha);
    const filas = Math.ceil(outras.length / porLinha);
    const alto = filas > 1 ? 300 : 150;
    const nomes = [];
    const amostra = (c, x, y, largura, altura) => {
      nomes.push(caixa(x, y, largura, altura, cheia(c.hex)), letra(x + 2, y + altura + 12, equilibrar(c.nome, largura, 20), 20), letra(x + 2, y + altura + 40, c.hex.toUpperCase(), 16, CINZA));
      if (clara(c.hex)) nomes[nomes.length - 3].cor = FIO;
    };
    amostra(cores.find((c) => c.hex === marca), 0, 0, grande, alto);
    outras.forEach((c, i) => amostra(c, grande + 28 + (i % porLinha) * (lado + 28), Math.floor(i / porLinha) * 200, lado, filas > 1 ? 100 : alto));
    adicionar.push(...grupo([letra(0, 0, "Cores", 30), ...nomes.map((p) => mover(p, 0, 60))].map((p) => mover(p, inicio.x, topo)), "cores"));
    topo += 60 + alto + 62 + LINHA;
  }
  // Cada parte entra na coluna que está mais curta.
  const fim = [topo, topo];
  for (const { nome, montar } of secoes) {
    const pecas = await montar();
    const ms = await medir(pecas.filter((p) => p.tipo === "texto"));
    let i = 0;
    const altura = Math.max(...pecas.map((p) => (p.pontos ? Math.max(...p.pontos.map((q) => q[1])) : p.y + (p.altura ?? ms[i++].altura))));
    const c = fim[0] <= fim[1] + 40 ? 0 : 1;
    const x = inicio.x + c * (COLUNA + VAO);
    adicionar.push(...grupo([mover(letra(0, 0, nome, 30), x, fim[c]), ...pecas.map((p) => mover(p, x, fim[c] + 62))], nome.toLowerCase()));
    fim[c] += 62 + altura + LINHA;
  }
  return { adicionar, apagar: saem.map((e) => e.id), relatorio: { partes: [...(cores.length ? ["Cores"] : []), ...secoes.map((s) => s.nome)], apagadas: saem.length } };
}
