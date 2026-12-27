// Uma aba de versão antiga se recupera sozinha e uma aba aberta é avisada. Precisa de `npm run build -- --mode vercel`.
// Com --ar, confere também o espelho dos endereços antigos contra o site publicado.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium } from "playwright";
import espelho from "../endereco-antigo/_worker.js";

const tipos = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml" };
let sumido = "";
let voltaAoRecarregar = false;
let visitas = 0;
let pagina = await readFile("dist/index.html", "utf8");
const servidor = createServer(async (pedido, resposta) => {
  const caminho = new URL(pedido.url, "http://x").pathname;
  const enviar = (corpo, nome) => resposta.writeHead(200, { "content-type": tipos[nome.split(".").pop()] ?? "application/octet-stream" }).end(corpo);
  if (caminho === "/") {
    if (++visitas > 1 && voltaAoRecarregar) sumido = "";
    return enviar(pagina, "index.html");
  }
  try {
    if (sumido && caminho.includes(sumido)) throw new Error("sumiu");
    enviar(await readFile("dist" + caminho), caminho);
  } catch {
    // Mesma regra do vercel.json.
    const tipo = caminho.match(/^\/assets\/.*\.(js|css)$/)?.[1];
    if (tipo) return enviar(await readFile(`dist/recarregar.${tipo}`), `recarregar.${tipo}`);
    resposta.writeHead(404).end();
  }
});
await new Promise((pronto) => servidor.listen(0, "127.0.0.1", pronto));
const site = `http://127.0.0.1:${servidor.address().port}/`;
const navegador = await chromium.launch({ channel: "chrome" });
try {
  const aba = await navegador.newPage({ viewport: { width: 390, height: 800 } });
  sumido = "Landing-";
  voltaAoRecarregar = true;
  await aba.goto(site);
  await aba.getByRole("heading", { name: /Do rabisco/ }).waitFor({ timeout: 8000 });
  assert.equal(visitas, 2);
  voltaAoRecarregar = false;
  console.log("PASS aba com arquivo sumido recarrega uma vez e abre");

  sumido = "Landing-";
  visitas = 0;
  await aba.evaluate(() => sessionStorage.clear());
  await aba.reload();
  await aba.waitForTimeout(2500);
  assert.equal(visitas, 2);
  console.log("PASS arquivo que não volta não vira recarga sem fim");
  sumido = "";

  const outra = await navegador.newPage({ viewport: { width: 390, height: 800 } });
  await outra.clock.install();
  await outra.goto(site);
  await outra.clock.runFor(11 * 60_000);
  assert.equal(await outra.getByText("Saiu uma versão nova").count(), 0);
  const antiga = pagina;
  pagina = pagina.replace(/main-[\w-]+\.js/, "main-NOVA.js");
  await outra.clock.runFor(11 * 60_000);
  await outra.getByText("Saiu uma versão nova").waitFor({ timeout: 5000 });
  if (process.env.FOTO) await outra.screenshot({ path: process.env.FOTO });
  pagina = antiga;
  await outra.getByRole("button", { name: "Atualizar" }).click();
  await outra.getByRole("heading", { name: /Do rabisco/ }).waitFor();
  assert.equal(await outra.getByText("Saiu uma versão nova").count(), 0);
  console.log("PASS aba aberta é avisada e atualiza");
} finally {
  await navegador.close();
  servidor.close();
}

if (process.argv.includes("--ar")) {
  const pedir = (caminho, opcoes) => espelho.fetch(new Request("https://drawly-agu.pages.dev" + caminho, opcoes));
  const inicio = await pedir("/?quadro=x");
  const html = await inicio.text();
  assert.match(html, /do rabisco ao plano/);
  const arquivo = await pedir(html.match(/\/assets\/main-[\w-]+\.js/)[0]);
  assert.equal(arquivo.status, 200);
  assert.match(arquivo.headers.get("content-type"), /javascript/);
  assert.match(await (await pedir("/s/abc")).text(), /Convite para um Space/);
  assert.equal((await pedir("/", { method: "POST" })).status, 405);
  console.log("PASS endereço antigo entrega a versão da Vercel");
}
