// Percorre o Drawly 2.0 no navegador contra o banco local:
//   node scripts/servidor-local.mjs   e   npx vite --mode teste-local --port 5199
//   node scripts/test-estudio.mjs [parte...]
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { semear } from "./dados-locais.mjs";

const API = "http://127.0.0.1:54321";
const SITE = "http://127.0.0.1:5199/";
const navegador = await chromium.launch({ channel: "chrome" });
const erros = [];
async function entrar(nome, opcoes = {}) {
  const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 }, locale: "pt-BR", ...opcoes });
  const pagina = await contexto.newPage();
  pagina.setDefaultTimeout(9000);
  pagina.on("pageerror", (e) => erros.push(`${nome}: ${e.message}`));
  pagina.on("console", (m) => m.type() === "error" && !/unload|WebSocket|Failed to load resource/.test(m.text()) && erros.push(`${nome}: ${m.text().slice(0, 300)}`));
  const sessao = await (
    await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", body: JSON.stringify({ email: `${nome}@example.com`, password: "teste1234" }) })
  ).json();
  await pagina.addInitScript((s) => localStorage.setItem("sb-127-auth-token", JSON.stringify(s)), sessao);
  return pagina;
}
async function abrir(pagina, id) {
  await pagina.goto(`${SITE}?quadro=${id}`);
  await pagina.waitForSelector(".excalidraw canvas", { state: "attached", timeout: 20000 });
  await pagina.waitForTimeout(600);
}
const botao = (p, nome) => p.getByRole("button", { name: nome, exact: true });

const partes = {
  async documento(loja) {
    const [ana, bia] = await Promise.all([entrar("ana"), entrar("bia")]);
    await Promise.all([abrir(ana, loja), abrir(bia, loja)]);
    for (const p of [ana, bia]) await botao(p, "Lado a lado").click();
    const texto = (p) => p.locator(".doc-page .bn-editor");
    await Promise.all([texto(ana).waitFor(), texto(bia).waitFor()]);
    await texto(ana).click();
    await ana.keyboard.type("O frete é grátis no sábado.");
    await bia.getByText("O frete é grátis no sábado.").waitFor();
    await bia.getByText("O frete é grátis no sábado.").click();
    await bia.keyboard.press("End");
    await bia.keyboard.type(" Combinado!");
    await ana.getByText("O frete é grátis no sábado. Combinado!").waitFor();
    await ana.waitForTimeout(2200);
    await ana.reload();
    await ana.getByText("O frete é grátis no sábado. Combinado!").waitFor({ timeout: 15000 });
    // Comentário no trecho selecionado
    await ana.getByText("O frete é grátis").dblclick();
    await botao(ana.locator(".bn-formatting-toolbar"), "Comentar").click();
    await ana.getByLabel("Comente. Use @ para chamar alguém").fill("Só em São Paulo?");
    await ana.keyboard.press("Enter");
    await ana.getByText("Só em São Paulo?").first().waitFor();
    await bia.locator(".doc-comment").first().click();
    await bia.getByLabel("Responder").fill("No Brasil todo.");
    await bia.keyboard.press("Enter");
    await ana.getByText("No Brasil todo.").waitFor();
    // Virar desenho
    await ana.getByText("O frete é grátis").click({ clickCount: 3 });
    await botao(ana, "Virar desenho").click();
    await ana.waitForTimeout(700);
    await ana.screenshot({ path: "outputs/estudio-documento.png" });
    // Menu / com bloco nosso
    await texto(ana).press("Control+End");
    await ana.keyboard.press("Enter");
    await ana.keyboard.type("/diagrama");
    await ana.getByText("Escreva, ele desenha").waitFor();
    await ana.keyboard.press("Enter");
    await ana.getByLabel("Texto do diagrama").fill("Site > API: pedido");
    await ana.locator(".doc-drawing svg").waitFor();
    await bia.locator(".doc-drawing svg").waitFor();
  },
  async kanban(loja) {
    const [ana, bia] = await Promise.all([entrar("ana"), entrar("bia")]);
    await Promise.all([abrir(ana, loja), abrir(bia, loja)]);
    await botao(ana, "Kanban").click();
    await botao(ana, "Novo Kanban").click();
    const quadro = ana.locator(".canvas-kanban");
    await quadro.waitFor();
    await bia.waitForTimeout(800);
    // Um clique no meio ativa o Kanban dentro do desenho.
    const caixa = await quadro.boundingBox();
    await ana.keyboard.press("Escape");
    await ana.mouse.click(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
    await ana.waitForTimeout(300);
    await quadro.getByRole("button", { name: /Cartão/ }).first().click();
    await ana.keyboard.type("Fechar com a gráfica");
    await ana.keyboard.press("Enter");
    await quadro.getByText("Fechar com a gráfica").waitFor();
    await ana.waitForTimeout(500);
    await ana.screenshot({ path: "outputs/estudio-kanban.png" });
    // O mesmo Kanban na biblioteca de quem divide o quadro
    await bia.goto(SITE);
    await botao(bia, "Kanban").click();
    await bia.locator("main").getByRole("button", { name: /Loja de camisetas/ }).first().click();
    await bia.getByText("Fechar com a gráfica").waitFor();
  },
  async historico(loja) {
    const ana = await entrar("ana");
    await abrir(ana, loja);
    await botao(ana, "Histórico").click();
    await botao(ana, "Guardar com um nome").click();
    await ana.getByLabel("Nome da versão").fill("Antes de apagar");
    await botao(ana, "Guardar").click();
    await ana.getByText("Antes de apagar").waitFor();
    await ana.locator(".editor-canvas canvas").last().click({ position: { x: 60, y: 500 } });
    await ana.keyboard.press("Control+a");
    await ana.keyboard.press("Delete");
    await ana.waitForTimeout(400);
    await ana.getByText("Antes de apagar").click();
    await botao(ana, "Restaurar esta versão").waitFor();
    await ana.waitForTimeout(500);
    await ana.screenshot({ path: "outputs/estudio-historico.png" });
    await botao(ana, "Restaurar esta versão").click();
    await ana.getByText("Versão restaurada. Ctrl+Z desfaz.").waitFor();
    await ana.waitForTimeout(3500);
    const cena = await ana.evaluate(async ([api, id]) => {
      const s = JSON.parse(localStorage.getItem("sb-127-auth-token"));
      const r = await fetch(`${api}/rest/v1/quadros?select=conteudo&id=eq.${id}`, { headers: { apikey: "local", authorization: `Bearer ${s.access_token}` } });
      return (await r.json())[0].conteudo.elements.filter((e) => !e.isDeleted).length;
    }, [API, loja]);
    assert.ok(cena > 5, `a restauração não chegou ao banco: ${cena}`);
  },
  async busca(loja) {
    const ana = await entrar("ana");
    await ana.goto(SITE);
    await ana.waitForTimeout(800);
    await ana.keyboard.press("Control+k");
    await ana.keyboard.type("frete");
    await ana.locator("dialog [role=option], dialog li button").first().waitFor();
    await ana.screenshot({ path: "outputs/estudio-busca.png" });
    await ana.locator("dialog li button, dialog [role=option]").filter({ hasText: "acima de quanto" }).first().click();
    await ana.waitForSelector(".excalidraw canvas", { state: "attached", timeout: 15000 });
    await ana.waitForTimeout(1200);
    await ana.screenshot({ path: "outputs/estudio-busca-destino.png" });
  },
};
const pedidas = process.argv.slice(2);
let falhas = 0;
await Promise.all(
  Object.entries(partes)
    .filter(([nome]) => !pedidas.length || pedidas.includes(nome))
    .map(async ([nome, parte]) => {
      try {
        await parte((await semear(API, `Teste ${nome} ${Date.now()}`)).loja);
        console.log("ok   ", nome);
      } catch (erro) {
        falhas++;
        console.log("FALHA", nome, String(erro.stack).slice(0, 700));
        for (const c of navegador.contexts()) for (const p of c.pages()) if (pedidas.length === 1) await p.screenshot({ path: `outputs/falha-${nome}-${c.pages().indexOf(p)}-${navegador.contexts().indexOf(c)}.png` });
      }
    }),
);
if (erros.length) console.log("Erros no console:\n" + [...new Set(erros)].join("\n"));
await navegador.close();
process.exit(falhas || erros.length ? 1 : 0);
