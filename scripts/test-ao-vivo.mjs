// O Otto trabalhando ao vivo, com o conector de verdade.
// Antes: node scripts/servidor-local.mjs 54331, e o Vite com --mode teste-local --port 5209 e VITE_SUPABASE_URL=http://127.0.0.1:54331
//   node scripts/test-ao-vivo.mjs [parte...]
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { semear } from "./dados-locais.mjs";

const API = process.env.API ?? "http://127.0.0.1:54331", SITE = process.env.SITE ?? "http://127.0.0.1:5209/";
const so = process.argv.slice(2), erros = [];
mkdirSync("outputs", { recursive: true });
const nav = await chromium.launch({ channel: "chrome", headless: true });
const sessaoDe = async (nome) => (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", body: JSON.stringify({ email: `${nome}@example.com`, password: "teste1234" }) })).json();

async function ligarComputador(nome) {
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
async function abrir(nome, quadro, modo, extra = {}) {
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
const ler = (p, caminho) => p.evaluate(async ([api, caminho]) => {
  const { access_token } = JSON.parse(localStorage.getItem("sb-127-auth-token"));
  return (await fetch(`${api}/rest/v1/${caminho}`, { headers: { apikey: "local", authorization: `Bearer ${access_token}` } })).json();
}, [API, caminho]);
const pedir = async (p, texto) => { const campo = p.getByRole("textbox", { name: "Mensagem para o Otto" }); await campo.fill(texto); await campo.press("Enter"); };
/** Olha a tela enquanto ele trabalha, até o pedido terminar. */
async function acompanhar(p, olhar, prazo = 50_000) {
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
const espera = async (condicao, aviso) => { for (let i = 0; i < 80; i++) { if (await condicao()) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(aviso); };
const novo = async () => (await semear(API, `Ao vivo ${crypto.randomUUID().slice(0, 8)}`)).loja;

const partes = {
  async desenho(nome) {
    const quadro = await novo(), p = await abrir(nome, quadro, "quadro");
    const vivos = async () => (await ler(p, `quadros?id=eq.${quadro}&select=conteudo`))[0].conteudo.elements.filter((e) => !e.isDeleted);
    const antes = (await vivos()).length;
    await pedir(p, "Coloque um cache na frente da API");
    const visto = await acompanhar(p, () => ({ cursor: !!document.querySelector(".live-cursor"), esboco: document.querySelectorAll(".live-sketch > *").length, onde: document.querySelector(".live-cursor")?.style.transform, foto: document.querySelector(".live-sketch > *") && "desenho" }));
    assert.ok(visto.some((v) => v.cursor), "o cursor aparece");
    assert.ok(visto.some((v) => v.esboco), "o contorno aparece antes da peça");
    assert.ok(new Set(visto.map((v) => v.onde).filter(Boolean)).size > 2, "o cursor anda");
    assert.equal(await p.locator(".live-cursor").count(), 0, "o cursor some no fim");
    assert.equal(await p.getByRole("button", { name: "Manter" }).count(), 0, "não pergunta");
    await espera(async () => (await vivos()).some((e) => e.text === "Redis"), "gravou o Redis");
    assert.ok((await vivos()).some((e) => e.text === "Pagamento"));
    await p.screenshot({ path: "outputs/ao-vivo-desenho-fim.png" });
    await p.locator(".ai-change").getByRole("button", { name: "Desfazer" }).click();
    await espera(async () => { const agora = await vivos(); return agora.length === antes && agora.some((e) => e.text === "Stripe"); }, "desfez tudo");
  },
  /** Um desenho grande: uma mão só, traço por traço, ou o enxame do modo Fast. */
  ...Object.fromEntries([["pessoa", false], ["enxame", true]].map(([parte, fast]) => [parte, async (nome) => {
    const quadro = await novo(), p = await abrir(nome, quadro, "quadro", { "cloud-theme": "dark", "drawly-ia-escolha": JSON.stringify({ fast }) });
    assert.equal(await p.getByRole("button", { name: "Modo Fast" }).getAttribute("aria-pressed"), String(fast));
    const vivos = async () => (await ler(p, `quadros?id=eq.${quadro}&select=conteudo`))[0].conteudo.elements.filter((e) => !e.isDeleted);
    const antes = (await vivos()).length;
    // Anota cada quadro da animação: quantas mãos, o traço em andamento e o maior pulo de um quadro para o outro.
    await p.evaluate(() => {
      const d = (window.diario = { maos: 0, tintas: 0, tempos: [], letras: new Set(), pulo: 0, quadros: 0 }), onde = new Map();
      const olhar = () => {
        const maos = [...document.querySelectorAll(".live-scene .live-cursor")], tintas = document.querySelectorAll(".live-ink").length;
        d.maos = Math.max(d.maos, maos.length); d.tintas = Math.max(d.tintas, tintas);
        if (tintas) { d.tempos.push(performance.now()); d.quadros++; }
        for (const m of maos) { const { x, y } = m.getBoundingClientRect(), a = onde.get(m); if (a && tintas) d.pulo = Math.max(d.pulo, Math.hypot(x - a.x, y - a.y)); onde.set(m, { x, y }); }
        for (const t of document.querySelectorAll(".live-ink text")) if (t.textContent) d.letras.add(t.textContent);
        requestAnimationFrame(olhar);
      };
      olhar();
    });
    await pedir(p, "Faça um system design do X");
    await p.locator(".live-ink").first().waitFor({ state: "attached", timeout: 40000 });
    for (let i = 0; i < 5; i++) { await p.waitForTimeout(fast ? 550 : 1700); await p.screenshot({ path: `outputs/ao-vivo-${parte}-${i}.png` }); }
    await p.locator(".ai-change").waitFor({ timeout: 40000 }); await p.waitForTimeout(900);
    await p.screenshot({ path: `outputs/ao-vivo-${parte}-fim.png` });
    const d = await p.evaluate(() => ({ ...diario, letras: [...diario.letras], tempo: Math.round(diario.tempos.at(-1) - diario.tempos[0]), tempos: 0 }));
    console.log(`   ${parte}: ${d.maos} mãos, ${d.tintas} peças ao mesmo tempo, ${d.tempo} ms, ${Math.round((d.quadros / d.tempo) * 1000)} quadros/s, maior pulo ${Math.round(d.pulo)} px`);
    assert.equal(d.maos, fast ? 6 : 1); assert.ok(fast ? d.tintas > 3 : d.tintas <= 3, "peças ao mesmo tempo");
    assert.ok(d.tempo < (fast ? 9000 : 18000), "não faz ninguém esperar");
    assert.ok(d.letras.includes("Not") || d.letras.some((l) => "Notificações".startsWith(l) && l.length < 12), "as letras entram uma a uma");
    assert.equal(await p.locator(".live-scene .live-cursor, .live-ink").count(), 0, "nada sobra na tela");
    await espera(async () => (await vivos()).some((e) => e.text === "Notificações"), "gravou o desenho");
    const setas = (await vivos()).filter((e) => e.type === "arrow" && e.customData?.drawly?.diagrama === "x");
    assert.equal(setas.length, 11); assert.ok(setas.every((s) => s.startBinding && s.endBinding), "as setas continuam presas");
    // Um Ctrl+Z desfaz o trabalho inteiro.
    await p.locator(".excalidraw canvas").last().click({ position: { x: 300, y: 700 } }); await p.keyboard.press("Control+z");
    await espera(async () => (await vivos()).length === antes, "Ctrl+Z desfaz de uma vez");
  }])),
  async texto(nome) {
    const quadro = await novo(), p = await abrir(nome, quadro, "documento");
    await p.locator(".bn-editor").click(); await p.keyboard.press("Control+End"); await p.keyboard.press("Enter"); await p.keyboard.type("linha da pessoa"); await p.waitForTimeout(2500);
    const original = await p.locator(".bn-editor").innerText();
    await pedir(p, "Escreva o relatório");
    const visto = await acompanhar(p, () => { const t = document.querySelector(".bn-editor").innerText; return { tamanho: t.length, cursor: !!document.querySelector(".doc-otto:not([hidden])"), asteriscos: t.includes("**"), foto: t.includes("Fato 3") && "texto" }; });
    assert.ok(new Set(visto.map((v) => v.tamanho)).size > 12, "a letra vai andando");
    assert.ok(visto.some((v) => v.cursor), "o cursor do Otto escreve");
    assert.ok(!visto.some((v) => v.asteriscos), "nenhuma marca de Markdown aparece");
    const texto = await p.locator(".bn-editor").innerText();
    assert.match(texto, /linha da pessoa\s+Nota do Otto\s+O mercado hoje/); assert.match(texto, /Fato 2 corrigido/); assert.doesNotMatch(texto, /Fato 6/);
    assert.equal((texto.match(/O mercado hoje/g) ?? []).length, 1); assert.equal((texto.match(/Fim do relatório/g) ?? []).length, 1);
    assert.equal(await p.locator(".bn-editor table tr").count(), 3);
    await espera(async () => (await p.locator(".doc-page > h1").textContent()) === "Notícias de IA", "mudou o título");
    await p.screenshot({ path: "outputs/ao-vivo-texto-fim.png" });
    // Depois de recarregar, o texto está guardado e ainda dá para desfazer.
    await espera(async () => (await ler(p, `documentos?quadro_id=eq.${quadro}&select=texto`))[0]?.texto.includes("Fim do relatório"), "gravou o documento");
    await p.reload(); await p.locator(".doc-page .bn-editor").waitFor({ timeout: 40000 });
    await p.getByRole("button", { name: "Pedir ao Otto" }).click();
    await p.locator(".ai-change").getByRole("button", { name: "Desfazer" }).click();
    await espera(async () => (await p.locator(".bn-editor").innerText()).trim() === original.trim(), "voltou ao texto da pessoa");
    await espera(async () => !/Notícias/.test(await p.locator(".doc-page > h1").textContent()), "o título voltou");
  },
  /** Em tela estreita o painel cede lugar ao que está sendo feito. */
  async estreito(nome) {
    for (const [modo, texto, onde] of [["documento", "Escreva o relatório", ".doc-otto:not([hidden])"], ["quadro", "Coloque um cache na frente da API", ".live-cursor"]]) {
      const p = await abrir(nome, await novo(), modo); await p.setViewportSize({ width: 820, height: 1000 });
      await pedir(p, texto);
      await p.locator(onde).waitFor({ state: "attached", timeout: 40000 }); await p.waitForTimeout(1200);
      await p.screenshot({ path: `outputs/ao-vivo-estreito-${modo}.png` });
      const [painel, mao] = await Promise.all([p.locator(".ai-panel").boundingBox(), p.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().bottom, onde)]);
      assert.ok(painel.y > 400, "o painel fica embaixo");
      if (mao) assert.ok(mao > 0 && mao <= painel.y, `o cursor aparece (${mao} de ${painel.y})`);
      await p.locator(".ai-change").waitFor({ timeout: 40000 }); await p.waitForTimeout(700);
      await p.screenshot({ path: `outputs/ao-vivo-estreito-${modo}-fim.png` });
      if (modo === "quadro") assert.ok(parseInt(await p.locator(".zoom-actions, .reset-zoom-button").first().innerText()) >= 30, "o desenho fica de um tamanho que se lê");
      await p.context().close();
    }
  },
  /** Pedido feito com o quadro aberto, e a página recarregada no meio. */
  async recarregar(nome) {
    const quadro = await novo(), p = await abrir(nome, quadro, "quadro");
    await pedir(p, "Escreva o relatório");
    await p.locator(".doc-page", { hasText: "Fato 1" }).waitFor({ timeout: 40000 });
    await p.waitForTimeout(1800);
    await p.reload(); await p.locator(".doc-page .bn-editor").waitFor({ timeout: 40000 });
    await p.getByRole("button", { name: "Pedir ao Otto" }).click();
    await acompanhar(p, () => ({}));
    const texto = await p.locator(".bn-editor").innerText();
    for (const trecho of ["O mercado hoje", "Fato 1,", "Fato 2 corrigido", "Fim do relatório"]) assert.equal(texto.split(trecho).length - 1, 1, trecho);
  },
  async parar(nome) {
    const quadro = await novo(), p = await abrir(nome, quadro, "documento");
    await pedir(p, "Escreva o relatório com calma");
    await p.locator(".bn-editor", { hasText: "Fato 1" }).waitFor({ timeout: 40000 });
    await p.getByRole("button", { name: "Parar" }).click();
    await p.locator(".ai-change").waitFor();
    await p.locator(".ai-change").getByRole("button", { name: "Desfazer" }).click();
    await espera(async () => !/mercado/.test(await p.locator(".bn-editor").innerText()), "desfez o que já tinha entrado");
  },
  async perguntando(nome) {
    const quadro = await novo(), p = await abrir(nome, quadro, "quadro", { "drawly-ia-perguntar": "sim" });
    await pedir(p, "Coloque um cache na frente da API");
    // A ideia também é desenhada à mão, em cima do quadro, antes de a pessoa decidir.
    await p.locator(".live-ink").first().waitFor({ state: "attached", timeout: 40000 });
    await p.waitForTimeout(250); await p.screenshot({ path: "outputs/ao-vivo-perguntando.png" });
    assert.equal(await p.locator(".live-scene .live-cursor").count(), 1);
    await p.getByRole("button", { name: "Manter" }).waitFor({ timeout: 40000 });
    await espera(async () => !(await p.locator(".live-ink").count()) && (await p.locator(".proposal-drawing svg").count()), "a ideia fica inteira na tela");
    await p.screenshot({ path: "outputs/ao-vivo-perguntando-fim.png" });
    assert.equal((await ler(p, `quadros?id=eq.${quadro}&select=conteudo`))[0].conteudo.elements.some((e) => e.text === "Redis"), false, "nada entra antes do sim");
    await p.getByRole("button", { name: "Manter" }).click();
    await p.locator(".ai-change").waitFor();
  },
};
// Cada parte com sua conta e seu computador; a mesma conta não atende dois pedidos ao mesmo tempo.
const nomes = Object.keys(partes).filter((n) => !so.length || so.includes(n));
const conta = process.env.CONTA ?? "ana", computador = await ligarComputador(conta);
let falhou = false;
try {
  for (const n of nomes) { const inicio = Date.now(); try { await partes[n](conta); console.log(`ok ${n} (${Math.round((Date.now() - inicio) / 1000)} s)`); } catch (e) { falhou = true; console.log(`FALHOU ${n}: ${e.message.slice(0, 900)}`); } }
} finally { computador.desligar(); await nav.close(); }
if (falhou) console.log(computador.saida().slice(-1500));
if (erros.length) console.log("erros na página:", [...new Set(erros)]);
process.exit(falhou || erros.length ? 1 : 0);
