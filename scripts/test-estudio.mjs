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

const API = process.env.API ?? "http://127.0.0.1:54321";
const SITE = process.env.SITE ?? "http://127.0.0.1:5199/";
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
  await pagina.addInitScript((s) => {
    localStorage.setItem("sb-127-auth-token", JSON.stringify(s));
    // Aqui se confere o Otto que pergunta antes; o que trabalha ao vivo está em test-ao-vivo.mjs.
    if (!localStorage.getItem("ao-vivo")) localStorage.setItem("drawly-ia-perguntar", "sim");
  }, sessao);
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
const noMenu = async (p, menu, nome) => {
  await botao(p, menu).click();
  await p.getByRole("menuitem", { name: nome, exact: true }).click();
};
const botao = (p, nome) => p.getByRole("button", { name: nome, exact: true });

/** Um celular com microfone de mentira: o teste decide o que ele ouviu. */
async function celular() {
    const { devices } = await import("playwright");
    const ana = await entrar("ana", { ...devices["Pixel 7"] });
    await ana.addInitScript(() => {
      window.falar = (texto) => window.ouvindo.onresult({ results: [Object.assign([{ transcript: texto }], { isFinal: true })] });
      window.SpeechRecognition = class extends EventTarget {
        start() { window.ouvindo = this; }
        stop() { setTimeout(() => this.onend?.(), 30); }
        abort() {}
      };
    });
    const foto = (nome) => ana.screenshot({ path: `outputs/celular-${nome}.png` });
    const falar = async (texto, segurar) => {
      const caixa = await segurar.boundingBox();
      await ana.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
      await ana.mouse.down();
      await ana.locator(".phone-listening").waitFor();
      await ana.evaluate((t) => window.falar(t), texto);
      await ana.waitForTimeout(500);
      await foto("ouvindo");
      await ana.mouse.up();
    };
    return { ana, foto, falar };
}
const partes = {
  // Quem recebe o link lê sem conta, vê só a cópia e perde o acesso quando o dono desliga.
  async link(loja) {
    const ana = await entrar("ana");
    await abrir(ana, loja);
    await botao(ana, "Compartilhar").click();
    await botao(ana, "Criar link").click();
    const campo = ana.getByRole("textbox", { name: "Link para ler", exact: true });
    await campo.waitFor();
    const endereco = await campo.inputValue();
    const visita = await (await navegador.newContext({ locale: "pt-BR", viewport: { width: 1280, height: 800 } })).newPage();
    visita.on("pageerror", (e) => erros.push(`visita: ${e.message}`));
    await visita.goto(endereco);
    await visita.getByRole("heading", { name: "Loja de camisetas" }).waitFor();
    await visita.locator(".page-board canvas").first().waitFor({ state: "attached" });
    await visita.getByText("mostrou isto para você").waitFor();
    assert.equal(await visita.locator(".comment-pin").count(), 0);
    assert.equal(await visita.evaluate(() => Object.keys(localStorage).some((c) => c.includes("auth-token"))), false);
    await visita.screenshot({ path: "outputs/estudio-link.png" });
    await botao(ana, "Desligar").click();
    await botao(ana, "Criar link").waitFor();
    await visita.reload();
    await visita.getByText("mostrou isto para você").waitFor({ state: "detached" });
    await visita.waitForTimeout(1200);
    assert.equal(await visita.getByRole("heading", { name: "Loja de camisetas" }).count(), 0);
  },
  // O rosto escolhido por um aparece para o outro.
  async rosto(loja) {
    const bia = await entrar("bia");
    await bia.goto(SITE);
    await botao(bia, "Menu da conta").first().click();
    await bia.getByRole("menuitem", { name: "Trocar meu rosto" }).click();
    const atual = await bia.locator(".face-grid [aria-pressed=true]").getAttribute("aria-label");
    const novo = atual === "Rosto maya" ? "Rosto yuki" : "Rosto maya";
    await botao(bia, novo).click();
    await bia.locator(`.face-grid [aria-pressed=true][aria-label="${novo}"]`).waitFor();
    await bia.screenshot({ path: "outputs/estudio-rosto.png" });
    const ana = await entrar("ana");
    await abrir(ana, loja);
    await botao(ana, "Compartilhar").click();
    await ana.locator(`dialog img[src*="${novo.split(" ")[1]}"]`).first().waitFor();
  },
  // A IA, ou outra aba, desenha num quadro só seu enquanto ele está aberto.
  async pessoal() {
    const aba = await entrar("ana");
    await aba.goto(SITE);
    const [{ id }] = await lerConta(aba, "quadros?select=id&titulo=eq.Ideias de estampa&order=criado_em.desc&limit=1");
    const outra = await entrar("ana");
    await Promise.all([abrir(aba, id), abrir(outra, id)]);
    const caixas = async (p) => {
      const [{ conteudo }] = await lerConta(p, `quadros?select=conteudo&id=eq.${id}`);
      return conteudo.elements.filter((e) => !e.isDeleted && e.type === "rectangle").length;
    };
    const desenhar = async (p, x, y) => {
      await p.keyboard.press("Escape");
      await p.keyboard.press("r");
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + 120, y + 70, { steps: 4 });
      await p.mouse.up();
    };
    const esperar = async (p, total) => {
      for (let i = 0; (await caixas(p)) !== total; i++) {
        assert.ok(i < 24, `esperava ${total} retângulos, há ${await caixas(p)}`);
        await p.waitForTimeout(500);
      }
    };
    await desenhar(outra, 300, 620);
    await esperar(outra, 1);
    await aba.waitForTimeout(6000);
    await Promise.all([desenhar(aba, 560, 620), desenhar(outra, 820, 620)]);
    await esperar(aba, 3);
    await aba.waitForTimeout(6000);
    assert.equal(await aba.getByText("Conflito de edição").count(), 0);
    // O que uma aba apaga some da outra, e não volta quando ela salva.
    await outra.keyboard.press("Escape");
    await outra.mouse.click(300, 655);
    await outra.keyboard.press("Delete");
    await esperar(outra, 2);
    await aba.waitForTimeout(6000);
    await desenhar(aba, 1080, 620);
    await esperar(aba, 3);
    await Promise.all([aba.screenshot({ path: "outputs/estudio-pessoal.png" }), outra.screenshot({ path: "outputs/estudio-pessoal-2.png" })]);
  },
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
    // O @ avisa a pessoa, sem virar conversa solta no quadro.
    await texto(ana).press("Control+End");
    await ana.keyboard.press("Enter");
    await ana.keyboard.type("@Bia");
    await ana.getByRole("option", { name: /Bia/ }).first().waitFor();
    await ana.keyboard.press("Enter");
    await ana.keyboard.type("confere o frete");
    await ana.waitForTimeout(7500);
    await bia.goto(SITE);
    await bia.getByRole("navigation", { name: "Organização" }).getByRole("button", { name: /Comentários/ }).click();
    await bia.locator(".inbox-list button", { hasText: "@Bia confere o frete" }).first().click();
    await bia.locator(".comment-card", { hasText: "confere o frete" }).first().waitFor();
  },
  async kanban(loja) {
    const [ana, bia] = await Promise.all([entrar("ana"), entrar("bia")]);
    await Promise.all([abrir(ana, loja), abrir(bia, loja)]);
    await noMenu(ana, "Inserir", "Kanban");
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
    await bia.getByRole("navigation", { name: "Organização" }).getByRole("button", { name: "Kanban", exact: true }).click();
    await bia.locator("main").locator(".board-card", { hasText: "Loja de camisetas" }).locator(".board-open").first().click();
    await bia.getByText("Fechar com a gráfica").waitFor();
  },
  async historico(loja) {
    const ana = await entrar("ana");
    await abrir(ana, loja);
    await noMenu(ana, "Mais", "Histórico");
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
    await botao(ana, "Início").waitFor();
    await ana.keyboard.press("Control+k");
    await ana.keyboard.type("frete");
    await ana.locator("dialog [role=option], dialog li button").first().waitFor();
    await ana.screenshot({ path: "outputs/estudio-busca.png" });
    await ana.locator("dialog li button, dialog [role=option]").filter({ hasText: "acima de quanto" }).first().click();
    await ana.waitForSelector(".excalidraw canvas", { state: "attached", timeout: 15000 });
    await ana.waitForTimeout(1200);
    await ana.screenshot({ path: "outputs/estudio-busca-destino.png" });
  },
  // Ligar ou desligar "Perguntar antes" não pode mexer em nada em volta.
  async perguntar() {
    for (const width of [1440, 1100, 390]) {
      const ana = await entrar("ana", { viewport: { width, height: 700 } });
      await ana.goto(SITE);
      if (width < 768) await botao(ana, "Lugares").click();
      await ana.getByRole("button", { name: /^Otto/ }).first().click();
      const chave = ana.getByRole("switch", { name: /^Perguntar antes de mudar o quadro/ });
      await ana.locator(".ai-past .ai-history, .ai-past .ai-note:not(:text('Abrindo'))").first().waitFor();
      await chave.scrollIntoViewIfNeeded();
      await ana.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      const lugar = () =>
        ana.evaluate(() => {
          const caixa = (s) => document.querySelector(s).getBoundingClientRect().toJSON();
          return { rolagem: scrollY, altura: document.documentElement.scrollHeight, chave: caixa(".ai-ask input"), linha: caixa(".ai-ask"), conversas: caixa(".ai-past") };
        });
      const antes = await lugar();
      for (const ligado of [false, true, false]) {
        await chave.click();
        assert.equal(await chave.isChecked(), ligado);
        const texto = ana.locator(".ai-ask small:visible");
        assert.match(await texto.innerText(), ligado ? /tracejada/ : /^Desligado/);
        const [titulo, apoio] = [await ana.locator(".ai-ask strong").boundingBox(), await texto.boundingBox()];
        assert.ok(apoio.y >= titulo.y + titulo.height, "a explicação fica embaixo do nome");
        assert.deepEqual(await lugar(), antes, `algo andou em ${width}px`);
      }
      await ana.screenshot({ path: `outputs/perguntar-${width}.png` });
      await ana.context().close();
    }
  },
  // Nenhum título sozinho no menu de três pontos da barra.
  async ferramentas(loja) {
    const ana = await entrar("ana");
    await abrir(ana, loja);
    await ana.locator(".App-toolbar__extra-tools-trigger").click();
    const menu = ana.locator(".App-toolbar__extra-tools-dropdown");
    await menu.getByText("Ponteiro de laser").waitFor();
    assert.doesNotMatch(await menu.innerText(), /Gerar/);
  },
  async ia(loja) {
    const ana = await entrar("ana");
    await abrir(ana, loja);
    await botao(ana, "Pedir ao Otto").click();
    // Sem nenhuma IA, o painel oferece as assinaturas e as onze chaves ali mesmo.
    await ana.getByText("Esperando o seu computador").waitFor();
    await ana.getByRole("button", { name: /^Mais \d+ opções/ }).click();
    assert.equal(await ana.getByRole("button", { name: /^Conectar / }).count(), 11);
    await ana.evaluate(() => localStorage.setItem("drawly-ia-escolha", JSON.stringify({ agent: "claude" })));
    await ana.reload();
    await botao(ana, "Pedir ao Otto").click();
    const pedir = async (texto) => {
      await ana.getByLabel("Mensagem para o Otto").fill(texto);
      await ana.keyboard.press("Enter");
    };
    // Pedido com o computador desligado espera na fila.
    await pedir("O site está lento. Põe um cache aí.");
    await ana.getByText(/quando o seu computador ligar/).first().waitFor();
    const pc = await ligarComputador("ana");
    try {
      await ana.locator(".ai-offer").getByText(/colocou/).waitFor({ timeout: 40000 });
      const antes = (await lerConta(ana, `quadros?select=conteudo&id=eq.${loja}`))[0].conteudo.elements;
      assert.ok(!antes.some((e) => e.text === "Redis"), "a proposta não pode entrar sozinha");
      await ana.waitForTimeout(900);
      await ana.screenshot({ path: "outputs/estudio-ia.png" });
      assert.match(await ana.locator(".ai-offer > p").innerText(), /colocou 1 peça e 1 seta e mudou 1 peça/);
      await botao(ana, "Manter").click();
      await ana.locator(".ai-offer").waitFor({ state: "detached" });
      await ana.waitForTimeout(2500);
      const depois = (await lerConta(ana, `quadros?select=conteudo&id=eq.${loja}`))[0].conteudo.elements.filter((e) => !e.isDeleted);
      for (const texto of ["Redis", "Pagamento"]) assert.ok(depois.some((e) => e.text === texto), `faltou ${texto}`);
      for (const desenho of ["icone-redis", "rosto-nina"]) {
        assert.ok(depois.some((e) => e.fileId === desenho), `faltou ${desenho}`);
        assert.equal((await lerConta(ana, `arquivos_quadro?select=file_id&quadro_id=eq.${loja}&file_id=eq.${desenho}`)).length, 1);
      }
      await ana.screenshot({ path: "outputs/estudio-ia-ficou.png" });
      await pedir("Boa. Agora vira tarefa.");
      await ana.getByText(/colocou 1 cartão e escreveu no documento/).waitFor({ timeout: 30000 });
      await botao(ana, "Manter").click();
      await ana.locator(".doc-page").getByText("Frete", { exact: true }).waitFor();
      await ana.waitForTimeout(2500);
      const [kanban] = await lerConta(ana, `kanbans?select=conteudo&quadro_id=eq.${loja}`);
      assert.ok(JSON.stringify(kanban.conteudo).includes("Ligar o Redis na API"));
      await ana.screenshot({ path: "outputs/estudio-ia-documento.png" });
      await pedir("Isso demora");
      await ana.getByText("Leu o quadro").last().waitFor({ timeout: 20000 });
      await botao(ana, "Parar").click();
      await ana.locator(".ai-turn").last().getByText(/parou|cancel/i).waitFor();
      await ana.goto(SITE);
      await ana.locator(".sidebar, nav, aside").getByText("Otto", { exact: true }).first().click();
      await ana.getByText(/Ligado em/).first().waitFor();
      await ana.getByText("O site está lento. Põe um cache aí.").first().waitFor();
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
      localStorage.setItem("drawly-ia-escolha", JSON.stringify({ agent: "chave", service: "anthropic" }));
    }, caio.id);
    let recebido;
    await ana.route("https://api.anthropic.com/**", async (rota) => {
      if (rota.request().method() === "OPTIONS") return rota.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
      recebido = rota.request().postDataJSON();
      const mudanca = JSON.stringify({
        diagramas: [{ id: "", texto: "Site > API: pedido\nAPI > Postgres" }],
        notas: [{ texto: "Pix cai na hora", tamanho: "normal", perto_de: "" }],
      });
      const vitrine = JSON.stringify({ titulo: "Design system da Loja", apagar: ["tudo"], cores: [{ nome: "Marca", hex: "#1971c2", principal: true }, { nome: "Erro", hex: "#e03131" }], botoes: [{ texto: "Comprar", tipo: "primario" }], tipografia: [{ nome: "Título", tamanho: 32, negrito: true }] });
      const [bloco, pedaco, parada] = recebido.messages.length > 1
        ? [{ type: "text", text: "" }, { type: "text_delta", text: "Desenhei o caminho do pedido." }, "end_turn"]
        : /Pedido: .*design system/.test(JSON.stringify(recebido.messages))
          ? [{ type: "tool_use", id: "t1", name: "design_system", input: {} }, { type: "input_json_delta", partial_json: vitrine }, "tool_use"]
          : [{ type: "tool_use", id: "t1", name: "mudar_quadro", input: {} }, { type: "input_json_delta", partial_json: mudanca }, "tool_use"];
      const eventos = [
        { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: recebido.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
        { type: "content_block_start", index: 0, content_block: bloco },
        { type: "content_block_delta", index: 0, delta: pedaco },
        { type: "content_block_stop", index: 0 },
        { type: "message_delta", delta: { stop_reason: parada, stop_sequence: null }, usage: { output_tokens: 9 } },
        { type: "message_stop" },
      ];
      return rota.fulfill({ status: 200, contentType: "text/event-stream", headers: { "access-control-allow-origin": "*" }, body: eventos.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("") });
    });
    await abrir(ana, quadro.id);
    await botao(ana, "Pedir ao Otto").click();
    await ana.getByLabel("Mensagem para o Otto").fill("Desenha o caminho do pedido");
    await ana.keyboard.press("Enter");
    await ana.locator(".ai-offer").getByText("colocou 4 peças e 2 setas").waitFor();
    await ana.getByText("Desenhei o caminho do pedido.").waitFor();
    assert.equal(recebido.model, "claude-haiku-5-5");
    assert.ok(recebido.tools.some((t) => t.name === "mudar_quadro") && recebido.tools.some((t) => /^web_search/.test(t.type ?? "")));
    await ana.waitForTimeout(700);
    await ana.screenshot({ path: "outputs/estudio-chave.png" });
    await botao(ana.locator(".ai-offer"), "Desfazer").click();
    await ana.getByText("Você desfez.").waitFor();
    assert.equal((await lerConta(ana, `quadros?select=conteudo&id=eq.${quadro.id}`))[0].conteudo.elements.length, 0);
    // Com a chave também dá para trabalhar ao vivo.
    await ana.evaluate(() => { localStorage.setItem("ao-vivo", "1"); localStorage.removeItem("drawly-ia-perguntar"); });
    await ana.reload();
    await botao(ana, "Pedir ao Otto").click();
    await ana.getByLabel("Mensagem para o Otto").fill("Desenha o caminho do pedido");
    await ana.keyboard.press("Enter");
    await ana.locator(".ai-change").getByText("colocou 4 peças e 2 setas").waitFor();
    await ana.waitForTimeout(3000);
    assert.ok((await lerConta(ana, `quadros?select=conteudo&id=eq.${quadro.id}`))[0].conteudo.elements.some((e) => e.text === "Postgres"));
    assert.equal(recebido.thinking.type, "adaptive");
    // Fast: sem pensar antes, e o novo toma o lugar do antigo.
    await ana.getByRole("button", { name: /Fast/ }).click();
    await ana.getByLabel("Mensagem para o Otto").fill("Refaz como design system");
    await ana.keyboard.press("Enter");
    await ana.locator(".ai-change").nth(1).waitFor();
    await ana.waitForTimeout(3000);
    assert.equal(recebido.thinking.type, "disabled");
    const vivos = (await lerConta(ana, `quadros?select=conteudo&id=eq.${quadro.id}`))[0].conteudo.elements.filter((e) => !e.isDeleted);
    assert.ok(vivos.some((e) => e.text === "Comprar") && !vivos.some((e) => e.text === "Postgres"), vivos.map((e) => e.text).join());
    await ana.screenshot({ path: "outputs/estudio-chave-fast.png" });
  },
  async celular(loja) {
    const { ana, foto, falar } = await celular();
    const titulo = ana.locator(".phone-bottom h1");
    const vivos = async () => (await lerConta(ana, `quadros?select=conteudo&id=eq.${loja}`))[0].conteudo.elements.filter((e) => !e.isDeleted);
    await abrir(ana, loja);
    await ana.waitForTimeout(700);
    assert.equal(await titulo.innerText(), "Cliente");
    await foto("peca");
    // Deslizar anda para a peça do lado, seguindo a seta.
    await ana.mouse.move(320, 330);
    await ana.mouse.down();
    await ana.mouse.move(120, 330, { steps: 6 });
    await ana.mouse.up();
    await ana.waitForTimeout(700);
    assert.equal(await titulo.innerText(), "Site");
    // Segurar a peça e falar: sem IA, na hora, e só entra com Fica.
    const alvo = { boundingBox: async () => ({ x: 206, y: 340, width: 0, height: 0 }) };
    await falar("muda para vitrine", alvo);
    await botao(ana, "Fica").waitFor();
    await ana.waitForTimeout(700);
    await foto("ideia");
    assert.ok(!(await vivos()).some((e) => e.text === "Vitrine"));
    await botao(ana, "Fica").click();
    await ana.waitForTimeout(2600);
    assert.ok((await vivos()).some((e) => e.text === "Vitrine"));
    await falar("liga com o stripe", ana.locator(".phone-talk:visible"));
    await botao(ana, "Tira").click();
    await botao(ana, "Tira").waitFor({ state: "detached" });
    await botao(ana, "Ver o quadro inteiro").click();
    await ana.waitForTimeout(700);
    await foto("mapa");
    await botao(ana, "Ver o quadro inteiro").click();
    // Pedido maior, com o computador desligado.
    await falar("põe um cache antes do banco", ana.locator(".phone-talk:visible"));
    await ana.getByText("Seu computador está dormindo").waitFor();
    await foto("dormindo");
    await botao(ana, "Fazer quando ele acordar").click();
    await ana.getByText("Guardado na fila").waitFor();
    const pc = await ligarComputador("ana");
    try {
      await botao(ana, "Fica").waitFor({ timeout: 40000 });
      await ana.waitForTimeout(900);
      await foto("ia");
      await botao(ana, "Fica").click();
      // As peças entram em sequência; depois o quadro salva sozinho.
      let entrou = false;
      for (let i = 0; i < 40 && !entrou; i++) { await ana.waitForTimeout(250); entrou = (await vivos()).some((e) => e.text === "Redis"); }
      assert.ok(entrou, "Fica guarda o desenho");
      // Do papel: a foto chega na IA e some do banco quando o pedido termina.
      await botao(ana, "Fotografar um papel").click();
      await ana.locator(".paper-camera input[type=file]").setInputFiles("public/brand/og.png");
      await ana.getByText(/Vi a foto/).waitFor({ timeout: 40000 });
      await ana.waitForTimeout(400);
      await foto("resposta");
      const pedidos = await lerConta(ana, `pedidos_ia?select=contexto&quadro_id=eq.${loja}`);
      assert.ok(pedidos.every((p) => !p.contexto.foto));
      await botao(ana, "Certo").click();
    } catch (erro) {
      console.log(pc.saida());
      throw erro;
    } finally {
      pc.desligar();
    }
    await botao(ana, "Mais").click();
    await ana.getByRole("menuitem", { name: "Documento" }).click();
    await ana.locator(".doc-page .bn-editor").waitFor();
    await foto("documento");
    await botao(ana, "Mais").click();
    await ana.getByRole("menuitem", { name: "Comentários" }).click();
    await foto("comentarios");
    await ana.locator(".thread-row").first().click();
    await ana.locator(".comment-pop").waitFor();
    await ana.waitForTimeout(600);
    await foto("conversa");
    await ana.mouse.click(200, 120);
    await ana.locator(".comment-pop").waitFor({ state: "detached" });
    await botao(ana, "Mais").click();
    await ana.getByRole("menuitem", { name: "Todas as ferramentas" }).click();
    await ana.waitForTimeout(500);
    await foto("ferramentas");
    await botao(ana, "Modo simples").click();
    // Deitado vira papel.
    await ana.setViewportSize({ width: 839, height: 412 });
    await ana.evaluate(() => {
      Object.defineProperty(screen.orientation, "type", { get: () => "landscape-primary" });
      window.dispatchEvent(new Event("resize"));
    });
    await ana.locator(".phone-inks").waitFor();
    await botao(ana, "Azul").click();
    await ana.mouse.move(200, 100);
    await ana.mouse.down();
    await ana.mouse.move(420, 180, { steps: 8 });
    await ana.mouse.move(300, 260, { steps: 8 });
    await ana.mouse.up();
    await ana.waitForTimeout(2600);
    await foto("deitado");
    const traco = (await vivos()).find((e) => e.type === "freedraw");
    assert.equal(traco?.strokeColor, "#2b6cff");
    await botao(ana, "Desfazer traço").click();
    await ana.waitForTimeout(2600);
    assert.ok(!(await vivos()).some((e) => e.type === "freedraw"));
  },
  async landing() {
    // O nome já sumiu uma vez para quem usa o tema escuro: a página é sempre clara.
    for (const tema of ["light", "dark"]) {
      const p = await (await navegador.newContext({ colorScheme: tema })).newPage();
      await p.addInitScript((t) => localStorage.setItem("cloud-theme", t), tema);
      await p.goto(SITE);
      const nome = p.locator(".landing .brand-wordmark").first();
      await nome.waitFor();
      assert.equal(await nome.evaluate((e) => getComputedStyle(e).filter), "none");
      assert.ok(await nome.evaluate((e) => e.complete && e.naturalWidth > 0));
      await p.context().close();
    }
  },
  async celularInicio(loja) {
    const { ana, foto, falar } = await celular();
    await abrir(ana, loja);
    await ana.locator(".phone-bottom").getByText("Cliente").waitFor();
    await ana.locator(".phone-studio").getByRole("button", { name: /^Site/ }).dispatchEvent("click");
    await ana.waitForTimeout(500);
    await ana.goto(SITE);
    await ana.getByText(/Você parou em/).waitFor();
    await ana.waitForTimeout(900);
    await foto("inicio");
    await botao(ana, "Lugares").click();
    await ana.waitForTimeout(400);
    await foto("lugares");
    await ana.locator(".phone-places").getByRole("button", { name: "Kanban", exact: true }).click();
    await ana.locator(".board-open").first().click();
    await ana.locator(".kanban-column").first().waitFor();
    await foto("kanban");
    await falar("nova tarefa: ligar para a gráfica", ana.locator(".phone-talk:visible"));
    await ana.getByText("“Ligar para a gráfica” entra em A fazer").waitFor();
    await foto("kanban-fala");
    await botao(ana, "Fica").click();
    await ana.locator(".kanban-card").getByText("Ligar para a gráfica").waitFor();
    await ana.goto(SITE);
    await falar("Fluxo de entrega", ana.locator(".phone-talk:visible"));
    await ana.getByText("Seu computador está dormindo").waitFor({ timeout: 15000 });
    assert.match(await ana.locator(".phone-top").innerText(), /Fluxo de entrega/);
    await foto("novo");
  },
  async camadas(loja) {
    const ana = await entrar("ana");
    await abrir(ana, loja);
    // Uma foto de mentira colada no quadro: céu, bola e quadrado.
    await ana.evaluate(async () => {
      const tela = document.createElement("canvas");
      [tela.width, tela.height] = [900, 600];
      const c = tela.getContext("2d");
      const ceu = c.createLinearGradient(0, 0, 0, 600);
      ceu.addColorStop(0, "#9cc9ee");
      ceu.addColorStop(1, "#e9dcc4");
      c.fillStyle = ceu;
      c.fillRect(0, 0, 900, 600);
      c.fillStyle = "#c0392b";
      c.beginPath();
      c.arc(330, 310, 140, 0, 7);
      c.fill();
      c.fillStyle = "#2d6a4f";
      c.fillRect(540, 260, 230, 230);
      const png = await new Promise((r) => tela.toBlob(r, "image/png"));
      const dados = new DataTransfer();
      dados.items.add(new File([png], "foto.png", { type: "image/png" }));
      const alvo = document.querySelector(".excalidraw canvas.interactive");
      alvo.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, clientX: 700, clientY: 620, dataTransfer: dados }));
    });
    await botao(ana, "Separar em camadas").waitFor();
    const pc = await ligarComputador("ana");
    try {
      await ana.waitForTimeout(1500);
      await botao(ana, "Separar em camadas").click();
      await ana.getByText(/separou a foto em 3 camadas/).waitFor({ timeout: 40000 });
      await ana.waitForTimeout(500);
      await ana.screenshot({ path: "outputs/estudio-camadas-proposta.png" });
      await botao(ana, "Manter").click();
      await ana.locator(".ai-offer").waitFor({ state: "detached" });
    } catch (erro) {
      console.log(pc.saida());
      throw erro;
    } finally {
      pc.desligar();
    }
    await botao(ana.locator(".ai-panel"), "Fechar").click();
    await ana.waitForTimeout(3500);
    const camadas = async () => (await lerConta(ana, `quadros?select=conteudo&id=eq.${loja}`))[0].conteudo.elements.filter((e) => !e.isDeleted && e.customData?.camada);
    assert.deepEqual((await camadas()).map((e) => [e.customData.camada, e.locked, e.status]), [["Fundo", true, "saved"], ["Quadrado", false, "saved"], ["Bola", false, "saved"]]);
    // Recarregar traz as imagens de volta; arrastar a bola mostra o fundo fechado.
    await abrir(ana, loja);
    await ana.waitForTimeout(1500);
    const bola = (await camadas()).find((e) => e.customData.camada === "Bola");
    const lugar = await ana.evaluate(([x, y]) => {
      const c = document.querySelector(".studio .excalidraw");
      return c && [x, y];
    }, [bola.x, bola.y]);
    assert.ok(lugar);
    await ana.keyboard.press("Escape");
    const foto = ana.locator(".excalidraw canvas.interactive");
    const area = await foto.boundingBox();
    // Acha a bola pela cor na tela.
    const ponto = await ana.evaluate(() => {
      const c = document.querySelector(".excalidraw canvas.static");
      const { data, width, height } = c.getContext("2d").getImageData(0, 0, c.width, c.height);
      let sx = 0, sy = 0, n = 0;
      for (let y = 0; y < height; y += 3) for (let x = 0; x < width; x += 3) {
        const i = (y * width + x) * 4;
        if (data[i] > 180 && data[i + 1] < 80 && data[i + 2] < 70) { sx += x; sy += y; n++; }
      }
      return n > 20 ? [(sx / n) * (c.clientWidth / width), (sy / n) * (c.clientHeight / height)] : null;
    });
    assert.ok(ponto, "a bola sumiu depois de recarregar");
    await ana.mouse.move(area.x + ponto[0], area.y + ponto[1]);
    await ana.mouse.down();
    await ana.mouse.move(area.x + ponto[0] - 60, area.y + ponto[1] - 150, { steps: 8 });
    await ana.mouse.up();
    await botao(ana, "Camadas").click();
    await ana.locator(".layer-list li.selected").getByText("Bola").waitFor();
    await botao(ana, "Esconder Quadrado").click();
    await ana.waitForTimeout(600);
    await ana.screenshot({ path: "outputs/estudio-camadas.png" });
    await botao(ana, "Mostrar Quadrado").click();
  },
  async github(loja) {
    const ana = await entrar("ana");
    const compose = "services:\n  api:\n    build: .\n    depends_on: [postgres]\n  postgres:\n    image: postgres:16\n";
    await ana.route("https://api.github.com/**", (rota) => {
      const caminho = new URL(rota.request().url()).pathname.replace("/repos/loja/api", "");
      const ref = new URL(rota.request().url()).searchParams.get("ref");
      const json = (v) => rota.fulfill({ json: v, headers: { "access-control-allow-origin": "*" } });
      if (rota.request().method() === "OPTIONS") return rota.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
      if (!caminho) return json({ default_branch: "main" });
      if (caminho.startsWith("/git/trees")) return json({ tree: [{ path: "docker-compose.yml", type: "blob" }, { path: "src/a.ts", type: "blob" }] });
      if (caminho === "/pulls") return json([{ number: 7, title: "Guardar produtos em cache", html_url: "https://github.com/loja/api/pull/7", user: { login: "caio" }, head: { sha: "abc" } }]);
      if (caminho === "/pulls/7/files") return json([{ filename: "docker-compose.yml", status: "modified" }]);
      return rota.fulfill({ body: ref === "abc" ? compose.replace("[postgres]", "[postgres, cache]") + "  cache:\n    image: redis:7\n" : compose, headers: { "access-control-allow-origin": "*" } });
    });
    await abrir(ana, loja);
    await noMenu(ana, "Mais", "Ligar ao GitHub");
    await ana.getByLabel("Repositório").fill("https://github.com/loja/api");
    await botao(ana, "Ligar repositório").click();
    await ana.getByText("O desenho ainda não.").waitFor();
    await ana.getByText("“Guardar produtos em cache”").waitFor();
    await ana.locator(".proposal-drawing svg").waitFor({ state: "attached" });
    await ana.waitForTimeout(900);
    await ana.screenshot({ path: "outputs/estudio-github.png" });
    await botao(ana, "Colocar no quadro").click();
    await ana.getByText("Pronto, já está no quadro.").waitFor();
    let elementos, redis;
    for (let i = 0; i < 24 && !redis; i++) {
      await ana.waitForTimeout(500);
      elementos = (await lerConta(ana, `quadros?select=conteudo&id=eq.${loja}`))[0].conteudo.elements.filter((e) => !e.isDeleted);
      redis = elementos.find((e) => e.text === "Redis");
    }
    assert.ok(redis, "o desenho aceito não chegou ao banco");
    const seta = elementos.find((e) => e.type === "arrow" && e.endBinding?.elementId === redis.containerId);
    assert.equal(elementos.find((e) => e.containerId === seta.startBinding.elementId).text, "API da loja");
    await ana.screenshot({ path: "outputs/estudio-github-ficou.png" });
    await ana.reload();
    await botao(ana, "Mais").click();
    await ana.getByRole("menuitem", { name: "GitHub", exact: true }).waitFor();
  },
  async mcp(loja) {
    // O que o MCP escreve no documento precisa abrir no editor de verdade.
    const { acrescentar, blocosDe, mudarBlocos, textoDe } = await import("../mcp/documento.mjs");
    const { entrar: conta } = await import("./dados-locais.mjs");
    const conectada = await conta(API, "ana");
    const blocos = blocosDe("# Entrega\n\nSai **toda sexta**, `sem falta`.\n\n- [x] Embalar\n- [ ] Postar\n\n1. Etiqueta\n2. Correio\n\n> Promessa é dívida\n\n```js\nconst dia = 5;\n```\n\n- fora\n  - dentro\n\n| Item | Preço |\n| --- | --- |\n| Caixa | R$ 4 |\n\n> [!nota] Fecha às 18\n\nVeja o [mapa](https://example.com).\n\n---\n\n```diagrama\nLoja > Correio\n```");
    await conectada.rpc("drawly_documento_salvar", { p_quadro: loja, p_revisao: 0, p_estado: acrescentar("", blocos), p_blocos: blocos, p_texto: textoDe(blocos), p_principal: false });
    const ana = await entrar("ana");
    await abrir(ana, loja);
    await botao(ana, "Lado a lado").click();
    const pagina = ana.locator(".doc-page");
    for (const texto of ["Entrega", "toda sexta", "sem falta", "Embalar", "Correio", "Promessa é dívida", "dentro", "R$ 4", "Fecha às 18", "mapa"]) await pagina.getByText(texto, { exact: true }).first().waitFor();
    assert.equal(await pagina.locator("input[type=checkbox]:checked").count(), 1);
    await pagina.locator(".doc-drawing svg").waitFor();
    assert.equal(await pagina.locator("a[href='https://example.com']").count(), 1);
    await ana.screenshot({ path: "outputs/estudio-mcp-documento.png" });
    // E continua editável, sem perder o que já estava.
    await pagina.getByText("Embalar", { exact: true }).click();
    await ana.keyboard.press("End");
    await ana.keyboard.type(" com carinho");
    await ana.waitForTimeout(2500);
    const [doc] = await lerConta(ana, `documentos?select=texto&quadro_id=eq.${loja}`);
    assert.match(doc.texto, /Embalar com carinho/);
    assert.match(doc.texto, /Correio/);
    // A IA troca um bloco e apaga outro com o documento aberto.
    const [atual] = await lerConta(ana, `documentos?select=*&quadro_id=eq.${loja}`);
    const bloco = (texto) => atual.blocos.find((b) => JSON.stringify(b.content ?? "").includes(texto)).id;
    const novo = mudarBlocos(atual.estado, atual.blocos, [{ acao: "trocar", bloco: bloco("Promessa"), texto: "> Combinado não sai caro" }, { acao: "apagar", bloco: bloco("Fecha às") }]);
    await conectada.rpc("drawly_documento_salvar", { p_quadro: loja, p_revisao: atual.revisao, p_estado: novo.estado, p_blocos: novo.blocos, p_texto: textoDe(novo.blocos), p_principal: false });
    await pagina.getByText("Combinado não sai caro").waitFor();
    assert.equal(await pagina.getByText("Fecha às 18").count(), 0);
    await pagina.getByText("Embalar com carinho").waitFor();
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
