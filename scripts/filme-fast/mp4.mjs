// Um MP4 mínimo: uma faixa H.264 e uma AAC, com o índice no começo para tocar enquanto baixa.
const u16 = (...v) => Buffer.from(v.flatMap((n) => [(n >> 8) & 255, n & 255]));
const u32 = (...v) => {
  const b = Buffer.alloc(v.length * 4);
  v.forEach((n, i) => b.writeUInt32BE(n >>> 0, i * 4));
  return b;
};
const caixa = (nome, ...partes) => {
  const corpo = Buffer.concat(partes.map((p) => Buffer.from(p)));
  return Buffer.concat([u32(corpo.length + 8), Buffer.from(nome, "latin1"), corpo]);
};
const cheia = (nome, versao, marcas, ...p) => caixa(nome, u32((versao << 24) | marcas), ...p);
const MATRIZ = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

export function embrulhar({ w, h, fps, avcC, quadros, video, som, audio }) {
  quadros.forEach(([, , n], i) => {
    if (n !== i) throw new Error(`Quadro ${n} fora de ordem na posição ${i}.`);
  });
  const ESCALA = 48000, porQuadro = ESCALA / fps, dura = quadros.length * porQuadro;
  const faixaV = { tamanhos: quadros.map((q) => q[0]), porPedaco: fps / 2 }, faixaA = { tamanhos: som.tamanhos, porPedaco: 24 };
  for (const f of [faixaV, faixaA]) {
    f.pedacos = [];
    for (let i = 0, em = 0; i < f.tamanhos.length; i += f.porPedaco) {
      const n = f.tamanhos.slice(i, i + f.porPedaco), t = n.reduce((a, b) => a + b, 0);
      f.pedacos.push({ de: em, t, n: n.length });
      em += t;
    }
  }
  // Meio segundo de imagem, meio de som, e assim por diante.
  const ordem = [];
  for (let i = 0; i < Math.max(faixaV.pedacos.length, faixaA.pedacos.length); i++) for (const [f, d] of [[faixaV, video], [faixaA, audio]]) if (f.pedacos[i]) ordem.push([f.pedacos[i], d]);
  const montar = (base) => {
    let em = base;
    for (const [p] of ordem) (p.em = em), (em += p.t);
    const tabela = (f, entrada, passo, extra = []) =>
      caixa("stbl", cheia("stsd", 0, 0, u32(1), entrada), cheia("stts", 0, 0, u32(1, f.tamanhos.length, passo)), ...extra,
        cheia("stsc", 0, 0, u32(...(f.pedacos.at(-1).n === f.porPedaco ? [1, 1, f.porPedaco, 1] : [2, 1, f.porPedaco, 1, f.pedacos.length, f.pedacos.at(-1).n, 1]))),
        cheia("stsz", 0, 0, u32(0, f.tamanhos.length), u32(...f.tamanhos)), cheia("stco", 0, 0, u32(f.pedacos.length), u32(...f.pedacos.map((p) => p.em))));
    const faixa = (id, tipo, cabeca, tb, d) =>
      caixa("trak", cheia("tkhd", 0, 3, u32(0, 0, id, 0, dura, 0, 0), u16(0, 0, tipo === "soun" ? 0x100 : 0, 0), MATRIZ, u32(tipo === "vide" ? w << 16 : 0, tipo === "vide" ? h * 65536 : 0)),
        caixa("mdia", cheia("mdhd", 0, 0, u32(0, 0, ESCALA, d), u16(0x55c4, 0)), cheia("hdlr", 0, 0, u32(0), Buffer.from(tipo), u32(0, 0, 0), Buffer.from("Drawly\0")),
          caixa("minf", cabeca, caixa("dinf", cheia("dref", 0, 0, u32(1), cheia("url ", 0, 1))), tb)));
    const avc1 = caixa("avc1", u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(w, h), u32(0x480000, 0x480000, 0), u16(1), Buffer.alloc(32), u16(24, 0xffff), caixa("avcC", avcC), caixa("colr", Buffer.from("nclx"), u16(1, COR, 1), [0]));
    const desc = (t, ...p) => {
      const c = Buffer.concat(p.map((x) => Buffer.from(x)));
      return Buffer.concat([Buffer.from([t, c.length]), c]);
    };
    const esds = cheia("esds", 0, 0, desc(3, u16(2), [0], desc(4, [0x40, 0x15, 0, 0, 0], u32(192000, 192000), desc(5, som.descricao)), desc(6, [2])));
    const mp4a = caixa("mp4a", u32(0), u16(0, 1), u32(0, 0), u16(2, 16, 0, 0), u32(48000 * 65536), esds);
    const chaves = quadros.flatMap(([, k], i) => (k ? [i + 1] : []));
    return caixa("moov", cheia("mvhd", 0, 0, u32(0, 0, ESCALA, dura, 0x10000), u16(0x100, 0), u32(0, 0), MATRIZ, u32(0, 0, 0, 0, 0, 0, 3)),
      faixa(1, "vide", cheia("vmhd", 0, 1, u16(0, 0, 0, 0)), tabela(faixaV, avc1, porQuadro, [cheia("stss", 0, 0, u32(chaves.length, ...chaves))]), dura),
      faixa(2, "soun", cheia("smhd", 0, 0, u16(0, 0)), tabela(faixaA, mp4a, 1024), som.tamanhos.length * 1024));
  };
  const inicio = caixa("ftyp", Buffer.from("isom"), u32(512), Buffer.from("isomiso2avc1mp41"));
  const moov = montar(inicio.length + montar(0).length + 8), dados = ordem.map(([p, d]) => d.subarray(p.de, p.de + p.t));
  return Buffer.concat([inicio, moov, u32(dados.reduce((s, d) => s + d.length, 8)), Buffer.from("mdat"), ...dados]);
}
const COR = 1;
