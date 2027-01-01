// A trilha inteira é sintetizada aqui: nenhum arquivo de áudio, nenhum direito de ninguém.
// O chiado do lápis vem da velocidade de cada mão, e cada mão soa do lado em que está.
import { ondeEsta } from "./mundo.js";
const HZ = 48000;
const nota = (m) => 440 * 2 ** ((m - 69) / 12);
const sorteio = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

export async function compor({ sozinho, enxame }, dura) {
  const a = new OfflineAudioContext(2, HZ * dura, HZ), azar = sorteio(77);
  const ruido = a.createBuffer(1, HZ * 2, HZ);
  ruido.getChannelData(0).forEach((_, i, d) => (d[i] = azar() * 2 - 1));
  const no = (tipo, props = {}, para) => {
    const n = a[`create${tipo}`]();
    for (const [k, v] of Object.entries(props)) n[k] instanceof AudioParam ? (n[k].value = v) : (n[k] = v);
    if (para) n.connect(para);
    return n;
  };
  const limite = no("DynamicsCompressor", { threshold: -12, ratio: 4, attack: 0.004, release: 0.18, knee: 8 }, a.destination);
  const mesa = no("Gain", { gain: 0.9 }, limite);
  const sala = no("Convolver", {}, no("Gain", { gain: 0.5 }, mesa));
  const eco = a.createBuffer(2, HZ * 3.4, HZ);
  for (const canal of [0, 1]) {
    const d = eco.getChannelData(canal);
    let baixo = 0;
    for (let i = 0; i < d.length; i++) {
      const q = i / d.length;
      baixo += ((azar() * 2 - 1) - baixo) * (0.55 - 0.45 * q);
      d[i] = baixo * (1 - q) ** 3.2 * Math.min(1, i / 600);
    }
  }
  sala.buffer = eco;
  // Tudo que é musical abaixa um pouco a cada batida do bumbo.
  const musica = no("Gain", {}, mesa);
  const saida = (lado, seco, molhado, para = musica) => {
    const p = no("StereoPanner", { pan: lado });
    p.connect(no("Gain", { gain: seco }, para));
    if (molhado) p.connect(no("Gain", { gain: molhado }, sala));
    return p;
  };
  const envelope = (para, t, sobe, pico, cai) => {
    const g = no("Gain", { gain: 0 }, para);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(pico, t + sobe);
    g.gain.exponentialRampToValueAtTime(0.0001, t + sobe + cai);
    return g;
  };
  const onda = (tipo, f, t, fim, para, desafina = 0) => {
    const o = no("Oscillator", { type: tipo, frequency: f, detune: desafina }, para);
    o.start(t);
    o.stop(Math.min(dura, fim));
    return o;
  };
  const sopro = (t, d, para) => {
    const s = no("BufferSource", { buffer: ruido, loop: true }, para);
    s.start(t, azar());
    s.stop(Math.min(dura, t + d));
    return s;
  };
  /** Tecla macia: feltro no ataque e um corpo que some. */
  const tecla = (t, m, forca = 0.2, lado = 0, cai = 1.6, sala_ = 0.5) => {
    const s = saida(lado, 1, sala_), f = nota(m);
    onda("sine", f, t, t + cai + 0.1, envelope(s, t, 0.006, forca, cai));
    onda("triangle", f, t, t + cai * 0.6, envelope(s, t, 0.004, forca * 0.35, cai * 0.45), 4);
    onda("sine", f * 2.005, t, t + 0.5, envelope(s, t, 0.003, forca * 0.3, 0.35));
    onda("sine", f * 5.02, t, t + 0.12, envelope(s, t, 0.002, forca * 0.12, 0.07));
  };
  const cama = (t, d, notas, forca = 0.05, brilho = 900) => {
    const filtro = no("BiquadFilter", { type: "lowpass", frequency: brilho * 0.4, Q: 0.4 });
    filtro.frequency.setValueAtTime(brilho * 0.4, t);
    filtro.frequency.linearRampToValueAtTime(brilho, t + d * 0.6);
    const g = no("Gain", { gain: 0 });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(forca, t + Math.min(0.5, d * 0.3));
    g.gain.setValueAtTime(forca, t + d - 0.1);
    g.gain.linearRampToValueAtTime(0, Math.min(dura, t + d + 0.5));
    filtro.connect(g);
    g.connect(saida(0, 1, 0.6));
    notas.forEach((m, i) => [-7, 7].forEach((c) => onda("sawtooth", nota(m), t, t + d + 0.5, no("StereoPanner", { pan: (i % 2 ? 1 : -1) * 0.5 * Math.sign(c) }, filtro), c)));
  };
  const bumbo = (t, forca = 0.7) => {
    const o = onda("sine", 120, t, t + 0.4, envelope(mesa, t, 0.002, forca, 0.3));
    o.frequency.setValueAtTime(135, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.09);
    musica.gain.setValueAtTime(0.62, t);
    musica.gain.linearRampToValueAtTime(1, t + 0.26);
  };
  const grave = (t, m, d, forca = 0.3) => {
    const f = no("BiquadFilter", { type: "lowpass", frequency: 420 }, envelope(musica, t, 0.01, forca, d));
    onda("triangle", nota(m), t, t + d + 0.05, f);
    onda("sine", nota(m - 12), t, t + d + 0.05, f);
  };
  const chiado = (t, f, d, forca, lado = 0) => sopro(t, d + 0.02, no("BiquadFilter", { type: "highpass", frequency: f }, envelope(saida(lado, 1, 0.08), t, 0.001, forca, d)));
  const estouro = (t, forca = 0.9) => {
    const o = onda("sine", 60, t, t + 2.4, envelope(mesa, t, 0.004, forca, 2.2));
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(33, t + 0.5);
    sopro(t, 1.2, no("BiquadFilter", { type: "lowpass", frequency: 1400 }, envelope(saida(0, 1, 0.9), t, 0.002, 0.16, 0.9)));
  };
  /** Ar passando: sobe até o corte e corta. */
  const vento = (t0, t1, forca = 0.12, de = 300, ate = 4200) => {
    const f = no("BiquadFilter", { type: "bandpass", Q: 0.9, frequency: de });
    f.frequency.setValueAtTime(de, t0);
    f.frequency.exponentialRampToValueAtTime(ate, t1);
    const g = no("Gain", { gain: 0 }, saida(0, 1, 0.5));
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(forca, t1 - 0.02);
    g.gain.linearRampToValueAtTime(0, t1 + 0.05);
    f.connect(g);
    sopro(t0, t1 - t0 + 0.1, f);
  };
  const clique = (t, forca = 0.3, f = 2100) => {
    sopro(t, 0.03, no("BiquadFilter", { type: "bandpass", frequency: f, Q: 1.4 }, envelope(saida(0, 1, 0.15, mesa), t, 0.001, forca, 0.016)));
    onda("sine", f * 0.35, t, t + 0.06, envelope(saida(0, 1, 0.1, mesa), t, 0.001, forca * 0.5, 0.04));
  };

  // O lápis
  const lapis = (plano, inicio, ate, forca, aqui = (t) => t) => {
    plano.mao.forEach((_, i) => {
      const passo = 0.01, n = Math.floor((ate - inicio) / passo), ganho = new Float32Array(n), lado = new Float32Array(n);
      let antes = null, v = 0;
      for (let k = 0; k < n; k++) {
        const { p, risca } = ondeEsta(plano, i, aqui(inicio + k * passo));
        const vel = antes ? Math.hypot(p[0] - antes[0], p[1] - antes[1]) / passo : 0;
        v += ((risca > 0.5 ? Math.min(1, vel / 700) : 0) - v) * 0.3;
        ganho[k] = v * forca * (0.75 + 0.25 * azar());
        lado[k] = Math.max(-0.8, Math.min(0.8, (p[0] - 640) / 800));
        antes = p;
      }
      ganho[n - 1] = 0;
      const pan = no("StereoPanner");
      pan.pan.setValueCurveAtTime(lado, inicio, ate - inicio);
      pan.connect(no("Gain", { gain: 1 }, mesa));
      pan.connect(no("Gain", { gain: 0.12 }, sala));
      const g = no("Gain", { gain: 0 }, pan);
      g.gain.setValueCurveAtTime(ganho, inicio, ate - inicio);
      sopro(inicio, ate - inicio, no("BiquadFilter", { type: "bandpass", frequency: 2600 + i * 420, Q: 0.8 }, no("BiquadFilter", { type: "highpass", frequency: 1200 }, g)));
    });
  };
  lapis(sozinho, 2.15, 5.95, 0.5, (t) => t - 2.15);
  lapis(enxame, 14, 23.2, 0.2, (t) => t - 13.4);

  // Você tem uma ideia.
  tecla(0.3, 69, 0.2, -0.1, 2.4, 0.9);
  tecla(1.3, 76, 0.13, 0.2, 2.2, 0.9);
  cama(0.2, 7.4, [45, 52, 57], 0.022, 500);
  // O Otto desenha.
  [[2, 57], [2.5, 64], [3, 69], [3.75, 71], [4, 60], [4.5, 64], [5, 72], [5.5, 71]].forEach(([t, m], i) => tecla(t, m, i % 4 ? 0.11 : 0.17, i % 2 ? 0.3 : -0.3, 1.5, 0.7));
  grave(2, 33, 1.9, 0.2);
  grave(4, 36, 1.9, 0.2);
  // E se ele fosse seis?
  tecla(6.1, 65, 0.16, 0, 2, 0.9);
  tecla(6.1, 72, 0.1, 0.2, 2, 0.9);
  vento(6.9, 8, 0.05, 200, 1800);
  // O campo
  for (let t = 8; t < 11.5; t += 0.5) bumbo(t, t < 10 ? 0.34 : 0.5);
  for (let t = 8; t < 11.75; t += 0.25) grave(t, t < 10 ? 41 : 43, 0.2, 0.13);
  cama(8, 3.6, [53, 57, 60, 64], 0.02, 700);
  for (let i = 0; i < 27; i++) clique(8.37 + (i * 1.1) / 27 + azar() * 0.012, 0.07 + azar() * 0.05, 2600 + azar() * 900);
  clique(10, 0.5, 1800);
  [67, 74, 79, 86].forEach((m, i) => tecla(10.02 + i * 0.045, m, 0.15, i * 0.2 - 0.3, 1.5, 0.9));
  vento(10.4, 12, 0.2, 180, 7000);
  clique(11.5, 0.5, 1500);
  // Um vira seis
  estouro(12, 0.62);
  [57, 64, 69, 72, 76, 81].forEach((m, i) => tecla(12 + i * 0.035, m, 0.2, [0, 0.5, 0.7, 0.3, -0.4, -0.7][i], 2.2, 1));
  cama(12, 1.9, [45, 57, 60, 64, 71], 0.045, 1700);
  vento(13.1, 14, 0.22, 300, 8000);
  // As seis mãos
  const acordes = [[41, [65, 69, 72, 76]], [45, [64, 69, 72, 79]], [36, [64, 67, 72, 76]], [43, [62, 67, 71, 78]], [41, [65, 69, 72, 79]]];
  estouro(14, 0.6);
  acordes.forEach(([baixo, notas], c) => {
    const t = 14 + c * 2;
    cama(t, 1.95, notas.map((m) => m - 12), 0.032 + c * 0.003, 1100 + c * 350);
    for (let k = 0; k < 16; k++) {
      const s = t + k * 0.125;
      if (k % 4 === 0) bumbo(s, 0.72);
      if (k % 8 === 4) sopro(s, 0.2, no("BiquadFilter", { type: "bandpass", frequency: 1900, Q: 0.7 }, envelope(saida(0, 1, 0.35), s, 0.001, 0.15, 0.13)));
      chiado(s, 8500, k % 4 === 2 ? 0.07 : 0.025, k % 4 === 2 ? 0.05 : 0.02, k % 2 ? 0.3 : -0.3);
      if (k % 2 === 0 || k % 8 === 7) grave(s, baixo + (k % 8 === 7 ? 12 : 0), 0.17, 0.26);
      const m = notas[[0, 2, 1, 3, 2, 0, 3, 1][k % 8]] + (k % 8 > 4 ? 12 : 0);
      tecla(s, m, (k % 4 ? 0.05 : 0.085) * (1 + c * 0.1), Math.sin(k * 1.7) * 0.6, 0.45, 0.35);
    }
  });
  for (const t of [15.5, 17, 18.5, 20]) {
    vento(t - 0.35, t, 0.09, 500, 5000);
    clique(t, 0.16, 900);
  }
  // As cinco voltam para dentro do Otto
  [88, 84, 81, 76, 72].forEach((m, i) => tecla(23.55 + i * 0.09, m, 0.12, 0.6 - i * 0.2, 1.1, 0.8));
  estouro(24, 0.5);
  [57, 64, 69, 72].forEach((m) => tecla(24, m, 0.15, 0, 2.6, 1));
  cama(24, 1.8, [45, 57, 64, 69], 0.03, 900);
  // Seis mãos. Um só desenho.
  [[26, [53, 60, 69]], [27, [55, 62, 71]]].forEach(([t, ms]) => (ms.forEach((m, i) => tecla(t, m, 0.17, (i - 1) * 0.3, 1.8, 0.9)), grave(t, ms[0] - 12, 0.9, 0.25)));
  vento(27.3, 28, 0.08, 300, 3500);
  // Drawly
  estouro(28, 0.55);
  cama(28, 3.4, [48, 55, 60, 64, 71], 0.036, 1500);
  [48, 60, 64, 67, 72].forEach((m, i) => tecla(28 + i * 0.03, m, 0.17, (i - 2) * 0.25, 3.2, 1));
  sopro(28.95, 1, no("BiquadFilter", { type: "bandpass", frequency: 3000, Q: 0.8 }, (() => {
    const g = no("Gain", { gain: 0 }, saida(0.1, 1, 0.15, mesa));
    g.gain.setValueCurveAtTime(Float32Array.from({ length: 60 }, (_, i) => Math.sin((i / 59) * Math.PI) * 0.22 * (0.7 + 0.3 * azar())), 28.95, 1);
    return g;
  })()));
  [79, 84, 88].forEach((m, i) => tecla(30 + i * 0.08, m, 0.12, i * 0.3 - 0.3, 2.4, 1));

  const som = await a.startRendering();
  let pico = 0;
  for (const c of [0, 1]) for (const v of som.getChannelData(c)) pico = Math.max(pico, Math.abs(v));
  const fade = HZ * 0.6;
  for (const c of [0, 1]) {
    const d = som.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] *= (0.89 / pico) * Math.min(1, (d.length - i) / fade);
  }
  return som;
}
