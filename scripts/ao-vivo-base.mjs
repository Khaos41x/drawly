// O que os testes do Otto ao vivo têm em comum: conta de teste, computador ligado e uma aba no quadro.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { semear } from "./dados-locais.mjs";

export const API = process.env.API ?? "http://127.0.0.1:54331", SITE = process.env.SITE ?? "http://127.0.0.1:5209/";
export const erros = [];
mkdirSync("outputs", { recursive: true });
export const nav = await chromium.launch({ channel: "chrome", headless: true });
const sessaoDe = async (nome) => (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", body: JSON.stringify({ email: `${nome}@example.com`, password: "teste1234" }) })).json();

export async function ligarComputador(nome) {
  const pasta = mkdtempSync(path.join(tmpdir(), "drawly-teste-"));
  writeFileSync(path.join(pasta, "sessao.json"), JSON.stringify({ "sb-127-auth-token": JSON.stringify(await sessaoDe(nome)) }));
  const programa = path.join(pasta, process.platform === "win32" ? "claude.cmd" : "claude"), falso = path.resolve("scripts/agente-falso.mjs");
  writeFileSync(programa, process.platform === "win32" ? `@"${process.execPath}" "${falso}" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${falso}" "$@"\n`, { mode: 0o755 });
  const filho = spawn(process.execPath, ["mcp/bin.mjs", "conectar"], {
    env: { ...process.env, DRAWLY_MCP_PASTA: pasta, DRAWLY_CLAUDE: programa, PATH: process.env.SystemRoot ? `${process.env.SystemRoot}\\System32` : "/usr/bin:/bin", VITE_SUPABASE_URL: API, VITE_SUPABASE_PUBLISHABLE_KEY: "local" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let saida = "";
  for (const fio of [filho.stdout, filho.stderr]) fio.on("data", (d) => (saida += d));
  return { desligar: () => filho.kill(), saida: () => saida };
}
export async function abrir(nome, quadro, modo, extra = {}) {
  const c = await nav.newContext({ viewport: { width: 1440, height: 860 }, locale: "pt-BR" });
  const p = await c.newPage(); p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => erros.push(`${nome}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && !/unload|WebSocket|Failed to load resource/.test(m.text()) && erros.push(`${nome}: ${m.text().slice(0, 300)}`));
  await p.addInitScript(([s, q, m, e]) => { localStorage.setItem("sb-127-auth-token", JSON.stringify(s)); if (!sessionStorage.getItem("aberto")) localStorage.setItem("drawly-modo:" + q, m); sessionStorage.setItem("aberto", "1"); for (const k in e) localStorage.setItem(k, e[k]); }, [await sessaoDe(nome), quadro, modo, extra]);
  await p.goto(`${SITE}?quadro=${quadro}`, { waitUntil: "commit", timeout: 40000 });
  await p.locator(modo === "documento" ? ".doc-page .bn-editor" : ".excalidraw canvas").first().waitFor({ timeout: 45000 });
  await p.getByRole("button", { name: "Pedir ao Otto" }).click();
  await p.locator(".ai-who .online-dot").waitFor({ timeout: 25000 });
  return p;
}
export const ler = (p, caminho) => p.evaluate(async ([api, caminho]) => {
  const { access_token } = JSON.parse(localStorage.getItem("sb-127-auth-token"));
  return (await fetch(`${api}/rest/v1/${caminho}`, { headers: { apikey: "local", authorization: `Bearer ${access_token}` } })).json();
}, [API, caminho]);
export const pedir = async (p, texto) => { const campo = p.getByRole("textbox", { name: "Mensagem para o Otto" }); await campo.fill(texto); await campo.press("Enter"); };
/** Olha a tela enquanto ele trabalha, até o pedido terminar. */
export async function acompanhar(p, olhar, prazo = 50_000) {
  const visto = [], fim = Date.now() + prazo;
  let foto = 0;
  for (;;) {
    visto.push(await p.evaluate(olhar));
    if (visto.at(-1).foto && !foto++) await p.screenshot({ path: `outputs/ao-vivo-${visto.at(-1).foto}.png` });
    if (await p.locator(".ai-change").count()) return visto;
    if (Date.now() > fim) { await p.screenshot({ path: "outputs/ao-vivo-parou.png" }); throw new Error(`não terminou: ${JSON.stringify(visto.at(-1))} ${await p.locator(".ai-talk").innerText()}`); }
    await p.waitForTimeout(80);
  }
}
export const espera = async (condicao, aviso) => { for (let i = 0; i < 80; i++) { if (await condicao()) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(aviso); };
export const novo = async () => (await semear(API, `Ao vivo ${crypto.randomUUID().slice(0, 8)}`)).loja;

