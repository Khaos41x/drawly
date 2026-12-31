// O documento no navegador, com o backend local.
// Antes: node scripts/servidor-local.mjs 54331, e o Vite com --mode teste-local --port 5209 e VITE_SUPABASE_URL=http://127.0.0.1:54331
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { entrar as conta, semear } from "./dados-locais.mjs";
const API = process.env.API ?? "http://127.0.0.1:54331", SITE = process.env.SITE ?? "http://127.0.0.1:5209/";
const nav = await chromium.launch({ channel: "chrome", headless: true });
const erros = [], so = process.argv[2];

async function abrir(nome, quadro, { modo = "documento", ...op } = {}) {
  const c = await nav.newContext({ viewport: { width: 1440, height: 900 }, locale: "pt-BR", permissions: ["clipboard-read", "clipboard-write"], ...op });
  const p = await c.newPage(); p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => erros.push(`${nome}: ${e.message}`));
  const s = await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", body: JSON.stringify({ email: `${nome}@example.com`, password: "teste1234" }) })).json();
  await p.addInitScript(([s, q, m]) => { localStorage.setItem("sb-127-auth-token", JSON.stringify(s)); localStorage.setItem("drawly-modo:" + q, m); }, [s, quadro, modo]);
  await p.goto(`${SITE}?quadro=${quadro}`);
  return p;
}
const pronto = (p) => p.locator(".doc-page .bn-editor").waitFor({ timeout: 40000 });
const novo = async (rotulo) => (await semear(API, `${rotulo} ${crypto.randomUUID().slice(0, 8)}`)).loja;
/** Cada bloco como "tipo:profundidade:texto"; o parágrafo vazio do fim não conta. */
const blocos = (p) => p.locator(".bn-editor").evaluate((e) => {
  const nomes = { paragraph: "p", heading: "h", bulletListItem: "li", numberedListItem: "ol", checkListItem: "tarefa", quote: "citação", codeBlock: "código", toggleListItem: "dobrável" };
  const tudo = [...e.querySelectorAll(".bn-block-content")].map((b) => {
    let nivel = -1; for (let n = b; n !== e; n = n.parentElement) if (n.classList.contains("bn-block-group")) nivel++;
    const tipo = b.dataset.contentType, copia = (b.querySelector(".bn-inline-content") ?? b).cloneNode(true);
    copia.querySelectorAll?.(".doc-peer").forEach((n) => n.remove());
    return `${nomes[tipo] ?? tipo}${tipo === "heading" ? b.dataset.level ?? 1 : ""}:${nivel}:${copia.textContent.replaceAll("\u2060", "")}`;
  });
  while (tudo.at(-1) === "p:0:") tudo.pop();
  return tudo;
});
const igual = async (p, esperado, aviso) => {
  let atual;
  for (let i = 0; i < 100; i++) { atual = await blocos(p); if (JSON.stringify(atual) === JSON.stringify(esperado)) return; await p.waitForTimeout(80); }
  assert.deepEqual(atual, esperado, aviso);
};
const limpar = async (p) => { const k = p.keyboard; await p.locator(".bn-editor").click(); for (let i = 0; i < 3; i++) await k.press("Control+a"); await k.press("Backspace"); await k.press("Backspace"); await igual(p, [], "limpar"); };
const colar = async (p, texto) => { await p.evaluate((t) => navigator.clipboard.writeText(t), texto); await p.keyboard.press("Control+v"); };
const menu = (p) => p.locator(".doc-menu");

const partes = {
  async escrever() {
    const p = await abrir("ana", await novo("Escrever")); await pronto(p); const k = p.keyboard;
    await p.waitForFunction(() => document.activeElement?.classList.contains("bn-editor"));
    await k.type("Primeira"); await k.press("Enter"); await k.type("Segunda"); await igual(p, ["p:0:Primeira", "p:0:Segunda"], "página vazia já aceita texto; Enter abre bloco");
    await k.press("Home"); await k.press("Backspace"); await igual(p, ["p:0:PrimeiraSegunda"], "Backspace no começo junta");
    await k.press("Enter"); await igual(p, ["p:0:Primeira", "p:0:Segunda"], "Enter no meio divide");
    await limpar(p);
    await k.type("# Título"); await k.press("Enter"); await k.type("- um"); await k.press("Enter"); await k.type("dois");
    await k.press("Tab"); await igual(p, ["h1:0:Título", "li:0:um", "li:1:dois"], "atalhos e Tab");
    await k.press("Shift+Tab"); await k.press("Enter"); await k.press("Enter"); await k.type("[] fazer"); await k.press("Enter"); await k.press("Enter"); await k.type('" frase');
    await igual(p, ["h1:0:Título", "li:0:um", "li:0:dois", "tarefa:0:fazer", "citação:0:frase"], "Enter em item vazio sai da lista");
    await k.press("Home"); await k.press("Backspace"); await igual(p, ["h1:0:Título", "li:0:um", "li:0:dois", "tarefa:0:fazer", "p:0:frase"], "Backspace no começo tira a formatação");
    await limpar(p);
    await k.type("abc"); await p.waitForTimeout(650); await k.type(" def"); await k.press("Control+z"); await igual(p, ["p:0:abc"], "desfazer");
    await k.press("Control+Shift+z"); await igual(p, ["p:0:abc def"], "refazer");
    await limpar(p);
    const cdp = await p.context().newCDPSession(p);
    await cdp.send("Input.imeSetComposition", { text: "~", selectionStart: 1, selectionEnd: 1 }); await cdp.send("Input.insertText", { text: "ã" }); await k.type("o"); await igual(p, ["p:0:ão"], "acento");
    await k.type(" e/ou"); assert.equal(await menu(p).count(), 0, "e/ou não abre o menu");
    const fim = await p.locator(".bn-editor").boundingBox(); await p.mouse.click(fim.x + 80, fim.y + fim.height + 120); await k.type("embaixo"); await igual(p, ["p:0:ão e/ou", "p:0:embaixo"], "clique no vazio");
    // O cursor do Tab não desliza: a posição já é a final no quadro seguinte.
    await limpar(p); await k.type("- a"); await k.press("Enter"); await k.type("b");
    const x = () => p.evaluate(() => getSelection().getRangeAt(0).getBoundingClientRect().left);
    await k.press("Tab"); await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); const logo = await x(); await p.waitForTimeout(350); assert.ok(Math.abs(logo - (await x())) < 0.5, "cursor não desliza no Tab");
    assert.notEqual(await p.locator(".bn-editor").evaluate((e) => getComputedStyle(e).caretColor), "rgba(0, 0, 0, 0)");
  },
  async menu() {
    const p = await abrir("ana", await novo("Menu")); await pronto(p); const k = p.keyboard; await p.locator(".bn-editor").click();
    const escolhido = () => menu(p).locator("[aria-selected=true]");
    await k.type("/"); await menu(p).waitFor(); assert.equal(await escolhido().count(), 1); await k.press("ArrowUp");
    assert.match(await escolhido().innerText(), /Linha divisória/, "sobe para o último"); await p.waitForTimeout(150);
    const [m, o] = [await menu(p).boundingBox(), await escolhido().boundingBox()]; assert.ok(o.y >= m.y && o.y + o.height <= m.y + m.height, "a opção escolhida fica à vista");
    await k.press("Escape"); await menu(p).waitFor({ state: "detached" }); await limpar(p);
    for (const [busca, tecla, esperado] of [["titulo", "Enter", "h1:0:x"], ["tarfa", "Enter", "tarefa:0:x"], ["citaçao", "Tab", "citação:0:x"], ["numerda", "Enter", "ol:0:x"]]) {
      await k.type("/" + busca); await menu(p).locator("[role=option]").first().waitFor(); await p.waitForTimeout(120); await k.press(tecla); await k.type("x"); await igual(p, [esperado], busca); await limpar(p);
    }
    await k.type("/zzzzzz"); await p.waitForTimeout(200); await k.press("Escape"); await limpar(p);
    await k.type("/diagrama"); await p.waitForTimeout(200); await k.press("Enter"); const caixa = p.getByLabel("Texto do diagrama"); await caixa.waitFor(); assert.ok(await caixa.evaluate((e) => e === document.activeElement), "o diagrama abre pronto para escrever");
    await k.type("Cliente > Site"); await p.locator(".doc-drawing svg").waitFor(); assert.equal(await caixa.inputValue(), "Cliente > Site"); await k.press("Escape"); await caixa.waitFor({ state: "detached" });
  },
  async colar() {
    const p = await abrir("ana", await novo("Colar")); await pronto(p); const k = p.keyboard; await p.locator(".bn-editor").click();
    await colar(p, "Uma linha\n\nOutra linha"); await igual(p, ["p:0:Uma linha", "p:0:Outra linha"], "texto puro"); await limpar(p); await p.waitForTimeout(700);
    // Os 700 ms acima passam do tempo em que o desfazer junta ações seguidas.
    await colar(p, "## Plano\n\n- um\n  - dentro\n- dois\n\n1. passo\n\n- [x] feito\n\n> frase\n\n**forte** e `codigo`");
    await igual(p, ["h2:0:Plano", "li:0:um", "li:1:dentro", "li:0:dois", "ol:0:passo", "tarefa:0:feito", "citação:0:frase", "p:0:forte e codigo"], "Markdown");
    assert.equal(await p.locator(".bn-editor strong").innerText(), "forte"); await k.press("Control+z"); await igual(p, [], "um desfazer tira tudo o que foi colado");
  },
  async titulo() {
    const quadro = await novo("Titulo"), p = await abrir("ana", quadro); await pronto(p); const k = p.keyboard;
    const h = p.locator(".doc-page > h1"), antigo = await h.textContent();
    await h.click(); await k.press("Control+a"); await k.type("Notas de IA"); await k.press("Enter"); await k.type("texto"); await igual(p, ["p:0:texto"], "Enter leva ao texto");
    await h.click(); await k.press("End"); await k.type(" errado"); await k.press("Escape"); assert.equal(await h.textContent(), "Notas de IA", "Esc volta atrás");
    await h.click(); await k.press("End"); await k.type(" 2"); await p.locator(".doc-by").click(); await p.waitForTimeout(1500);
    await p.reload(); await pronto(p); assert.equal(await h.textContent(), "Notas de IA 2", `clicar fora guarda (era ${antigo})`);
    assert.equal(await p.locator("dialog[open]").count(), 0);
  },
  /** O índice mede o espaço ao lado do texto, não a janela: nunca encosta nele, com ou sem o Otto. */
  async comentar() {
    // Um arquivo criado como documento: nada aqui pode abrir o quadro do lado.
    const { texto: id } = await semear(API, `Comentar ${crypto.randomUUID().slice(0, 8)}`);
    const p = await abrir("ana", id); await pronto(p); const k = p.keyboard;
    const so = async (aviso) => { assert.equal(await p.locator(".studio.documento").count(), 1, `continua só o documento: ${aviso}`); };
    const icone = p.locator(".studio-bar").getByRole("button", { name: "Comentar", exact: true }), painel = p.locator(".side-panel"), cartao = p.locator(".doc-comment.open"), campo = cartao.getByLabel("Comente. Use @ para chamar alguém");
    const marcas = () => p.evaluate(() => ["doc-comentario", "doc-comentario-aberto"].flatMap((n) => [...(CSS.highlights.get(n) ?? [])].map((r) => { const a = document.createRange(); a.setStart(document.querySelector(".bn-editor"), 0); a.setEnd(r.startContainer, r.startOffset); return `${a.toString().length}:${r}`; })));
    const marca = async (esperado, aviso) => { let m; for (let i = 0; i < 40; i++) { m = await marcas(); if (JSON.stringify(m.sort()) === JSON.stringify(esperado.sort())) return; await p.waitForTimeout(80); } assert.deepEqual(m, esperado, aviso); };
    await p.locator(".bn-editor").click(); await limpar(p); await colar(p, "frete caro e frete justo\n\nSegundo parágrafo.\n\nTerceiro.\n\n" + "Um parágrafo para rolar. ".repeat(200));
    await p.locator(".bn-block-content", { hasText: "Terceiro." }).waitFor(); await p.locator(".doc-scroll").evaluate((e) => e.scrollTo(0, 0));
    // Trecho escolhido + ícone: o comentário nasce ao lado, na palavra certa entre duas iguais.
    const primeiro = p.locator(".bn-inline-content").first();
    await primeiro.click(); await k.press("Home"); for (let i = 0; i < 13; i++) await k.press("ArrowRight"); for (let i = 0; i < 5; i++) await k.press("Shift+ArrowRight");
    await icone.click(); await campo.waitFor(); await so("com trecho"); assert.equal(await painel.count(), 0, "não abre o painel"); await marca(["13:frete"], "marca a segunda palavra");
    assert.ok(await campo.evaluate((e) => e === document.activeElement), "já se pode digitar"); await k.type("Quanto fica?"); await k.press("Enter"); await cartao.locator(".comment").getByText("Quanto fica?").waitFor();
    // Clicar fora recolhe; clicar nas palavras abre de novo, sem a página pular.
    await p.mouse.click(200, 500); await cartao.waitFor({ state: "detached" }); const alto = () => p.locator(".doc-scroll").evaluate((e) => e.scrollTop), antes = await alto();
    const ponto = await p.evaluate(() => { const [r] = CSS.highlights.get("doc-comentario"); const b = r.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
    await p.mouse.click(...ponto); await cartao.locator(".comment").getByText("Quanto fica?").waitFor(); await p.waitForTimeout(500); assert.equal(await alto(), antes, "a página não pula");
    await p.mouse.click(200, 500); await cartao.waitFor({ state: "detached" });
    // O comentário anda com o texto e não cresce com o que se escreve depois.
    await primeiro.click(); await k.press("Home"); await k.type("Um "); await marca(["16:frete"], "acompanha o texto"); await k.press("Home"); for (let i = 0; i < 21; i++) await k.press("ArrowRight"); await k.type("s"); await marca(["16:frete"], "não cresce");
    // Sem nada escolhido: a página toda, no painel, com o campo pronto.
    await p.locator(".bn-inline-content").nth(1).click(); await icone.click(); await painel.waitFor(); await so("sem trecho");
    assert.equal(await p.getByRole("button", { name: "Comentar no quadro" }).count(), 0, "documento não fala em quadro"); assert.equal(await painel.locator("q").innerText(), "frete", "o painel mostra o trecho");
    const pagina = painel.getByLabel("Comentar na página"); assert.ok(await pagina.evaluate((e) => e === document.activeElement)); await k.type("Falta falar do prazo"); await k.press("Enter"); await painel.locator(".thread-row", { hasText: "Falta falar do prazo" }).click(); await painel.locator(".comment-card").getByText("Falta falar do prazo").waitFor(); await so("depois de enviar");
    await painel.getByRole("button", { name: "Fechar" }).click();
    // Atalho no bloco do cursor e menu da alça; os rostos na mesma linha não se cobrem.
    await p.locator(".bn-inline-content").nth(1).click(); await k.press("Control+Shift+m"); await campo.waitFor(); await k.type("Bloco todo"); await k.press("Enter"); await cartao.locator(".comment").getByText("Bloco todo").waitFor(); await p.mouse.click(200, 500); await marca(["16:frete", "28:Segundo parágrafo."], "o atalho pega o bloco");
    for (const t of ["Mais um", "E outro"]) {
      await p.mouse.move(700, 700); await p.locator(".bn-block-content", { hasText: "Segundo" }).hover(); await p.waitForTimeout(150); await p.locator(".bn-side-menu button").last().click(); await p.getByRole("menuitem", { name: "Comentar" }).click(); await campo.waitFor(); await p.waitForTimeout(200);
      assert.ok(await campo.evaluate((e) => e === document.activeElement), "o campo recebe o teclado"); await k.type(t); await k.press("Enter"); await cartao.locator(".comment").getByText(t).waitFor(); await p.mouse.click(200, 500); await cartao.waitFor({ state: "detached" });
    }
    await p.waitForTimeout(300); const rostos = await p.locator("button.doc-comment").evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map((b) => [b.top, b.bottom]).sort((a, b) => a[0] - b[0])); assert.equal(rostos.length, 4); for (let i = 1; i < 4; i++) assert.ok(rostos[i][0] >= rostos[i - 1][1], `rostos separados ${JSON.stringify(rostos)}`);
    // O cartão aberto cabe na página em qualquer largura, também com o Otto.
    const cabe = async (aviso) => { await p.waitForTimeout(350); await p.locator("button.doc-comment").first().click(); await p.waitForTimeout(150); const [c, d] = await Promise.all([cartao.boundingBox(), p.locator(".doc-scroll").boundingBox()]); assert.ok(c.x >= d.x && c.x + c.width <= d.x + d.width, `${aviso}: ${JSON.stringify([c, d])}`); assert.equal(await p.locator(".doc-scroll").evaluate((e) => e.scrollWidth - e.clientWidth), 0, `sem rolagem para o lado: ${aviso}`); await p.screenshot({ path: `outputs/comentar-${aviso}.png` }); await k.press("Escape"); };
    for (const w of [1440, 1200, 900]) { await p.setViewportSize({ width: w, height: 800 }); await cabe(String(w)); }
    await p.setViewportSize({ width: 1440, height: 800 }); await p.locator(".ask-button").click(); await cabe("otto"); await p.locator(".ask-button").click();
    // Quem só pode ver também comenta o trecho que escolheu.
    const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", ""), ana = await conta(API, "ana"), caio = await conta(API, "caio");
    await ana.rpc("drawly_criar_convite", { p_id: id, p_token: token, p_permissao: "visualizador" }); await caio.rpc("drawly_aceitar_convite", { p_token: token });
    const v = await abrir("caio", id); await v.locator(".bn-editor").getByText("Terceiro.").waitFor({ timeout: 40000 }); await v.waitForTimeout(500); await v.locator(".bn-editor").getByText("Terceiro.").dblclick();
    await v.locator(".studio-bar").getByRole("button", { name: "Comentar", exact: true }).click(); await v.locator(".doc-comment.open").getByLabel("Comente. Use @ para chamar alguém").fill("Só olhando"); await v.keyboard.press("Enter"); await v.locator(".doc-comment.open .comment").getByText("Só olhando").waitFor(); await v.context().close();
    // Apagado o bloco, a conversa continua lida no painel.
    await p.locator(".bn-block-content", { hasText: "Segundo" }).hover(); await p.waitForTimeout(150); await p.locator(".bn-side-menu button").last().click(); await p.getByRole("menuitem", { name: "Excluir" }).click(); await p.waitForTimeout(400); await p.mouse.click(200, 600); await icone.click(); await painel.locator(".thread-row", { hasText: "Bloco todo" }).click(); await painel.locator(".comment-card").getByText("Bloco todo").waitFor();
    await so("no fim");
  },
  async laser() {
    const id = await novo("Laser"), [ana, bia] = await Promise.all([abrir("ana", id), abrir("bia", id)]); await Promise.all([pronto(ana), pronto(bia)]); await bia.setViewportSize({ width: 1100, height: 800 });
    const k = ana.keyboard; await ana.locator(".bn-editor").click(); await colar(ana, "# Título\n\n[um link](https://example.com)\n\n## Outro\n\n" + "Um parágrafo para rolar. ".repeat(250)); await bia.getByText("um link").waitFor(); await ana.waitForTimeout(700);
    const botao = ana.getByRole("button", { name: "Ponteiro de laser" }), risco = (p) => p.locator(".doc-laser path"), ligado = () => botao.getAttribute("aria-pressed"), texto = await blocos(ana);
    await ana.locator(".doc-scroll").evaluate((e) => e.scrollTo(0, 0)); await botao.click(); assert.equal(await ligado(), "true");
    assert.match(await ana.locator(".bn-inline-content").first().evaluate((e) => getComputedStyle(e).cursor), /data:image/, "o cursor é o do laser do quadro");
    const a = await ana.getByText("um link").boundingBox(), b = await bia.getByText("um link").boundingBox();
    const riscar = async (solta = true) => { await ana.mouse.move(a.x + 5, a.y + 10); await ana.mouse.down(); for (let i = 1; i <= 30; i++) { await ana.mouse.move(a.x + 5 + i * 6, a.y + 10 + Math.sin(i / 3) * 14); await ana.waitForTimeout(12); } if (solta) await ana.mouse.up(); };
    await riscar(false); assert.equal(await risco(ana).getAttribute("fill"), "red"); assert.ok((await risco(ana).getAttribute("d")).length > 100); await ana.screenshot({ path: "outputs/laser.png" });
    // Quem está junto vê, na cor da pessoa e no mesmo lugar do texto.
    await risco(bia).waitFor({ state: "attached" }); await bia.waitForFunction(() => (document.querySelector(".doc-laser path")?.getAttribute("d") ?? "").length > 60); assert.notEqual(await risco(bia).getAttribute("fill"), "red");
    const la = await risco(bia).evaluate((e) => e.getBoundingClientRect().toJSON()); assert.ok(la.left > b.x - 10 && la.right < b.x + 260 && la.top > b.y - 30 && la.bottom < b.y + 60, `no lugar certo ${JSON.stringify([la, b])}`); await bia.screenshot({ path: "outputs/laser-bia.png" });
    await ana.mouse.up(); await risco(ana).waitFor({ state: "detached", timeout: 2500 }); await risco(bia).waitFor({ state: "detached", timeout: 4000 });
    // Nada na página muda: nem seleção, nem link, nem texto. A roda continua rolando.
    assert.equal(await ana.evaluate(() => getSelection().toString()), ""); await ana.mouse.click(a.x + 10, a.y + 10); assert.equal(ana.context().pages().length, 1, "o link não abre"); assert.deepEqual(await blocos(ana), texto);
    await ana.mouse.wheel(0, 400); await ana.waitForFunction(() => document.querySelector(".doc-scroll").scrollTop > 200);
    // O índice continua à mão.
    const barras = await ana.locator(".doc-outline-bars").boundingBox(); await ana.mouse.move(barras.x + 20, barras.y + 10); await ana.locator(".doc-outline-list button").first().click(); await ana.waitForFunction(() => document.querySelector(".doc-scroll").scrollTop < 200);
    // Esc desliga; K liga quando ninguém escreve; escrevendo, K é letra.
    await k.press("Escape"); assert.equal(await ligado(), "false"); await k.press("k"); assert.equal(await ligado(), "true"); await k.press("k"); assert.equal(await ligado(), "false");
    await ana.locator(".bn-editor p").last().click(); await k.press("Control+End"); await k.type("k"); assert.equal(await ligado(), "false"); assert.match((await blocos(ana)).at(-1), /k$/);
    await botao.click(); await k.type("z"); assert.ok(!(await blocos(ana)).at(-1).endsWith("z"), "com o laser ligado o teclado não escreve"); await k.press("Escape"); await ana.locator(".bn-inline-content").first().dblclick(); assert.equal(await ana.evaluate(() => getSelection().toString().replaceAll("\u2060", "").trim()), "Título", "desligado, tudo volta");
  },
  async indice() {
    const p = await abrir("ana", await novo("Indice")); await pronto(p); const k = p.keyboard, papel = p.locator(".doc-scroll"), lista = p.locator(".doc-outline-list"), barras = p.locator(".doc-outline-bars"), riscos = barras.locator("i");
    const encher = "Um parágrafo comprido para a página ter o que rolar, com três linhas ou mais na largura da coluna do documento. ".repeat(3);
    const titulos = ["Primeiro assunto do documento", "Segundo assunto", "Terceiro assunto com um nome tão comprido que não cabe de jeito nenhum em uma linha só", "Quarto assunto", "Curto", "Fim"];
    await p.locator(".bn-editor").click();
    await colar(p, titulos.map((t, i) => `## ${i === 1 ? `[${t}](https://example.com)` : t}\n\n${(i > 3 ? "Pouco." : encher + "\n\n" + encher)}${i === 0 ? "\n\n### Detalhe\n\nPouco." : ""}`).join("\n\n"));
    const itens = lista.getByRole("button"); await riscos.nth(6).waitFor({ state: "attached" });
    const fechada = async (aviso) => { await p.waitForTimeout(350); assert.equal(await lista.count(), 0, `nenhum nome fica na página: ${aviso}`); };
    const passar = async () => { const b = await barras.boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await lista.waitFor(); await p.waitForTimeout(200); };
    const sair = async (aviso) => { await p.mouse.move(600, 500); await fechada(aviso); };
    await fechada("ao abrir"); await passar();
    assert.deepEqual(await itens.allTextContents(), [titulos[0], "Detalhe", ...titulos.slice(1)], "todo título entra, também o que é link");
    assert.deepEqual(await itens.evaluateAll((l) => l.map((b) => b.dataset.depth)), ["0", "1", "0", "0", "0", "0", "0"], "o recuo parte do primeiro nível usado");
    assert.ok((await itens.evaluateAll((l) => l.map((b) => b.offsetHeight))).every((a) => a === 28), "cada nome em uma linha só");
    await itens.nth(3).hover(); assert.equal(await itens.nth(3).getAttribute("title"), titulos[2], "o nome cortado aparece inteiro na dica");
    await sair("depois do mouse");
    const medir = () => p.evaluate(() => {
      const caixa = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return b.width ? b : null; };
      const linha = (n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); };
      const papel = caixa(".doc-scroll"), b = caixa(".doc-outline-bars");
      return { barras: b && { x: b.left, fim: b.right, meio: b.top + b.height / 2 }, papel: { fim: papel.left + document.querySelector(".doc-scroll").clientWidth, meio: papel.top + papel.height / 2 }, coluna: caixa(".doc-page").right, titulo: linha(document.querySelector(".doc-page > h1")).left, texto: linha(document.querySelector(".bn-editor .bn-inline-content")).left };
    });
    const confere = async (tem, aviso) => {
      await fechada(aviso); const m = await medir(), diz = `${aviso}: ${JSON.stringify(m)}`;
      assert.equal(!!m.barras, tem, diz);
      if (tem) {
        assert.ok(Math.abs(m.barras.fim - m.papel.fim) < 1, "na borda direita do documento; " + diz);
        assert.ok(Math.abs(m.barras.meio - m.papel.meio) < 3, "no meio da altura; " + diz);
        // 24px é quanto a foto de quem comentou sai da coluna.
        assert.ok(m.barras.x >= m.coluna + 24, "longe do texto e das conversas; " + diz);
      }
      assert.ok(Math.abs(m.titulo - m.texto) < 4, "o índice não empurra o título; " + diz);
    };
    const otto = p.locator(".ask-button"), largura = (width) => p.setViewportSize({ width, height: 800 });
    await largura(1440); await papel.evaluate((e) => e.scrollTo(0, 0));
    await confere(true, "1440"); await otto.click(); await confere(true, "1440 com o Otto"); await passar(); await sair("com o Otto"); await otto.click(); await confere(true, "1440 de novo");
    for (const [w, tem] of [[1920, true], [1240, true], [1000, true], [800, true], [770, false]]) { await largura(w); await confere(tem, String(w)); }
    // Onde se está lendo.
    await largura(1440); const atual = lista.locator("[aria-current]");
    const esta = (n) => p.waitForFunction((n) => { const l = [...document.querySelectorAll(".doc-outline-bars i")]; return l.filter((i) => i.dataset.on === "true").length === 1 && l.at(n).dataset.on === "true"; }, n);
    await esta(0); const alto = await papel.boundingBox();
    await passar(); await itens.nth(3).click(); await esta(3); await p.waitForTimeout(900);
    assert.equal(await atual.textContent(), titulos[2]);
    const topo = await p.locator(".bn-editor h2", { hasText: titulos[2] }).boundingBox().then((b) => b.y - alto.y);
    assert.ok(topo >= 0 && topo < 90, `o título escolhido para no alto: ${topo}`);
    await itens.nth(5).click(); await p.waitForTimeout(900); await esta(5); await sair("depois do clique"); await esta(5);
    await p.mouse.wheel(0, -20000); await esta(0); await p.mouse.wheel(0, 20000); await esta(6);
    // Ir a um título não tira o cursor de onde se escreve.
    await p.locator(".bn-editor h2", { hasText: "Fim" }).click(); await k.press("End"); await passar(); await itens.first().click(); await p.waitForTimeout(700); await k.type("!"); await p.waitForFunction(() => [...document.querySelectorAll(".doc-outline-list button")].at(-1).textContent === "Fim!");
    await sair("depois de escrever");
    // Teclado: as barras são um botão; a lista abre no título atual e Esc volta.
    await papel.evaluate((e) => e.scrollTo(0, 0)); await esta(0); await barras.focus(); await fechada("só com o foco");
    await k.press("Enter"); await lista.waitFor(); assert.ok(await atual.evaluate((e) => e === document.activeElement), "o foco entra no título atual");
    await k.press("Tab"); await k.press("Enter"); await esta(1); await k.press("Escape"); await fechada("Esc"); assert.ok(await barras.evaluate((e) => e === document.activeElement), "o foco volta às barras");
    await k.press("Enter"); await lista.waitFor(); await p.locator(".studio-bar button").first().focus(); await fechada("o foco saiu");
    // Dedo: um toque abre, outro escolhe e fecha; tocar fora também fecha.
    const t = await abrir("ana", new URL(p.url()).searchParams.get("quadro"), { viewport: { width: 1024, height: 768 }, hasTouch: true }); await pronto(t);
    const nomes = t.locator(".doc-outline-list"); await t.locator(".doc-outline-bars").tap(); await nomes.waitFor(); await nomes.getByRole("button").nth(3).tap(); await nomes.waitFor({ state: "detached" });
    await t.waitForFunction(() => document.querySelectorAll(".doc-outline-bars i")[3].dataset.on === "true"); await t.locator(".doc-outline-bars").tap(); await nomes.waitFor(); await t.touchscreen.tap(300, 500); await nomes.waitFor({ state: "detached" });
    await t.context().close();
    // Muitos títulos cabem na tela, fechado e aberto.
    await p.locator(".bn-editor p").last().click(); await k.press("Control+End"); await colar(p, "\n\n" + Array.from({ length: 80 }, (_, i) => `## Item ${i + 1}\n\nPouco.`).join("\n\n")); await riscos.nth(80).waitFor({ state: "attached" });
    const cabe = async (l) => { const b = await l.boundingBox(); assert.ok(b.y >= 60 && b.y + b.height <= 800, `cabe na altura ${JSON.stringify(b)}`); };
    await cabe(barras); await passar(); await cabe(lista); await itens.nth(40).click(); await p.waitForTimeout(900); await sair("lista comprida"); await passar();
    assert.ok(await atual.evaluate((e) => { const i = e.getBoundingClientRect(), l = e.parentElement.getBoundingClientRect(); return e.textContent && i.top >= l.top && i.bottom <= l.bottom; }), "abre com o título atual à vista");
  },
  /** Seleção pela margem: o Kanban sai junto com o texto, com Delete e com Backspace. */
  async apagar() {
    const p = await abrir("ana", await novo("Apagar")); await pronto(p); const k = p.keyboard;
    for (const tecla of ["Delete", "Backspace"]) {
      await p.locator(".bn-inline-content").last().click(); await k.type("antes"); await k.press("Enter"); await k.type("/kanban"); await menu(p).waitFor(); await k.press("Enter");
      await p.locator(".doc-kanban").waitFor(); await p.waitForTimeout(1200);
      const e = await p.locator(".bn-editor").boundingBox();
      await p.mouse.move(e.x - 60, e.y - 8); await p.mouse.down(); await p.mouse.move(e.x + 300, e.y + 100, { steps: 6 }); await p.mouse.move(e.x + 720, e.y + e.height + 20, { steps: 6 }); await p.mouse.up();
      await k.press(tecla); await igual(p, [], tecla);
    }
  },
  async blocos() {
    const p = await abrir("ana", await novo("Blocos")); await pronto(p); const k = p.keyboard; await p.locator(".bn-editor").click();
    for (const t of ["um", "dois", "três"]) { await k.type(t); await k.press("Enter"); }
    const bloco = (t) => p.locator(".bn-block-content", { hasText: t }).first(), alca = p.locator(".bn-side-menu button").last();
    const mostrar = async (t) => { await p.mouse.move(700, 700); await bloco(t).hover(); await p.waitForTimeout(150); };
    await mostrar("um"); const de = await alca.boundingBox(), ate = await bloco("três").boundingBox();
    await p.mouse.move(de.x + 8, de.y + 12); await p.mouse.down(); await p.mouse.move(de.x + 20, de.y + 30, { steps: 4 }); await p.mouse.move(ate.x + 60, ate.y + ate.height - 4, { steps: 10 }); await p.mouse.up();
    await igual(p, ["p:0:dois", "p:0:três", "p:0:um"], "arrastar");
    await mostrar("três"); await alca.click(); await p.getByRole("menuitem", { name: "Duplicar" }).click(); await igual(p, ["p:0:dois", "p:0:três", "p:0:três", "p:0:um"], "duplicar");
    await mostrar("dois"); await alca.click(); await p.getByRole("menuitem", { name: "Excluir" }).click(); await igual(p, ["p:0:três", "p:0:três", "p:0:um"], "excluir"); await p.waitForTimeout(250);
    await bloco("três").click(); await k.press("Home"); await k.press("Shift+ArrowDown"); await k.press("Shift+End"); await k.press("Backspace"); await k.type("junto"); await igual(p, ["p:0:junto", "p:0:um"], "apagar vários blocos");
    await bloco("junto").dblclick(); await p.getByRole("button", { name: "Criar link" }).click(); await p.getByPlaceholder("Cole o endereço").fill("https://example.com"); await k.press("Enter"); await p.locator('.bn-editor a[href="https://example.com"]').waitFor();
    await bloco("um").dblclick(); await p.locator(".bn-toolbar").getByRole("button", { name: "Comentar" }).click(); await p.locator(".doc-comment.open").waitFor();
  },
  async juntos() {
    const id = await novo("Juntos"), [ana, bia] = await Promise.all([abrir("ana", id), abrir("bia", id)]); await Promise.all([pronto(ana), pronto(bia)]); await ana.waitForTimeout(1500);
    await ana.locator(".bn-editor").click(); await ana.keyboard.type("Oi, pessoal", { delay: 40 }); await igual(bia, ["p:0:Oi, pessoal"], "o texto chega");
    const cursor = bia.locator(".doc-peer"); await cursor.waitFor({ state: "attached" }); assert.equal(await cursor.count(), 1, "um cursor só");
    assert.equal(await cursor.evaluate((e) => { const antes = document.createRange(); antes.setStart(e.closest(".bn-inline-content"), 0); antes.setEndBefore(e); return antes.toString().replaceAll("\u2060", ""); }), "Oi, pessoal", "o cursor fica depois da última letra");
    await bia.locator(".bn-editor").click(); await bia.keyboard.press("Control+End"); await bia.keyboard.press("Enter"); await Promise.all([ana.keyboard.type(" da loja", { delay: 30 }), bia.keyboard.type("Tudo certo", { delay: 30 })]);
    for (const p of [ana, bia]) await igual(p, ["p:0:Oi, pessoal da loja", "p:0:Tudo certo"], "as duas escrevem juntas");
    await ana.close(); await cursor.waitFor({ state: "detached", timeout: 15000 });
    const { cliente } = await conta(API, "bia"); let salvo;
    for (let i = 0; i < 40 && salvo !== "Oi, pessoal da loja\nTudo certo"; i++) { await bia.waitForTimeout(250); salvo = (await cliente.from("documentos").select("texto").eq("quadro_id", id).maybeSingle()).data?.texto; }
    assert.equal(salvo, "Oi, pessoal da loja\nTudo certo", "o texto das duas foi salvo"); await bia.reload(); await pronto(bia);
    await igual(bia, ["p:0:Oi, pessoal da loja", "p:0:Tudo certo"], "e volta ao abrir de novo");
  },
  async atalhos() {
    const p = await abrir("ana", await novo("Atalhos")); await pronto(p); const k = p.keyboard; await p.locator(".bn-editor").click();
    const html = () => p.locator(".bn-editor .bn-inline-content").first().evaluate((e) => e.innerHTML.replace(/<br[^>]*>|<img[^>]*>/g, "").replace(/ (?!href)[\w-]+="[^"]*"/g, ""));
    for (const [digita, esperado] of [["***x*** y", "<strong><em>x</em></strong> y"], ["~x~ y", "<s>x</s> y"], ["(**x**)", "(<strong>x</strong>)"], ["[x](https://e.com/a) y", '<a href="https://e.com/a">x</a> y'], ["[x](javascript:alert(1)) y", "[x](javascript:alert(1)) y"], ["a -> b", "a → b"], ["2*3*4 nome_de_x", "2*3*4 nome_de_x"]]) {
      await k.type(digita); await p.waitForTimeout(60); assert.equal(await html(), esperado, digita); await limpar(p);
    }
    for (const [tecla, tipo] of [["1", "h1"], ["2", "h2"], ["3", "h3"], ["4", "tarefa"], ["5", "li"], ["6", "ol"], ["8", "código"], ["0", "p"]]) { await k.press(`Control+Shift+${tecla}`); await k.type("x"); await igual(p, [`${tipo}:0:x`], `Ctrl+Shift+${tecla}`); await limpar(p); }
    await k.type("1) x"); await igual(p, ["ol:0:x"], "1)"); await limpar(p);
    await k.press("Control+Shift+S"); await k.type("x"); assert.equal(await html(), "<s>x</s>"); await limpar(p);
    await k.type("[] x"); await k.press("Control+Enter"); assert.equal(await p.locator(".bn-editor input[type=checkbox]").isChecked(), true, "Ctrl+Enter marca"); await k.press("Control+Enter"); assert.equal(await p.locator(".bn-editor input[type=checkbox]").isChecked(), false);
    await k.press("Control+d"); await k.type("2"); await igual(p, ["tarefa:0:x", "tarefa:0:x2"], "Ctrl+D duplica e segue na cópia"); await limpar(p);
    await colar(p, "linha um\nlinha dois"); await igual(p, ["p:0:linha um", "p:0:linha dois"], "cada linha colada é um parágrafo");
  },
  async notion() {
    const id = await novo("Notion"), p = await abrir("ana", id); await pronto(p); const k = p.keyboard; await p.locator(".bn-editor").click();
    await k.type("> abre"); await igual(p, ["dobrável:0:abre"], "> dobra"); await limpar(p);
    await k.type("> # t"); assert.equal(await p.locator(".bn-toggle-wrapper h1").count(), 1, "> # é título dobrável"); await limpar(p);
    await k.type("a@b"); assert.equal(await menu(p).count(), 0, "e-mail não abre o menu"); await k.type(" @bia"); await menu(p).getByRole("option", { name: /Bia/ }).waitFor(); await k.press("Enter"); await k.type("vai");
    const pessoa = p.locator('.bn-editor a[href*="&pessoa="]'); assert.match(await pessoa.innerText(), /^@Bia/); assert.match(await p.locator(".bn-editor").innerText(), /@Bia.* vai/);
    await k.press("Enter"); await k.type("@hoje"); await menu(p).getByRole("option", { name: /Hoje/ }).waitFor(); await k.press("Enter"); await p.waitForTimeout(150); assert.match(await p.locator(".bn-editor").innerText(), /\d+ de [a-zç]+/);
    await k.press("Enter"); await k.type("1. um"); await k.press("Enter"); await k.press("Tab"); await k.type("dentro"); await p.waitForTimeout(200);
    if (process.env.FOTO) { await p.screenshot({ path: `${process.env.FOTO}/n1.png` }); await k.press("Enter"); await k.press("Shift+Tab"); await k.press("Enter"); await k.type("@"); await menu(p).waitFor(); await p.waitForTimeout(300); await p.screenshot({ path: `${process.env.FOTO}/n2.png` }); await k.press("Escape"); await p.pdf({ path: `${process.env.FOTO}/n.pdf`, preferCSSPageSize: true }); }
  },
  async pessoas() {
    const id = await novo("Pessoas"), [ana, bia] = await Promise.all([abrir("ana", id, { modo: "dividido" }), abrir("bia", id, { modo: "dividido" })]); await Promise.all([pronto(ana), pronto(bia)]); await ana.waitForTimeout(1500);
    const cor = "rgb(179, 55, 47)", k = ana.keyboard;
    await ana.locator(".bn-editor").click(); await k.type("Primeira frase"); await k.press("Enter"); await k.press("Enter"); await k.type("Terceira"); await igual(bia, ["p:0:Primeira frase", "p:0:", "p:0:Terceira"], "chega");
    for (let i = 0; i < 2; i++) await k.press("Shift+ArrowUp"); await k.press("Shift+Home");
    await bia.waitForFunction(() => document.querySelector(".doc-peer-text")?.textContent === "Primeira frase"); const marca = await bia.locator(".doc-peer-text").evaluateAll((l) => l.map((e) => [e.textContent, e.style.getPropertyValue("--peer"), getComputedStyle(e).backgroundColor]));
    assert.deepEqual(marca.map(([t]) => t), ["Primeira frase", "Terceira"]); assert.ok(marca.every(([, c, f]) => c === "#b3372f" && !/, 0\)$|transparent/.test(f)), "seleção na cor dela");
    assert.ok((await bia.locator(".doc-peer-line .bn-inline-content").boundingBox()).width >= 8, "a linha vazia também aparece");
    assert.equal(await bia.locator(".doc-people .avatar").first().evaluate((e) => getComputedStyle(e).outlineColor), cor, "mesma cor no contorno do rosto");
    // O mesmo no quadro: o cursor desenhado tem a cor da pessoa.
    const quadro = await ana.locator(".excalidraw canvas.interactive").boundingBox(); await ana.mouse.move(quadro.x + 300, quadro.y + 500); await ana.mouse.move(quadro.x + 310, quadro.y + 510);
    await bia.waitForFunction(() => { const c = document.querySelector(".excalidraw canvas.interactive"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 179 && d[i + 1] === 55 && d[i + 2] === 47 && d[i + 3] === 255) n++; return n > 60; }, null, { timeout: 9000 });
    // Selecionar uma forma faz o contorno dela aparecer na cor da pessoa, com o cursor parado.
    const tinta = () => bia.evaluate(() => { const c = document.querySelector(".excalidraw canvas.interactive"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 140 && d[i + 1] < 110 && d[i + 2] < 110 && d[i + 3] > 60) n++; return n; });
    const antes = await tinta(); await ana.locator(".excalidraw [data-testid=toolbar-rectangle]").first().dispatchEvent("click"); await ana.mouse.move(quadro.x + 200, quadro.y + 200); await ana.mouse.down(); await ana.mouse.move(quadro.x + 420, quadro.y + 380, { steps: 4 }); await ana.mouse.up(); await ana.waitForTimeout(1500); assert.ok((await tinta()) > antes + 100, `contorno na cor dela: ${antes} → ${await tinta()}`);
    // Autoria: escrever no meio, dividir o texto do outro e desfazer.
    await bia.getByText("Primeira frase").click(); const b = bia.keyboard; await bia.waitForTimeout(200); await b.press("Home"); for (let i = 0; i < 8; i++) await b.press("ArrowRight"); await b.type(" boa"); await b.press("Enter"); await igual(bia, ["p:0:Primeira boa", "p:0: frase", "p:0:", "p:0:Terceira"], "dividiu");
    await bia.locator(".doc-people").click(); await bia.getByRole("menuitemradio", { name: "Mostrar quem escreveu" }).click(); await bia.locator(".doc-author").first().waitFor();
    const autores = () => bia.locator(".doc-author span").allTextContents(), sublinhado = () => bia.evaluate(() => [...CSS.highlights].filter(([n]) => n.startsWith("doc-autor")).map(([n, r]) => `${n}:${[...r].join("|")}`));
    assert.deepEqual(await autores(), ["Ana"], "dividir não muda o autor"); assert.deepEqual(await sublinhado(), ["doc-autor-eu:boa"], "só o que é de outra pessoa ganha sublinhado");
    await bia.locator(".doc-people").click(); await bia.getByRole("menuitem", { name: "Você" }).hover(); await bia.waitForFunction(() => CSS.highlights.get("doc-outros")?.size > 1); await b.press("Escape");
    await bia.waitForTimeout(2500); await bia.reload(); await pronto(bia); await bia.locator(".doc-people").click(); await bia.getByRole("menuitemradio", { name: "Mostrar quem escreveu" }).click(); await bia.locator(".doc-author").first().waitFor(); assert.deepEqual(await autores(), ["Ana"], "a autoria foi salva"); assert.deepEqual(await sublinhado(), ["doc-autor-eu:boa"]);
  },
  async estados() {
    const id = await novo("Estados"), p = await abrir("ana", id); await pronto(p); await p.locator(".bn-editor").click(); await p.keyboard.type("Antes"); await p.waitForTimeout(2500);
    const situacao = p.locator(".doc-by [role=status]"); await p.context().setOffline(true); await p.keyboard.type(" sem rede"); await situacao.filter({ hasText: "Sem internet" }).waitFor({ timeout: 15000 });
    await p.context().setOffline(false); await situacao.filter({ hasText: "Editado" }).waitFor({ timeout: 20000 });
    const ana = await conta(API, "ana"), caio = await conta(API, "caio"), token = (crypto.randomUUID() + crypto.randomUUID()).replaceAll("-", "");
    await ana.rpc("drawly_criar_convite", { p_id: id, p_token: token, p_permissao: "visualizador" }); await caio.rpc("drawly_aceitar_convite", { p_token: token });
    const q = await abrir("caio", id); await pronto(q); await igual(q, ["p:0:Antes sem rede"], "o que foi escrito sem rede chegou ao servidor"); assert.equal(await q.locator(".bn-editor").getAttribute("contenteditable"), "false", "só leitura");
    const r = await abrir("ana", await novo("Falha")); await pronto(r); await r.route(/rest\/v1\/documentos/, (rota) => rota.abort()); await r.evaluate(() => indexedDB.databases().then((l) => l.forEach((d) => indexedDB.deleteDatabase(d.name)))); await r.reload();
    const denovo = r.getByRole("button", { name: "Tentar de novo" }); await denovo.waitFor({ timeout: 30000 }); await r.unroute(/rest\/v1\/documentos/); await denovo.click(); await pronto(r);
  },
  async celular() {
    const p = await abrir("ana", await novo("Celular"), { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await pronto(p); const k = p.keyboard; await p.locator(".bn-editor").tap();
    const cabe = async (l) => { const b = await l.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= 390, `cabe na tela: ${JSON.stringify(b)}`); };
    await k.type("Estampas novas /"); await menu(p).waitFor(); await p.waitForTimeout(250); await cabe(menu(p)); await k.press("Escape"); await k.press("Backspace");
    await p.getByText("Estampas novas").dblclick({ position: { x: 30, y: 12 } }); const barra = p.locator(".bn-formatting-toolbar"); await barra.waitFor(); await p.waitForTimeout(250); await cabe(barra);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390, "nada sai pelo lado");
  },
};
const nomes = Object.keys(partes).filter((n) => !so || n === so);
let falhou = false;
// De três em três: com tudo ao mesmo tempo, a lentidão da máquina vira falha.
await Promise.all([0, 1, 2].map(async () => {
  for (let n = nomes.shift(); n; n = nomes.shift())
    await partes[n]().then(() => console.log("ok   ", n), async (e) => { falhou = true; console.log("FALHA", n, e.stack); for (const [i, c] of nav.contexts().entries()) if (so) await c.pages()[0]?.screenshot({ path: `outputs/falha-${n}-${i}.png` }); });
}));
if (erros.length) console.log("Erros na página:", erros);
process.exit(erros.length || falhou ? 1 : 0);
