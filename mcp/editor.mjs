import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const ORIGEM = "https://drawly.invalid";
const OCIOSO_MS = 5 * 60 * 1000;
const aqui = path.dirname(fileURLToPath(import.meta.url));
// No pacote do npm o motor e as fontes já vêm prontos; no repositório, saem do node_modules.
const pronto = path.join(aqui, "pagina.pronta.js");
const empacotado = existsSync(pronto);
const fontes = path.resolve(aqui, empacotado ? "fontes" : "../node_modules/@excalidraw/excalidraw/dist/prod/fonts");

let codigo;
let aberto;
let relogio;

export async function empacotar() {
  if (empacotado) return readFile(pronto, "utf8");
  const { build } = await import("esbuild");
  const { outputFiles } = await build({
    entryPoints: [path.join(aqui, "pagina.js")],
    bundle: true,
    write: false,
    outdir: "saida",
    format: "iife",
    target: "chrome120",
    conditions: ["production"],
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
    loader: { ".woff2": "empty" },
    logLevel: "silent",
  });
  return outputFiles.find((f) => f.path.endsWith(".js")).text;
}

async function lancar() {
  const caminho = process.env.DRAWLY_MCP_NAVEGADOR;
  if (caminho) return chromium.launch({ executablePath: caminho });
  for (const channel of ["chrome", "msedge"])
    try {
      return await chromium.launch({ channel });
    } catch {
      // Tenta o próximo navegador instalado.
    }
  throw new Error("Não encontrei Chrome nem Edge. Informe o caminho em DRAWLY_MCP_NAVEGADOR.");
}

async function abrir() {
  codigo ??= await empacotar();
  const navegador = await lancar();
  try {
    return { navegador, pagina: await preparar(navegador) };
  } catch (erro) {
    await navegador.close();
    throw erro;
  }
}

async function preparar(navegador) {
  const pagina = await navegador.newPage();
  // Página isolada: só o pacote e as fontes locais, nenhum acesso à internet.
  await pagina.route("**/*", async (rota) => {
    const url = new URL(rota.request().url());
    if (url.origin !== ORIGEM) return rota.abort();
    if (url.pathname === "/")
      return rota.fulfill({
        contentType: "text/html",
        body: `<!doctype html><meta charset="utf-8"><script>window.EXCALIDRAW_ASSET_PATH="${ORIGEM}/"</script><script src="/editor.js"></script>`,
      });
    if (url.pathname === "/editor.js") return rota.fulfill({ contentType: "text/javascript", body: codigo });
    const arquivo = path.resolve(fontes, `.${decodeURIComponent(url.pathname).replace(/^\/fonts/, "")}`);
    if (!arquivo.startsWith(fontes + path.sep)) return rota.abort();
    try {
      return await rota.fulfill({ contentType: "font/woff2", body: await readFile(arquivo) });
    } catch {
      return rota.fulfill({ status: 404 });
    }
  });
  await pagina.goto(ORIGEM);
  await pagina.waitForFunction(() => Boolean(window.drawly));
  navegador.on("disconnected", () => (aberto = undefined));
  return pagina;
}

export async function fecharEditor() {
  clearTimeout(relogio);
  const atual = aberto;
  aberto = undefined;
  if (atual) await atual.then(({ navegador }) => navegador.close()).catch(() => undefined);
}

async function chamar(funcao, dados) {
  clearTimeout(relogio);
  aberto ??= abrir().catch((erro) => {
    aberto = undefined;
    throw erro;
  });
  const { pagina } = await aberto;
  try {
    return await pagina.evaluate(([nome, argumento]) => window.drawly[nome](argumento), [funcao, dados]);
  } catch (erro) {
    throw new Error(erro.message.replace(/^page\.evaluate: (\w*Error: )?/, "").split("\n    at ")[0]);
  } finally {
    clearTimeout(relogio);
    relogio = setTimeout(fecharEditor, OCIOSO_MS);
    relogio.unref();
  }
}
export const decompor = (dados) => chamar("decompor", dados);
export const dimensoes = (base64) => chamar("dimensoes", base64);
export const medir = (textos) => chamar("medir", textos);
/** A foto com os contornos por cima, para quem os traçou conferir. */
export async function contornar(jpeg, objetos) {
  const { largura: width, altura: height } = await chamar("dimensoes", jpeg);
  const { navegador } = await aberto;
  const pagina = await navegador.newPage({ viewport: { width, height } });
  try {
    await pagina.route("**/*", (rota) => rota.abort());
    await pagina.setContent('<style>body{margin:0}img,svg{position:absolute;inset:0}</style><img><svg width="100%" height="100%"></svg>');
    await pagina.evaluate(
      async ({ jpeg, objetos }) => {
        const img = document.querySelector("img");
        img.src = `data:image/jpeg;base64,${jpeg}`;
        await img.decode();
        objetos.forEach(({ nome, contorno }, i) => {
          const cor = `hsl(${(i * 137) % 360} 100% 45%)`;
          const novo = (tipo, atributos) => {
            const e = document.createElementNS("http://www.w3.org/2000/svg", tipo);
            for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
            return document.querySelector("svg").appendChild(e);
          };
          const pontos = contorno.map(([x, y]) => [x * innerWidth, y * innerHeight]);
          novo("polygon", { points: pontos.join(" "), fill: "none", stroke: cor, "stroke-width": 3 });
          novo("text", { x: pontos[0][0], y: pontos[0][1] + 20, fill: cor, "font-size": 20, "font-weight": 700, stroke: "#fff", "stroke-width": 4, "paint-order": "stroke" }).textContent = nome;
        });
      },
      { jpeg, objetos },
    );
    return (await pagina.screenshot({ type: "png" })).toString("base64");
  } finally {
    await pagina.close();
  }
}
/** Um PDF com uma imagem por página, sem acesso à internet. */
export async function gerarPdf(imagens) {
  await chamar("medir", []);
  const { navegador } = await aberto;
  const pagina = await navegador.newPage();
  try {
    await pagina.route("**/*", (rota) => rota.abort());
    await pagina.setContent(
      `<style>@page{size:1280px 720px;margin:0}body{margin:0}img{display:block;width:1280px;height:720px;break-after:page}img:last-child{break-after:auto}</style>${imagens
        .map((png) => `<img src="data:image/png;base64,${png}">`)
        .join("")}`,
    );
    return await pagina.pdf({ width: "1280px", height: "720px", printBackground: true });
  } finally {
    await pagina.close();
  }
}
export const compor = (dados) => chamar("compor", dados);
export const fotografar = (dados) => chamar("fotografar", dados);
