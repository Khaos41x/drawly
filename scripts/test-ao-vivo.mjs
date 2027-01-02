// O Otto trabalhando ao vivo, com o conector de verdade.
// Antes: node scripts/servidor-local.mjs 54331, e o Vite com --mode teste-local --port 5209 e VITE_SUPABASE_URL=http://127.0.0.1:54331 VITE_SUPABASE_PUBLISHABLE_KEY=local VITE_COLLABORATION_ENABLED=true
//   node scripts/test-ao-vivo.mjs [parte...]
import assert from "node:assert/strict";
import { abrir, acompanhar, erros, espera, ler, ligarComputador, nav, novo, pedir } from "./ao-vivo-base.mjs";

const so = process.argv.slice(2);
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
    assert.equal(d.maos, fast ? 6 : 1); assert.ok(fast ? d.tintas > 3 : d.tintas <= 6, "peças ao mesmo tempo");
    assert.ok(d.tempo < (fast ? 9000 : 18000), "não faz ninguém esperar");
    assert.ok(d.letras.includes("Not") || d.letras.some((l) => "Notificações".startsWith(l) && l.length < 12), "as letras entram uma a uma");
    assert.equal(await p.locator(".live-scene .live-cursor, .live-ink").count(), 0, "nada sobra na tela");
    await espera(async () => (await vivos()).some((e) => e.text === "Notificações"), "gravou o desenho");
    const setas = (await vivos()).filter((e) => e.type === "arrow" && e.customData?.drawly?.diagrama === "x");
    assert.equal(setas.length, 12); assert.ok(setas.every((s) => s.startBinding && s.endBinding), "as setas continuam presas");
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
  // Uma foto vira perto de duas mil peças: entra em segundos, sem engasgar, e com as mesmas cores no escuro.
  async copia(nome) {
    const quadro = await novo(), p = await abrir(nome, quadro, "quadro", { "cloud-theme": "dark" });
    const foto = process.env.FOTO ?? "outputs/ao-vivo-foto.png";
    if (!process.env.FOTO) {
      const c = await p.context().newPage();
      await c.setContent(`<body style="margin:0;background:linear-gradient(#1b2a49,#e07a3f)">${Array.from({ length: 900 }, (_, i) => `<i style="position:absolute;left:${(i * 137) % 1200}px;top:${(i * 89) % 800}px;width:${14 + (i % 30)}px;height:${10 + (i % 22)}px;background:hsl(${(i * 47) % 360} 60% ${25 + (i % 50)}%)"></i>`).join("")}`);
      await c.setViewportSize({ width: 1200, height: 800 }); await c.screenshot({ path: foto }); await c.close();
    }
    await p.locator(".ai-panel input[type=file]").first().setInputFiles(foto);
    await p.locator(".ai-field img, .ai-shot img").first().waitFor().catch(() => undefined);
    await p.getByRole("textbox", { name: "Mensagem para o Otto" }).press("Enter");
    await p.locator(".live-ink").first().waitFor({ state: "attached", timeout: 50000 });
    const inicio = Date.now();
    const quadros = p.evaluate(async () => { const t = []; let a = performance.now(); while (document.querySelector(".live-ink")) { await new Promise(requestAnimationFrame); const b = performance.now(); t.push(b - a); a = b; } return t; });
    await p.waitForTimeout(3000); await p.screenshot({ path: "outputs/ao-vivo-copia-meio.png" });
    const t = (await quadros).toSorted((a, b) => a - b), entrou = Date.now() - inicio;
    console.log(`  cópia entrou em ${(entrou / 1000).toFixed(1)} s; quadro típico ${t[t.length >> 1].toFixed(0)} ms, pior ${t.at(-1).toFixed(0)} ms`);
    assert.ok(entrou < 20000, `demorou ${entrou}`);
    await p.locator(".ai-change").waitFor({ timeout: 20000 });
    await p.waitForTimeout(800); await p.screenshot({ path: "outputs/ao-vivo-copia.png" });
    await espera(async () => (await ler(p, `quadros?id=eq.${quadro}&select=conteudo`))[0].conteudo.elements.filter((e) => e.strokeColor?.endsWith("fe")).length > 300, "a cópia ficou salva com as cores fiéis");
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
