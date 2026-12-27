// Percorre o Drawly 2.0 no navegador contra o banco local:
//   node scripts/servidor-local.mjs   e   npx vite --mode teste-local --port 5199
//   node scripts/test-estudio.mjs [parte...]
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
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
const lerConta = (pagina, caminho) =>
  pagina.evaluate(async ([api, caminho]) => {
    const { access_token } = JSON.parse(localStorage.getItem("sb-127-auth-token"));
    const r = await fetch(`${api}/rest/v1/${caminho}`, { headers: { apikey: "local", authorization: `Bearer ${access_token}` } });
    return r.json();
  }, [API, caminho]);
/** Liga o `npx drawly-mcp conectar` de verdade, com uma IA de mentira no lugar do Claude Code. */
async function ligarComputador(nome) {
  const pasta = mkdtempSync(path.join(tmpdir(), "drawly-teste-"));
  const sessao = await (
    await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", body: JSON.stringify({ email: `${nome}@example.com`, password: "teste1234" }) })
  ).json();
  writeFileSync(path.join(pasta, "sessao.json"), JSON.stringify({ "sb-127-auth-token": JSON.stringify(sessao) }));
  const falso = path.resolve("scripts/agente-falso.mjs");
  const programa = path.join(pasta, process.platform === "win32" ? "claude.cmd" : "claude");
  writeFileSync(programa, process.platform === "win32" ? `@"${process.execPath}" "${falso}" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${falso}" "$@"\n`, { mode: 0o755 });
  const filho = spawn(process.execPath, ["mcp/bin.mjs", "conectar"], {
    env: { ...process.env, DRAWLY_MCP_PASTA: pasta, DRAWLY_CLAUDE: programa, PATH: process.env.SystemRoot ? `${process.env.SystemRoot}\\System32` : "/usr/bin:/bin", VITE_SUPABASE_URL: API, VITE_SUPABASE_PUBLISHABLE_KEY: "local" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let saida = "";
  for (const fio of [filho.stdout, filho.stderr]) fio.on("data", (d) => (saida += d));
  return { desligar: () => filho.kill(), saida: () => saida };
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
  async ia(loja) {
    const ana = await entrar("ana");
    await abrir(ana, loja);
    await botao(ana, "Pedir à IA").click();
    await ana.getByText("Ligue a sua IA").waitFor();
    const pedir = async (texto) => {
      await ana.getByLabel("Pedido para a IA").fill(texto);
      await ana.keyboard.press("Enter");
    };
    // Pedido com o computador desligado espera na fila.
    await pedir("O site está lento. Põe um cache aí.");
    await ana.getByText("Começa quando o seu computador ligar").waitFor();
    const pc = await ligarComputador("ana");
    try {
      await ana.getByText(/A IA colocou/).waitFor({ timeout: 40000 });
      const antes = (await lerConta(ana, `quadros?select=conteudo&id=eq.${loja}`))[0].conteudo.elements;
      assert.ok(!antes.some((e) => e.text === "Redis"), "a proposta não pode entrar sozinha");
      await ana.waitForTimeout(900);
      await ana.screenshot({ path: "outputs/estudio-ia.png" });
      assert.match(await ana.locator(".proposal-bar p").innerText(), /colocou 1 peça e 1 seta e mudou 1 peça/);
      await botao(ana, "Manter").click();
      await ana.locator(".proposal-bar").waitFor({ state: "detached" });
      await ana.waitForTimeout(2500);
      const depois = (await lerConta(ana, `quadros?select=conteudo&id=eq.${loja}`))[0].conteudo.elements.filter((e) => !e.isDeleted);
      for (const texto of ["Redis", "Pagamento"]) assert.ok(depois.some((e) => e.text === texto), `faltou ${texto}`);
      assert.ok(depois.some((e) => e.fileId === "icone-redis"));
      await ana.screenshot({ path: "outputs/estudio-ia-ficou.png" });
      await pedir("Boa. Agora vira tarefa.");
      await ana.getByText(/colocou 1 cartão e texto no documento/).waitFor({ timeout: 30000 });
      await botao(ana, "Manter").click();
      await ana.locator(".doc-page").getByText("Frete", { exact: true }).waitFor();
      await ana.waitForTimeout(2500);
      const [kanban] = await lerConta(ana, `kanbans?select=conteudo&quadro_id=eq.${loja}`);
      assert.ok(JSON.stringify(kanban.conteudo).includes("Ligar o Redis na API"));
      await ana.screenshot({ path: "outputs/estudio-ia-documento.png" });
      await pedir("Isso demora");
      await ana.getByText("Leu o quadro").last().waitFor({ timeout: 20000 });
      await botao(ana, "Cancelar").click();
      await ana.getByText("Cancelado.").waitFor();
      await ana.goto(SITE);
      await botao(ana, /Sua IA/).click();
      await ana.getByText(/Encontrado em/).waitFor();
      await ana.screenshot({ path: "outputs/estudio-ia-pagina.png" });
    } catch (erro) {
      console.log(pc.saida());
      throw erro;
    } finally {
      pc.desligar();
    }
  },
  async chave(loja) {
    const ana = await entrar("caio");
    // caio não é do Space: tem o próprio quadro.
    const { entrar: conta } = await import("./dados-locais.mjs");
    const caio = await conta(API, "caio");
    const quadro = await caio.rpc("criar_quadro", { p_id: crypto.randomUUID(), p_titulo: "Só meu", p_operacao_id: crypto.randomUUID(), p_pasta_id: null });
    await ana.addInitScript((id) => {
      localStorage.setItem(`drawly-ia-chave:${id}`, "sk-ant-" + "teste".repeat(6));
      localStorage.setItem("drawly-ia-agente", "chave");
    }, caio.id);
    let recebido;
    await ana.route("https://api.anthropic.com/**", async (rota) => {
      if (rota.request().method() === "OPTIONS") return rota.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
      recebido = rota.request().postDataJSON();
      const texto = JSON.stringify({
        resposta: "Desenhei o caminho do pedido.",
        diagramas: [{ id: "", texto: "Site > API: pedido\nAPI > Postgres" }],
        notas: [{ texto: "Pix cai na hora", tamanho: "normal", perto_de: "" }],
        textos: [], apagar: [], cartoes: [], documento: "",
      });
      const eventos = [
        { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: recebido.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
        { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: texto } },
        { type: "content_block_stop", index: 0 },
        { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } },
        { type: "message_stop" },
      ];
      return rota.fulfill({ status: 200, contentType: "text/event-stream", headers: { "access-control-allow-origin": "*" }, body: eventos.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("") });
    });
    await abrir(ana, quadro.id);
    await botao(ana, "Pedir à IA").click();
    await ana.getByLabel("Pedido para a IA").fill("Desenha o caminho do pedido");
    await ana.keyboard.press("Enter");
    await ana.getByText("A IA colocou 4 peças e 2 setas").waitFor();
    assert.equal(recebido.model, "claude-opus-5-6");
    assert.equal(recebido.output_config.format.type, "json_schema");
    await ana.waitForTimeout(700);
    await ana.screenshot({ path: "outputs/estudio-chave.png" });
    await botao(ana.locator(".proposal-bar"), "Desfazer").click();
    await ana.getByText("Você desfez.").waitFor();
    assert.equal((await lerConta(ana, `quadros?select=conteudo&id=eq.${quadro.id}`))[0].conteudo.elements.length, 0);
  },
  async mcp(loja) {
    // O que o MCP escreve no documento precisa abrir no editor de verdade.
    const { acrescentar, blocosDe, textoDe } = await import("../mcp/documento.mjs");
    const { entrar: conta } = await import("./dados-locais.mjs");
    const conectada = await conta(API, "ana");
    const blocos = blocosDe("# Entrega\n\nSai **toda sexta**, `sem falta`.\n\n- [x] Embalar\n- [ ] Postar\n\n1. Etiqueta\n2. Correio\n\n> Promessa é dívida\n\n```js\nconst dia = 5;\n```");
    await conectada.rpc("drawly_documento_salvar", { p_quadro: loja, p_revisao: 0, p_estado: acrescentar("", blocos), p_blocos: blocos, p_texto: textoDe(blocos), p_principal: false });
    const ana = await entrar("ana");
    await abrir(ana, loja);
    await botao(ana, "Lado a lado").click();
    const pagina = ana.locator(".doc-page");
    for (const texto of ["Entrega", "toda sexta", "sem falta", "Embalar", "Correio", "Promessa é dívida"]) await pagina.getByText(texto, { exact: true }).first().waitFor();
    assert.equal(await pagina.locator("input[type=checkbox]:checked").count(), 1);
    await ana.screenshot({ path: "outputs/estudio-mcp-documento.png" });
    // E continua editável, sem perder o que já estava.
    await pagina.getByText("Embalar", { exact: true }).click();
    await ana.keyboard.press("End");
    await ana.keyboard.type(" com carinho");
    await ana.waitForTimeout(2500);
    const [doc] = await lerConta(ana, `documentos?select=texto&quadro_id=eq.${loja}`);
    assert.match(doc.texto, /Embalar com carinho/);
    assert.match(doc.texto, /Correio/);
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
        for (const c of navegador.contexts()) for (const p of c.pages()) if (pedidas.length) await p.screenshot({ path: `outputs/falha-${nome}-${c.pages().indexOf(p)}-${navegador.contexts().indexOf(c)}.png` });
      }
    }),
);
if (erros.length) console.log("Erros no console:\n" + [...new Set(erros)].join("\n"));
await navegador.close();
process.exit(falhas || erros.length ? 1 : 0);
