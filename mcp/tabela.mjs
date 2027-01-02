import { equilibrar } from "./composicao.mjs";
import { AZUL, AZUL_CLARO, cabecalho, CINZA, FIO, TINTA } from "./folha.mjs";
import { marcar } from "./marcas.mjs";

const LETRA = { nome: 20, primeira: 24, celula: 20 };
const LADO = 26;
const ALTO = 17;
const SIM = /^(sim|✓|✔|✅)$/i;
const NAO = /^(não|nao|✗|✘|❌|-|–|—)$/i;
const NUMERO = /^[~<>≈]?\s*(R\$|US\$|€)?\s*[-+]?\d[\d.,]*\s*(%|[a-zA-Zµ°Ω/²³]{0,8})?$/;

const unidade = (t) => t.replace(/[\d.,\s~<>≈+-]/g, "");

/** Linhas finas, sem caixa por célula. A coluna escolhida ganha o azul claro. */
export async function desenharTabela(elementos, { titulo, subtitulo, colunas, linhas, destaque, nota, x, y }, medir) {
  const torta = linhas.findIndex((l) => l.length !== colunas.length);
  if (torta >= 0) throw new Error(`A linha ${torta + 1} tem ${linhas[torta].length} células e a tabela tem ${colunas.length} colunas.`);
  const escolhida = destaque === undefined ? -1 : colunas.indexOf(destaque);
  if (destaque !== undefined && escolhida < 0) throw new Error(`Não existe a coluna "${destaque}". As colunas são: ${colunas.join(", ")}.`);
  const inicio = await cabecalho(elementos, { titulo, subtitulo, x, y }, medir, { folga: 56 });
  const limite = colunas.length > 6 ? 190 : colunas.length > 4 ? 230 : 300;
  const letra = (c) => (c ? LETRA.celula : LETRA.primeira);
  const nomes = colunas.map((n) => equilibrar(n || " ", limite, LETRA.nome));
  const textos = linhas.map((l) => l.map((t, c) => (SIM.test(t.trim()) ? "✓" : NAO.test(t.trim()) && c ? "–" : equilibrar(t.trim() || " ", limite, letra(c)))));
  const medidas = await medir([...nomes.map((texto) => ({ texto, tamanho_fonte: LETRA.nome })), ...textos.flatMap((l) => l.map((texto, c) => ({ texto, tamanho_fonte: letra(c) })))]);
  const n = colunas.length;
  const de = (l, c) => medidas[n + l * n + c];
  const larguras = colunas.map((_, c) => Math.max(90, medidas[c].largura, ...linhas.map((_, l) => de(l, c).largura)) + LADO * 2);
  const altoNome = Math.max(...medidas.slice(0, n).map((m) => m.altura)) + ALTO * 2;
  const alturas = linhas.map((_, l) => Math.max(...colunas.map((_, c) => de(l, c).altura)) + ALTO * 2);
  const xs = larguras.reduce((s, l) => [...s, s.at(-1) + l], [inicio.x]);
  const ys = alturas.reduce((s, a) => [...s, s.at(-1) + a], [inicio.y + altoNome]);
  // Número de mesma unidade se compara alinhado pela direita; coluna só de sim e não, no centro.
  const lado = colunas.map((_, c) => {
    const cheias = textos.map((l) => l[c]).filter((t) => t !== "–");
    if (c && cheias.length && cheias.every((t) => t === "✓")) return "centro";
    return c && cheias.length && cheias.every((t) => NUMERO.test(t) && unidade(t) === unidade(cheias[0])) ? "direita" : "esquerda";
  });
  const posto = (c, largura) =>
    lado[c] === "centro" ? (xs[c] + xs[c + 1] - largura) / 2 : lado[c] === "direita" ? xs[c + 1] - LADO - largura : xs[c] + LADO;
  const grupo = "tabela";
  const pecas = [];
  if (escolhida >= 0)
    pecas.push({ tipo: "retangulo", grupo, x: xs[escolhida] + 4, y: inicio.y - 4, largura: larguras[escolhida] - 8, altura: ys.at(-1) - inicio.y + 8, cor: AZUL_CLARO, fundo: AZUL_CLARO, preenchimento: "solido", arredondado: true, rugosidade: 0, espessura: 1 });
  nomes.forEach((texto, c) =>
    pecas.push({ tipo: "texto", grupo, x: posto(c, medidas[c].largura), y: inicio.y + altoNome - ALTO - medidas[c].altura, texto, tamanho_fonte: LETRA.nome, cor: c === escolhida ? AZUL : CINZA }),
  );
  const risco = (py, cor, espessura) => pecas.push({ tipo: "linha", grupo, pontos: [[xs[0], py], [xs.at(-1), py]], cor, espessura, rugosidade: 1 });
  risco(ys[0], TINTA, 2);
  textos.forEach((linha, l) => {
    linha.forEach((texto, c) => {
      const m = de(l, c);
      const meio = (ys[l] + ys[l + 1]) / 2;
      if (texto === "✓") {
        const px = lado[c] === "centro" ? (xs[c] + xs[c + 1]) / 2 - 12 : lado[c] === "direita" ? xs[c + 1] - LADO - 24 : xs[c] + LADO;
        pecas.push(...marcar({ marca: "visto", x: px, y: meio - 10, largura: 24, altura: 20, espessura: 3, cor: escolhida < 0 || c === escolhida ? AZUL : TINTA, grupo }, 0));
        return;
      }
      pecas.push({ tipo: "texto", grupo, x: posto(c, m.largura), y: meio - m.altura / 2, texto, tamanho_fonte: letra(c), cor: texto === "–" ? CINZA : TINTA });
    });
    if (l < linhas.length - 1) risco(ys[l + 1], FIO, 1);
  });
  if (nota) pecas.push({ tipo: "texto", x: inicio.x + LADO, y: ys.at(-1) + 34, texto: equilibrar(nota, 560, 20), tamanho_fonte: 20, cor: CINZA });
  return { adicionar: [...inicio.pecas, ...pecas], relatorio: { linhas: linhas.length, colunas: n } };
}
