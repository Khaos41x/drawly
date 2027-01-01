// node scripts/filme-fast/gravar.mjs video <pasta> [largura] [amostras] [abas] [pausa em ms por quadro]
// O padrão é leve: 1080p, uma aba e folga para a placa de vídeo. Em 4K com várias abas o computador trava.
// node scripts/filme-fast/gravar.mjs folha <saida.png> <de> <ate> <quantos> [colunas]
import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { embrulhar } from "./mp4.mjs";
const [modo, saida, ...resto] = process.argv.slice(2);
const aqui = new URL("./", import.meta.url), raiz = new URL("../../", import.meta.url);
const tipos = { html: "text/html", js: "text/javascript", json: "application/json", png: "image/png", svg: "image/svg+xml", webp: "image/webp", woff2: "font/woff2" };
const pedacos = new Map();
const servidor = createServer(async (q, r) => {
  const nome = decodeURIComponent(new URL(q.url, "http://x").pathname);
  if (q.method === "POST") {
    const partes = [];
    for await (const p of q) partes.push(p);
    pedacos.set(nome.slice(8), Buffer.concat(partes));
    return r.end();
  }
  try {
    const dados = readFileSync(nome.startsWith("/public/") ? new URL(`.${nome}`, raiz) : new URL(nome === "/" ? "index.html" : `.${nome}`, aqui));
    r.writeHead(200, { "content-type": tipos[nome.split(".").at(-1)] ?? "text/html" }).end(dados);
  } catch {
    r.writeHead(404).end();
  }
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const url = `http://localhost:${servidor.address().port}/`;
const navegador = await chromium.launch({ channel: "chrome", args: ["--disable-gpu-vsync"] });
export async function abrir(w, h, n) {
  const p = await navegador.newPage({ viewport: { width: 1280, height: 720 } });
  p.on("pageerror", (e) => console.log("ERRO", e.message));
  p.on("console", (m) => m.type() === "error" && console.log("console", m.text()));
  await p.goto(`${url}?w=${w}&h=${h}&n=${n}`);
  await p.waitForFunction(() => window.pronto, null, { timeout: 30000 });
  return p;
}
try {
  if (modo === "plano") {
    const p = await abrir(640, 360, 8);
    console.log(await p.evaluate(() => filme.planos.enxame.mao.map((m, i) => `Otto ${i + 1}: ` + m.trechos.filter((s) => s.tarefa).map((s) => `${(s.t0 + 14).toFixed(1)}-${(s.t1 + 14).toFixed(1)} ${s.tarefa.nome} (${s.tarefa.inicio.map(Math.round)})`).join(" | ")).join("\n")));
  }
  if (modo === "folha") {
    const [de, ate, quantos, colunas = 3] = resto.map(Number);
    const p = await abrir(1920, 1080, 64);
    const t = Date.now();
    const png = await p.evaluate(([de, ate, n, cols]) => {
      const w = Math.floor(1920 / cols), h = Math.round((w * 9) / 16), k = Object.assign(document.createElement("canvas"), { width: w * cols, height: h * Math.ceil(n / cols) }), c = k.getContext("2d");
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? de + ((ate - de) * i) / (n - 1) : de;
        filme.quadro(t);
        c.drawImage(filme.tela, (i % cols) * w, Math.floor(i / cols) * h, w - 2, h - 2);
        c.fillStyle = "#f0f";
        c.font = "13px sans-serif";
        c.fillText(t.toFixed(2), (i % cols) * w + 6, Math.floor(i / cols) * h + 16);
      }
      return k.toDataURL("image/png");
    }, [de, ate, quantos, colunas]);
    writeFileSync(saida, Buffer.from(png.split(",")[1], "base64"));
    console.log("ms por quadro", Math.round((Date.now() - t) / quantos));
  }
  if (modo === "video") {
    const [w, n] = [Number(resto[0] ?? 1920), Number(resto[1] ?? 32)], FPS = 60, h = (w * 9) / 16;
    const saidas = [{ w, h, mbps: w > 2000 ? 42 : 12, codec: "avc1.640034" }, ...(w > 2000 ? [{ w: 1920, h: 1080, mbps: 12, codec: "avc1.64002a" }] : [])];
    const t = Date.now(), abas = Number(resto[2] ?? 1), pausa = Number(resto[3] ?? 60), total = 33 * FPS, paginas = await Promise.all(Array.from({ length: abas }, () => abrir(w, h, n)));
    const som = await paginas[0].evaluate(() => filme.sonorizar());
    console.log("som (rms, pico):", som.nivel.map((x) => x.join("/")).join(" "));
    // Trechos de dois segundos, distribuídos entre as abas.
    const trechos = Array.from({ length: Math.ceil(total / 120) }, (_, i) => [i * 120, Math.min(total, (i + 1) * 120)]), feitos = [];
    await Promise.all(paginas.map(async (p) => {
      for (let t; (t = trechos.shift()); ) feitos.push([t[0], await p.evaluate(([a, b, f, s, p]) => filme.filmar(a, b, f, s, p), [...t, FPS, saidas, pausa])]);
    }));
    feitos.sort((a, b) => a[0] - b[0]);
    saidas.forEach((s, i) => {
      const arquivo = `${saida}/drawly-fast-${s.h}p.mp4`;
      const mp4 = embrulhar({ ...s, fps: FPS, avcC: feitos[0][1][i].descricao, quadros: feitos.flatMap(([, v]) => v[i].partes), video: Buffer.concat(feitos.map(([de]) => pedacos.get(`${de}/${i}`))), som, audio: pedacos.get("som/0") });
      writeFileSync(arquivo, mp4);
      console.log(arquivo, (mp4.length / 1e6).toFixed(1), "MB");
    });
    console.log("segundos", Math.round((Date.now() - t) / 1000));
  }
} finally {
  await navegador.close();
  servidor.close();
}
