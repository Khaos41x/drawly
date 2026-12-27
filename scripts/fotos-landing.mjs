// Tira as fotos da página inicial no próprio Drawly, com dados fictícios:
//   node scripts/servidor-local.mjs   e   npx vite --mode teste-local --port 5199
//   node scripts/fotos-landing.mjs
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, devices } from "playwright";
import { arquivoDoIcone } from "../mcp/icones.mjs";
import { caixa, cena, entrar, seta } from "./dados-locais.mjs";

const API = "http://127.0.0.1:54321";
const SITE = "http://127.0.0.1:5199/";
const PASTA = "src/landing";
mkdirSync(PASTA, { recursive: true });
const ana = await entrar(API, "ana");
const marca = (forma, id) => ({
  ...forma, id: crypto.randomUUID(), type: "image", fileId: `icone-${id}`, status: "saved", scale: [1, 1], crop: null, boundElements: [], roundness: null, strokeColor: "transparent", backgroundColor: "transparent",
  x: forma.x + 14, y: forma.y + forma.height / 2 - 13, width: 26, height: 26,
});
async function quadro(dx = 0, dy = 0) {
  const c = (t, x, y, ...r) => caixa(t, x + dx, y + dy, ...r);
  const cliente = c("Cliente", 0, 40, 140, 66, { type: "ellipse" }), site = c("Site", 230, 20, 150, 66), api = c("API da loja", 480, 100, 176, 78, { strokeColor: "#1971c2", backgroundColor: "#dbe4ff" });
  const bot = c("Bot do Discord", 90, 210, 256, 66), banco = c("Postgres", 420, 310, 186, 66), stripe = c("Stripe", 750, 250, 160, 66);
  const [[f1], [f2], [f3], [f4]] = [site, bot, banco, stripe];
  const id = crypto.randomUUID();
  const q = await ana.rpc("criar_quadro", { p_id: id, p_titulo: "Loja de camisetas", p_operacao_id: crypto.randomUUID(), p_pasta_id: null });
  for (const icone of ["react", "discord", "postgresql", "stripe"]) {
    const { id: arquivo, tipo, base64 } = arquivoDoIcone(icone);
    const bytes = Buffer.from(base64, "base64"), hash = createHash("sha256").update(bytes).digest("hex");
    const { error } = await ana.cliente.storage.from("quadros-imagens").upload(`${ana.id}/${id}/${hash}`, bytes, { contentType: tipo });
    if (error) throw error;
    await ana.rpc("registrar_arquivo", { p_quadro_id: id, p_file_id: arquivo, p_sha256: hash, p_mime_type: tipo, p_tamanho_bytes: bytes.length, p_criado_nativo: 1 });
  }
  const volta = Object.assign(seta(bot, api), { startArrowhead: "arrow", endArrowhead: null, strokeStyle: "dashed" });
  const desce = Object.assign(seta(api, banco), { x: api[0].x + 84, y: api[0].y + 84, width: 48, height: 120, points: [[0, 0], [-10, 66], [-48, 120]] });
  await ana.rpc("salvar_quadro", {
    p_id: id, p_revisao: q.revisao, p_operacao_id: crypto.randomUUID(),
    p_conteudo: cena([cliente, site, api, bot, banco, stripe, marca(f1, "react"), marca(f2, "discord"), marca(f3, "postgresql"), marca(f4, "stripe"), seta(cliente, site), seta(site, api), volta, desce, seta(api, stripe)]),
  });
  return { id, api: api[0].id };
}
const sessao = async () =>
  (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", body: JSON.stringify({ email: "ana@example.com", password: "teste1234" }) })).json();
const navegador = await chromium.launch({ channel: "chrome" });
async function abrir({ id, api }, tema, opcoes) {
  const contexto = await navegador.newContext({ locale: "pt-BR", deviceScaleFactor: 2, ...opcoes });
  const p = await contexto.newPage();
  p.setDefaultTimeout(15000);
  await p.addInitScript(([s, tema, id, api]) => {
    localStorage.setItem("sb-127-auth-token", JSON.stringify(s));
    localStorage.setItem("cloud-theme", tema);
    localStorage.setItem(`drawly-parou:${id}`, JSON.stringify({ id: api, name: "API da loja" }));
  }, [await sessao(), tema, id, api]);
  await p.goto(`${SITE}?quadro=${id}`);
  await p.waitForSelector(".excalidraw canvas", { state: "attached" });
  await p.waitForTimeout(1200);
  return p;
}
async function guardar(p, nome, opcoes) {
  await p.waitForTimeout(700);
  const png = (await p.screenshot(opcoes)).toString("base64");
  const webp = await p.evaluate(async (png) => {
    const imagem = new Image();
    imagem.src = `data:image/png;base64,${png}`;
    await imagem.decode();
    const tela = Object.assign(document.createElement("canvas"), { width: imagem.width, height: imagem.height });
    tela.getContext("2d").drawImage(imagem, 0, 0);
    return tela.toDataURL("image/webp", 0.84).split(",")[1];
  }, png);
  writeFileSync(`${PASTA}/${nome}.webp`, Buffer.from(webp, "base64"));
}
const botao = (p, nome) => p.getByRole("button", { name: nome, exact: true });
const TELA = { viewport: { width: 1440, height: 860 } };

const documento = async () => {
  const p = await abrir(await quadro(), "light", TELA);
  await botao(p, "Lado a lado").click();
  const texto = p.locator(".doc-page .bn-editor");
  await texto.click();
  const linhas = ["O cliente compra pelo site e o dono recebe o aviso no Discord. Nada de painel complicado no começo.", "## Como o pedido anda", "O site manda o pedido para a API. Ela cobra, guarda e avisa.", "## Antes de abrir", "[] Escolher três estampas", "Aprovar a conta de pagamento", "Testar o aviso no Discord com um pedido de mentira"];
  for (const [i, linha] of linhas.entries()) {
    if (i) await p.keyboard.press("Enter");
    const [, atalho, resto] = linha.match(/^(## |\[\] )?(.*)$/);
    if (atalho) await p.keyboard.type(atalho, { delay: 20 });
    await p.keyboard.type(resto);
  }
  const caixas = p.locator(".doc-page input[type=checkbox]");
  await caixas.nth(0).click();
  await caixas.nth(1).click();
  await p.keyboard.press("Escape");
  await p.locator(".studio .excalidraw canvas.interactive").click({ position: { x: 300, y: 700 } });
  await p.keyboard.press("Shift+1");
  await p.mouse.move(5, 855);
  await p.waitForTimeout(1500);
  await guardar(p, "lado-a-lado");
};
const celular = async () => {
  const p = await abrir(await quadro(), "light", { ...devices["Pixel 7"], deviceScaleFactor: 2 });
  await p.waitForTimeout(1200);
  await guardar(p, "celular");
};
const diagrama = async () => {
  const p = await abrir(await quadro(), "light", TELA);
  await p.mouse.move(5, 855);
  await guardar(p, "diagrama", { clip: { x: 230, y: 190, width: 980, height: 460 } });
};
const ia = async () => {
  const id = await quadro();
  const pasta = mkdtempSync(path.join(tmpdir(), "drawly-fotos-"));
  writeFileSync(path.join(pasta, "sessao.json"), JSON.stringify({ "sb-127-auth-token": JSON.stringify(await sessao()) }));
  const falso = path.resolve("scripts/agente-falso.mjs");
  const programa = path.join(pasta, process.platform === "win32" ? "claude.cmd" : "claude");
  writeFileSync(programa, process.platform === "win32" ? `@"${process.execPath}" "${falso}" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${falso}" "$@"\n`, { mode: 0o755 });
  const pc = spawn(process.execPath, ["mcp/bin.mjs", "conectar"], {
    env: { ...process.env, DRAWLY_MCP_PASTA: pasta, DRAWLY_CLAUDE: programa, PATH: process.env.SystemRoot ? `${process.env.SystemRoot}\\System32` : "/usr/bin:/bin", VITE_SUPABASE_URL: API, VITE_SUPABASE_PUBLISHABLE_KEY: "local" },
    stdio: "ignore",
  });
  try {
    const p = await abrir(id, "dark", TELA);
    await p.waitForTimeout(1500);
    await botao(p, "Pedir à IA").click();
    await p.getByLabel("Pedido para a IA").fill("O site está lento. Põe só um cache aí.");
    await p.keyboard.press("Enter");
    await p.getByText(/A IA colocou/).waitFor({ timeout: 45000 });
    await p.locator(".studio .excalidraw canvas.interactive").click({ position: { x: 200, y: 760 } });
    await p.keyboard.press("Shift+1");
    await p.mouse.move(5, 855);
    await p.waitForTimeout(1500);
    await guardar(p, "sua-ia");
    const f = await abrir(id, "dark", { ...devices["Pixel 7"], deviceScaleFactor: 2 });
    await f.waitForTimeout(1500);
    await guardar(f, "sua-ia-celular");
  } finally {
    pc.kill();
  }
};
const falhas = (await Promise.allSettled([documento(), celular(), diagrama(), ia()])).filter((r) => r.status === "rejected");
await navegador.close();
for (const f of falhas) console.error(f.reason.message);
process.exit(falhas.length ? 1 : 0);
