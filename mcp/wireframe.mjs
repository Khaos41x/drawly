import { lugarLivre, quebrar, rotear } from "./composicao.mjs";

const TELAS = { celular: { largura: 340, altura: 680 }, computador: { largura: 960, altura: 640 } };
const TINTA = "#1e1e1e";
const APAGADO = "#868e96";
const LETRA = 0.56;

const texto = (x, y, conteudo, tamanho = 16, extra = {}) => ({ tipo: "texto", x, y, texto: conteudo, tamanho_fonte: tamanho, ...extra });
const caixa = (x, y, largura, altura, extra = {}) => ({ tipo: "retangulo", x, y, largura, altura, espessura: 1.5, rugosidade: 1, ...extra });
const risco = (pontos, extra = {}) => ({ tipo: "linha", pontos, espessura: 1.5, rugosidade: 1, ...extra });
const linhas = (t) => t.split("\n").length;
/** Maior letra, até o tamanho pedido, que cabe em uma linha. */
const caber = (t, largura, tamanho) => Math.max(10, Math.min(tamanho, Math.floor(largura / (t.length * LETRA))));

function imagem(x, y, w, h) {
  return [caixa(x, y, w, h, { fundo: "#f1f3f5", preenchimento: "solido" }), risco([[x, y], [x + w, y + h]], { cor: "#ced4da" }), risco([[x + w, y], [x, y + h]], { cor: "#ced4da" })];
}

/** Cada bloco devolve seus itens e a altura que ocupa. */
const BLOCOS = {
  barra({ texto: t = "", itens = [] }, x, y, w, celular) {
    const saida = [texto(x, y + 6, t, caber(t || " ", w * 0.55, 22)), risco([[x, y + 48], [x + w, y + 48]], { cor: "#ced4da" })];
    if (celular || !itens.length)
      for (const k of [0, 8, 16]) saida.push(risco([[x + w - 26, y + 12 + k], [x + w, y + 12 + k]]));
    else {
      let fim = x + w;
      for (const item of [...itens].reverse()) {
        fim -= item.length * 16 * LETRA + 6;
        saida.push(texto(fim, y + 10, item, 16));
        fim -= 24;
      }
    }
    return { itens: saida, altura: 62 };
  },
  titulo: (b, x, y, w) => escrito(b.texto, x, y, w, 30),
  subtitulo: (b, x, y, w) => escrito(b.texto, x, y, w, 21),
  texto: (b, x, y, w) => escrito(b.texto, x, y, w, 16, { cor: "#495057" }),
  campo({ texto: t = "", exemplo = "" }, x, y, w) {
    return {
      itens: [
        ...(t ? [texto(x, y, t, caber(t, w, 15))] : []),
        caixa(x, y + (t ? 24 : 0), w, 42, { arredondado: true }),
        ...(exemplo ? [texto(x + 14, y + (t ? 24 : 0) + 11, exemplo, caber(exemplo, w - 28, 15), { cor: APAGADO })] : []),
      ],
      altura: t ? 66 : 42,
    };
  },
  busca({ texto: t = "Buscar" }, x, y, w) {
    return {
      itens: [
        caixa(x, y, w, 42, { arredondado: true }),
        { tipo: "elipse", x: x + 14, y: y + 12, largura: 13, altura: 13, espessura: 1.5 },
        risco([[x + 26, y + 24], [x + 32, y + 30]]),
        texto(x + 42, y + 11, t, caber(t, w - 56, 15), { cor: APAGADO }),
      ],
      altura: 42,
    };
  },
  botao({ texto: t = "OK", secundario, ref }, x, y, w, celular) {
    const largura = celular ? w : Math.min(w, Math.max(150, t.length * 18 * LETRA + 56));
    const cor = secundario ? {} : { fundo: TINTA, preenchimento: "solido", rugosidade: 0 };
    const tamanho = caber(t, largura - 24, 18);
    return {
      itens: [
        caixa(x, y, largura, 46, { arredondado: true, ref, ...cor }),
        texto(x + (largura - t.length * tamanho * 0.52) / 2, y + 23 - tamanho * 0.62, t, tamanho, { centro: x + largura / 2, ...(!secundario && { cor: "#ffffff" }) }),
      ],
      altura: 46,
    };
  },
  imagem: ({ altura }, x, y, w) => ({ itens: imagem(x, y, w, altura ?? Math.round(Math.min(w * 0.56, 260))), altura: altura ?? Math.round(Math.min(w * 0.56, 260)) }),
  lista({ itens = ["Item"], com_imagem }, x, y, w) {
    const passo = com_imagem ? 62 : 44;
    return {
      itens: itens.flatMap((item, i) => {
        const [titulo, detalhe] = item.split("\n");
        const topo = y + i * passo;
        const recuo = com_imagem ? 58 : 0;
        return [
          ...(com_imagem ? imagem(x, topo + 6, 44, 44) : []),
          texto(x + recuo, topo + (detalhe ? 5 : com_imagem ? 17 : 10), titulo, caber(titulo, w - recuo, 17)),
          ...(detalhe ? [texto(x + recuo, topo + (com_imagem ? 30 : 25), detalhe, caber(detalhe, w - recuo, 13), { cor: APAGADO })] : []),
          risco([[x, topo + passo - 1], [x + w, topo + passo - 1]], { cor: "#dee2e6", espessura: 1 }),
        ];
      }),
      altura: itens.length * passo,
    };
  },
  abas({ itens = ["Um", "Dois"] }, x, y, w) {
    const cada = w / itens.length;
    return {
      itens: [
        ...itens.map((t, i) => texto(x + i * cada, y, t, caber(t, cada - 8, 16), i ? { cor: APAGADO } : {})),
        risco([[x, y + 30], [x + w, y + 30]], { cor: "#dee2e6", espessura: 1 }),
        risco([[x, y + 30], [x + cada * 0.7, y + 30]], { espessura: 3 }),
      ],
      altura: 34,
    };
  },
  grafico({ texto: t = "", altura = 160 }, x, y, w) {
    const topo = y + (t ? 28 : 0);
    const forma = [0.72, 0.6, 0.66, 0.42, 0.5, 0.3, 0.34, 0.14];
    return {
      itens: [
        ...(t ? [texto(x, y, t, caber(t, w, 16))] : []),
        risco([[x, topo], [x, topo + altura], [x + w, topo + altura]]),
        risco(forma.map((v, i) => [x + 10 + ((w - 20) * i) / 7, topo + altura * v]), { espessura: 2.5, cor: "#e8590c" }),
      ],
      altura: altura + (t ? 28 : 0),
    };
  },
  numeros({ itens = ["0\nTotal"] }, x, y, w) {
    const cada = (w - 16 * (itens.length - 1)) / itens.length;
    return {
      itens: itens.flatMap((item, i) => {
        const [valor, nome = ""] = item.split("\n");
        const px = x + i * (cada + 16);
        return [texto(px, y, valor, caber(valor, cada, 32)), ...(nome ? [texto(px, y + 42, nome, caber(nome, cada, 14), { cor: APAGADO })] : [])];
      }),
      altura: 64,
    };
  },
  tabela({ colunas = ["Nome"], linhas: corpo = [] }, x, y, w) {
    const cada = w / colunas.length;
    const celula = (t, i, py, extra) => texto(x + i * cada, py, t, caber(t || " ", cada - 10, 15), extra);
    return {
      itens: [
        ...colunas.map((t, i) => celula(t, i, y, { cor: APAGADO })),
        ...corpo.flatMap((l, n) => l.slice(0, colunas.length).map((t, i) => (t ? celula(t, i, y + 38 + n * 36) : null)).filter(Boolean)),
        ...[0, ...corpo.map((_, n) => n + 1)].map((n) => risco([[x, y + 28 + n * 36], [x + w, y + 28 + n * 36]], { cor: "#dee2e6", espessura: 1 })),
      ],
      altura: 30 + corpo.length * 36,
    };
  },
  espaco: ({ altura = 32 }) => ({ itens: [], altura }),
};
export const TIPOS_DE_BLOCO = Object.keys(BLOCOS);

function escrito(conteudo = "", x, y, w, tamanho, extra) {
  const pronto = quebrar(conteudo, w, tamanho);
  return { itens: [texto(x, y, pronto, tamanho, extra)], altura: linhas(pronto) * tamanho * 1.25 };
}

function empilhar(blocos, x, y, w, celular, nome) {
  const itens = [];
  let topo = y;
  for (const b of blocos) {
    let altura = 0;
    if (b.tipo === "colunas") {
      const quantas = celular && b.colunas.length > 2 ? 1 : b.colunas.length;
      const cada = (w - 28 * (quantas - 1)) / quantas;
      b.colunas.forEach((coluna, i) => {
        const parte = empilhar(coluna, x + (quantas === 1 ? 0 : i * (cada + 28)), topo + (quantas === 1 ? altura : 0), cada, celular, nome);
        itens.push(...parte.itens);
        altura = quantas === 1 ? altura + parte.altura + 18 : Math.max(altura, parte.altura);
      });
    } else {
      const ref = b.tipo === "botao" ? `botao:${nome}/${b.texto}` : undefined;
      const parte = BLOCOS[b.tipo]({ ...b, ref }, x, topo, w, celular);
      itens.push(...parte.itens);
      altura = parte.altura;
    }
    topo += altura + (b.tipo === "titulo" ? 10 : 18);
  }
  return { itens, altura: topo - y - 18 };
}

export async function desenharTelas(elementos, { titulo, telas, fluxo = [], x, y }, medir) {
  const nomes = telas.map((t) => t.nome);
  if (new Set(nomes).size < nomes.length) throw new Error("Há telas com o mesmo nome.");
  const base = lugarLivre(elementos);
  let [px, py] = [x ?? base.x, (y ?? base.y) + (titulo ? 120 : 0) + 50];
  const itens = titulo ? [texto(px, y ?? base.y, titulo, 52)] : [];
  const molduras = [];
  for (const [i, tela] of telas.entries()) {
    const aparelho = tela.aparelho ?? "celular";
    const celular = aparelho === "celular";
    const { largura, altura: minima } = TELAS[aparelho];
    const margem = celular ? 24 : 36;
    const topo = py + (fluxo.length && telas.length > 2 ? [0, 90, 30][i % 3] : 0);
    const miolo = empilhar(tela.blocos, px + margem, topo + margem + (celular ? 14 : 0), largura - margem * 2, celular, tela.nome);
    const rodape = tela.menu?.length ? 64 : 0;
    const altura = Math.max(minima, miolo.altura + margem * 2 + (celular ? 14 : 0) + rodape);
    itens.push(texto(px, topo - 42, tela.nome, 24), caixa(px, topo, largura, altura, { ref: `tela:${tela.nome}`, arredondado: true, espessura: 2.5 }));
    if (celular) itens.push(risco([[px + largura / 2 - 34, topo + 14], [px + largura / 2 + 34, topo + 14]], { espessura: 4, cor: "#ced4da" }));
    itens.push(...miolo.itens);
    if (rodape) {
      const cada = largura / tela.menu.length;
      itens.push(risco([[px, topo + altura - rodape], [px + largura, topo + altura - rodape]], { cor: "#ced4da" }));
      tela.menu.forEach((t, k) => {
        const tamanho = caber(t, cada - 10, 14);
        itens.push(
          { tipo: "elipse", x: px + cada * (k + 0.5) - 8, y: topo + altura - rodape + 10, largura: 16, altura: 16, espessura: 1.5, ...(k === 0 && { fundo: TINTA, preenchimento: "solido" }) },
          texto(px + cada * (k + 0.5), topo + altura - rodape + 32, t, tamanho, { centro: px + cada * (k + 0.5), ...(k && { cor: APAGADO }) }),
        );
      });
    }
    molduras.push({ x: px, y: topo, largura, altura, nome: tela.nome });
    px += largura + (fluxo.length ? 190 : 110);
  }
  const centrados = itens.filter((i) => i.centro !== undefined);
  const escritos = fluxo.map((f) => f.texto && { texto: quebrar(f.texto, 130, 16), tamanho_fonte: 16 });
  const medidas = await medir([...centrados, ...escritos.filter(Boolean)].map(({ texto: t, tamanho_fonte }) => ({ texto: t, tamanho_fonte })));
  centrados.forEach((i, k) => {
    i.x = i.centro - medidas[k].largura / 2;
    delete i.centro;
  });

  const refs = new Set(itens.map((i) => i.ref).filter(Boolean));
  let k = centrados.length;
  const ligacoes = fluxo.map((f, i) => {
    for (const nome of [f.de, f.para]) if (!nomes.includes(nome)) throw new Error(`Não existe a tela "${nome}". As telas são: ${nomes.join(", ")}.`);
    if (f.de === f.para) throw new Error(`O fluxo de "${f.de}" volta para ela mesma.`);
    if (f.botao && !refs.has(`botao:${f.de}/${f.botao}`)) throw new Error(`A tela "${f.de}" não tem um botão "${f.botao}".`);
    return { de: nomes.indexOf(f.de), para: nomes.indexOf(f.para), rotulo: escritos[i] && medidas[k++] };
  });
  const rotas = rotear(molduras, ligacoes);
  fluxo.forEach((f, i) =>
    itens.push({
      tipo: "seta",
      de: f.botao ? `botao:${f.de}/${f.botao}` : `tela:${f.de}`,
      para: `tela:${f.para}`,
      curva: rotas[i].curva,
      cor: "#e8590c",
      ...(escritos[i] ?? {}),
    }),
  );
  return { adicionar: itens, relatorio: { telas: nomes, setas_que_atravessam: fluxo.filter((_, i) => rotas[i].atravessa).map((f) => `${f.de} → ${f.para}`) } };
}
