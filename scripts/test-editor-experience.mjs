import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const e = process.env,
  url = e.CLOUD_TEST_APP_URL || "https://drawly-agu.pages.dev";
assert.equal(e.CLOUD_TEST_ALLOW_REMOTE, "dedicated-test-project");
assert.equal(e.CLOUD_TEST_PROJECT_REF, "mbhgkjekulzhdyvpgqge");
assert(
  ["https://drawly-agu.pages.dev", "https://excalidraw-cloud-7ya.pages.dev", "http://127.0.0.1:5182"].includes(
    url,
  ),
);
const sb = createClient(e.VITE_SUPABASE_URL, e.VITE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { headers: { Authorization: `Bearer ${e.CLOUD_TEST_JWT_A}` } },
});
const auth = await sb.auth.getUser(e.CLOUD_TEST_JWT_A);
if (auth.error) throw new Error("Sessão fictícia inválida ou expirada");
const id = randomUUID(),
  title = `Estabilidade fictícia ${Date.now()}`;
const made = await sb.rpc("criar_quadro", {
  p_id: id,
  p_titulo: title,
  p_operacao_id: randomUUID(),
  p_pasta_id: null,
});
assert(!made.error);
const session = {
  access_token: e.CLOUD_TEST_JWT_A,
  refresh_token: "",
  token_type: "bearer",
  expires_at: JSON.parse(
    Buffer.from(e.CLOUD_TEST_JWT_A.split(".")[1], "base64url"),
  ).exp,
  user: auth.data.user,
};
const storageState = {
  cookies: [],
  origins: [
    {
      origin: url,
      localStorage: [
        {
          name: "sb-mbhgkjekulzhdyvpgqge-auth-token",
          value: JSON.stringify(session),
        },
      ],
    },
  ],
};
const suffix = url.startsWith("http:") ? "local" : "production",
  dir = `outputs/editor-stability-${suffix}`;
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  channel: e.CLOUD_TEST_BROWSER_CHANNEL || undefined,
});
const context = await browser.newContext({
  storageState,
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: Number(e.CLOUD_TEST_DEVICE_SCALE || 1),
  reducedMotion: e.CLOUD_TEST_REDUCED_MOTION || "reduce",
  recordVideo: { dir },
  acceptDownloads: true,
});
await context.addInitScript(() => {
  delete window.showOpenFilePicker;
  delete window.showSaveFilePicker;
  window.editorProbe = { frames: [], removedTextareas: 0, removedCanvases: 0 };
  const probe = window.editorProbe;
  new MutationObserver((records) => {
    for (const r of records)
      for (const node of r.removedNodes)
        if (node.nodeType === 1) {
          if (node.matches("textarea.excalidraw-wysiwyg"))
            probe.removedTextareas++;
          if (node.matches("canvas")) probe.removedCanvases++;
          probe.removedCanvases += node.querySelectorAll("canvas").length;
          probe.removedTextareas += node.querySelectorAll(
            "textarea.excalidraw-wysiwyg",
          ).length;
        }
  }).observe(document, { childList: true, subtree: true });
  document.addEventListener(
    "input",
    (event) => {
      if (!event.target.matches("textarea.excalidraw-wysiwyg")) return;
      const area = event.target;
      let f = 0;
      function sample(phase = "paint") {
        const rect = area.getBoundingClientRect();
        probe.frames.push({
          scrollLeft: area.scrollLeft,
          x: rect.x,
          origin: getComputedStyle(area).transformOrigin,
          focused: document.activeElement === area,
          connected: area.isConnected,
          phase,
          scrollTop: area.scrollTop,
          transitionDuration: getComputedStyle(area).transitionDuration,
          widthDifference: Math.abs(
            area.clientWidth - parseFloat(area.style.width),
          ),
        });
        if (phase === "paint" && ++f < 4) requestAnimationFrame(() => sample());
      }
      sample("input");
      requestAnimationFrame(() => sample());
    },
    true,
  );
});
const page = await context.newPage(),
  errors = [],
  network = { saves: 0, uploads: 0 };
if (e.CLOUD_TEST_CPU_RATE) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", {
    rate: Number(e.CLOUD_TEST_CPU_RATE),
  });
}
page.on("pageerror", (x) => errors.push(x.message));
page.on("request", (r) => {
  if (r.url().endsWith("/rpc/salvar_quadro")) network.saves++;
  if (
    r.method() === "POST" &&
    r.url().includes("/storage/v1/object/quadros-imagens/")
  )
    network.uploads++;
});
let delay = false,
  failOnce = false;
await page.route("**/rest/v1/rpc/salvar_quadro", async (route) => {
  if (failOnce) {
    failOnce = false;
    return route.abort("failed");
  }
  if (delay) await new Promise((r) => setTimeout(r, 3000));
  await route.continue();
});
const row = async () => {
  const r = await sb.from("quadros").select("*").eq("id", id).single();
  if (r.error) throw new Error("Não foi possível ler quadro fictício");
  return r.data;
};
const textRemote = async () =>
  (await row()).conteudo.elements
    .filter((x) => x.type === "text" && !x.isDeleted)
    .map((x) => x.originalText)
    .join("\n");
const saved = async () =>
  expect(page.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    { timeout: 40000 },
  );
const nextSave = () =>
  page.waitForResponse(
    (r) => r.url().endsWith("/rpc/salvar_quadro") && r.status() === 200,
    { timeout: 40000 },
  );
const tool = async (name) => {
  if (name === "Inserir imagem") {
    await page
      .getByRole("button", { name: "Mais ferramentas", exact: true })
      .click();
    await page.getByRole("menuitem", { name: /Inserir imagem/ }).click();
  } else await page.getByRole("button", { name, exact: true }).click();
};
const text = () => page.locator("textarea.excalidraw-wysiwyg");
async function exportFile(p) {
  const d = p.waitForEvent("download");
  await p.locator(".main-menu-trigger").click();
  await p.getByText("Exportar quadro completo", { exact: true }).click();
  return JSON.parse(readFileSync(await (await d).path(), "utf8"));
}
const normalizeNative = (elements) =>
  elements.map((e) => ({
    ...e,
    boundElements: e.boundElements ?? [],
    ...(e.type === "freedraw" ? { lastCommittedPoint: null } : {}),
  }));
const report = { date: new Date().toISOString(), url, checks: [], network };
const pass = (name) => {
  console.log("PASS", name);
  report.checks.push(name);
};
try {
  await page.goto(url);
  await page.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await page.getByRole("button", { name: "Texto", exact: true }).waitFor();
  await expect(
    page.getByRole("button", { name: "Salvar agora", exact: true }),
  ).toHaveCount(0);
  await page.mouse.dblclick(400, 350);
  await text().waitFor();
  await expect(text()).toHaveCSS("transition-duration", "0s");
  pass(
    "Preferência de movimento respeitada sem criar transições de largura no editor nativo",
  );
  // Wait for the initial empty scene, then keep the same live text DOM node throughout.
  await text().pressSequentially("Ação", { delay: 90 });
  await expect.poll(textRemote, { timeout: 40000 }).toBe("Ação");
  await saved();
  // Replay the beginning shown in the user's 50 fps recording. The first
  // glyph must never be clipped when the next character reveals the caret.
  await text().press("Control+a");
  await text().pressSequentially("O", { delay: 150 });
  const firstGlyphRect = await text().boundingBox();
  const glyphClip = {
    x: Math.floor(firstGlyphRect.x),
    y: Math.floor(firstGlyphRect.y),
    width: 10,
    height: 24,
  };
  const firstGlyph = await page.screenshot({ clip: glyphClip });
  for (const character of "pa codex, teste") {
    await text().pressSequentially(character, { delay: 100 });
    assert.deepEqual(
      await page.screenshot({ clip: glyphClip }),
      firstGlyph,
      "Initial O moved or was clipped on the next key",
    );
  }
  pass(
    "Reprodução do vídeo: primeiro glifo permanece idêntico a cada tecla de Opa codex, teste",
  );
  const bounds = await page.locator(".editor-canvas").boundingBox();
  const counts = await page.evaluate(() => ({
    t: window.editorProbe.removedTextareas,
    c: window.editorProbe.removedCanvases,
  }));
  for (const [label, steps] of [
    ["100%", 0],
    ["80%", -2],
    ["50%", -5],
    ["130%", 3],
    ["200%", 10],
  ]) {
    await text().press("Control+0");
    for (let n = 0; n < Math.abs(steps); n++)
      await text().press(steps < 0 ? "Control+-" : "Control+=");
    await text().press("Control+a");
    await text().pressSequentially("Olá, ação!", { delay: 70 });
    await text().press("Backspace");
    await text().press("Enter");
    await text().pressSequentially("á ê ç", { delay: 35 });
    await expect(text()).toHaveValue("Olá, ação\ná ê ç");
  }
  const probe = await page.evaluate(() => window.editorProbe);
  assert.equal(probe.removedTextareas, counts.t);
  assert.equal(probe.removedCanvases, counts.c);
  assert.equal(Math.max(...probe.frames.map((f) => f.scrollLeft)), 0);
  assert(
    probe.frames.every(
      (f) => f.focused && f.connected && f.origin === "0px 0px",
    ),
  );
  pass(
    "Digitação real: acentos, espaços, exclusão e linhas em zoom 50/80/100/130/200%; zero deslocamento interno nos frames",
  );
  // Exercise the instant of insertion, not just frames after native autosizing.
  for (const font of ["Hand-drawn", "Normal", "Code"])
    for (const align of ["Esquerda", "Centralizar", "Direita"]) {
      await page.getByRole("button", { name: font, exact: true }).click();
      await page
        .locator("label")
        .filter({
          has: page.getByTestId(
            {
              Esquerda: "align-left",
              Centralizar: "align-horizontal-center",
              Direita: "align-right",
            }[align],
          ),
        })
        .click();
      await text().press("Control+0");
      await text().press("Control+-");
      await text().press("Control+-");
      await text().press("Control+a");
      await text().pressSequentially("Referência estável\nx", { delay: 35 });
      const rect = await text().boundingBox();
      const line = await text().evaluate((el) =>
        parseFloat(getComputedStyle(el).lineHeight),
      );
      const clip = {
        x: 250,
        y: Math.ceil(rect.y),
        width: 1100,
        height: Math.floor(line * 0.8 * 0.85),
      };
      const firstLine = await page.screenshot({ clip });
      const start = await page.evaluate(() => window.editorProbe.frames.length);
      await text().pressSequentially(" digitando mais letras e palavras", {
        delay: 45,
      });
      const lastLine = await page.screenshot({ clip });
      // Chrome may change a handful of edge pixels by <=8/255 when the
      // textarea width changes. Real glyph movement affects many pixels;
      // reject it while keeping scroll/focus/DOM continuity checks exact.
      const delta = await page.evaluate(
        async ([a, b]) => {
          async function decode(base64) {
            const image = await createImageBitmap(
              await (await fetch("data:image/png;base64," + base64)).blob(),
            );
            const c = document.createElement("canvas");
            c.width = image.width;
            c.height = image.height;
            const x = c.getContext("2d");
            x.drawImage(image, 0, 0);
            image.close();
            return x.getImageData(0, 0, c.width, c.height).data;
          }
          const x = await decode(a),
            y = await decode(b);
          let max = 0,
            changed = 0;
          for (let i = 0; i < x.length; i += 4) {
            let d = 0;
            for (let j = 0; j < 3; j++)
              d = Math.max(d, Math.abs(x[i + j] - y[i + j]));
            if (d) changed++;
            max = Math.max(max, d);
          }
          return { max, changed };
        },
        [firstLine.toString("base64"), lastLine.toString("base64")],
      );
      assert(
        delta.max <= 8 && delta.changed <= 8,
        `First line moved: ${font}/${align} ${JSON.stringify(delta)}`,
      );
      const frames = await page.evaluate(
        (start) => window.editorProbe.frames.slice(start),
        start,
      );
      assert(
        frames.every((f) => f.scrollLeft === 0 && f.scrollTop === 0),
        `Caret scrolled on input: ${font}/${align}`,
      );
    }
  pass(
    "Três fontes e três alinhamentos: pixels da primeira linha estáveis e zero rolagem no próprio evento input",
  );
  await page.getByRole("button", { name: "Hand-drawn", exact: true }).click();
  await page
    .locator("label")
    .filter({ has: page.getByTestId("align-left") })
    .click();
  await text().press("Control+0");
  await text().press("Control+a");
  const longLine = "Linha sem quebras com acentuação e espaços. ".repeat(6);
  const startLong = await page.evaluate(() => window.editorProbe.frames.length);
  await text().pressSequentially(longLine, { delay: 15 });
  await expect(text()).toHaveValue(longLine);
  const longFrames = await page.evaluate(
    (start) => window.editorProbe.frames.slice(start),
    startLong,
  );
  assert(
    longFrames.every((f) => f.scrollLeft === 0),
    "Long line scrolled inside textarea",
  );
  await expect.poll(textRemote, { timeout: 40000 }).toBe(longLine);
  pass(
    "Linha sem quebras ultrapassa a tela: canvas acompanha cursor sem deslocar texto dentro da caixa; conteúdo remoto exato",
  );
  await text().press("Home");
  await expect
    .poll(async () => (await text().boundingBox()).x)
    .toBeGreaterThan(220);
  await text().press("End");
  await expect
    .poll(async () => {
      const r = await text().boundingBox();
      return r.x + r.width;
    })
    .toBeLessThan(1440);
  await text().press("Control+0");
  await text().press("Control+a");
  await text().pressSequentially("Começo", { delay: 50 });
  await expect
    .poll(async () => (await text().boundingBox()).x)
    .toBeGreaterThan(220);
  await expect.poll(textRemote, { timeout: 40000 }).toBe("Começo");
  await saved();
  delay = true;
  const slow = page.waitForRequest((r) =>
    r.url().endsWith("/rpc/salvar_quadro"),
  );
  await text().pressSequentially(" salvo", { delay: 35 });
  await slow;
  await expect(page.getByRole("status")).toContainText("Salvando");
  const additions = " e continuando a digitar com a requisição em andamento";
  await text().pressSequentially(additions, { delay: 25 });
  const expected = await text().inputValue();
  await expect.poll(textRemote, { timeout: 50000 }).toBe(expected);
  await saved();
  delay = false;
  assert.equal(
    await text().evaluate((el) => document.activeElement === el),
    true,
  );
  assert.deepEqual(await page.locator(".editor-canvas").boundingBox(), bounds);
  pass(
    "Edição continua durante RPC lenta; última digitação confirmada sem troca de textarea/canvas, perda de foco ou deslocamento do layout",
  );
  // Long text has intentional line breaks, so every line fits the visible viewport.
  await text().press("Control+a");
  const paragraph = Array.from(
    { length: 7 },
    (_, i) => `Linha ${i + 1}: acentuação, espaço e texto rápido para testar.`,
  ).join("\n");
  await text().pressSequentially(paragraph, { delay: 3, timeout: 120000 });
  await expect.poll(textRemote, { timeout: 40000 }).toBe(paragraph);
  await saved();
  pass("Texto longo e digitação rápida preservados na nuvem");
  await text().press("Control+a");
  const continuous = Array.from(
    { length: 4 },
    () => "Texto contínuo com acentos, sem pausa para salvar.",
  ).join("\n");
  const writesBeforeContinuous = network.saves;
  const duringContinuous = nextSave();
  await text().pressSequentially(continuous, { delay: 90 });
  assert(network.saves > writesBeforeContinuous);
  await duringContinuous;
  await expect.poll(textRemote, { timeout: 40000 }).toBe(continuous);
  await saved();
  pass(
    "Edição contínua por mais de 15 segundos salva durante a digitação e confirma o conteúdo final",
  );

  const requestsBefore = network.saves;
  await page.mouse.move(1000, 800);
  await page.mouse.move(1100, 850);
  await text().press("ArrowLeft");
  await page.waitForTimeout(2500);
  assert.equal(network.saves, requestsBefore);
  pass("Mover ponteiro e cursor não grava o banco");
  await context.setOffline(true);
  await text().press("End");
  await text().pressSequentially(" offline", { delay: 30 });
  await expect(page.getByRole("status")).toContainText("Sem conexão");
  const offlineText = await text().inputValue();
  await page.waitForTimeout(650);
  await context.setOffline(false);
  await expect.poll(textRemote, { timeout: 40000 }).toBe(offlineText);
  await saved();
  pass("Rascunho durante offline sincroniza automaticamente ao reconectar");
  failOnce = true;
  await text().pressSequentially(" retry", { delay: 40 });
  await expect(page.getByRole("status")).toContainText("Falha ao salvar", {
    timeout: 10000,
  });
  await page.locator(".cloud-sync-toggle:visible").click();
  await page
    .getByRole("button", { name: "Tentar novamente", exact: true })
    .click();
  await expect.poll(textRemote, { timeout: 40000 }).toContain("retry");
  await saved();
  await page.locator(".cloud-sync-toggle:visible").click();
  assert.deepEqual(await page.locator(".editor-canvas").boundingBox(), bounds);
  pass(
    "Falha de rede não desloca canvas; tentativa manual só aparece no erro e confirma gravação",
  );
  await page.keyboard.press("Escape");
  const chooserP = page.waitForEvent("filechooser");
  await tool("Inserir imagem");
  await (await chooserP).setFiles("scripts/fixtures/test-image.png");
  await page.mouse.click(1050, 600);
  await expect
    .poll(
      async () =>
        (await row()).conteudo.elements.some(
          (x) => x.type === "image" && !x.isDeleted,
        ),
      { timeout: 40000 },
    )
    .toBe(true);
  await saved();
  const uploads = network.uploads;
  assert.equal(uploads, 1);
  let saveP = nextSave();
  await tool("Retângulo");
  await page.mouse.move(650, 650);
  await page.mouse.down();
  await page.mouse.move(790, 760, { steps: 8 });
  await page.mouse.up();
  await saveP;
  await saved();
  assert.equal(network.uploads, uploads);
  pass("Imagem privada salva uma vez; continuar desenhando não reenvia bytes");
  const rectangle = (await row()).conteudo.elements.find(
    (x) => x.type === "rectangle" && !x.isDeleted,
  );
  saveP = nextSave();
  await page.keyboard.press("v");
  await page.mouse.move(710, 700);
  await page.mouse.down();
  await page.mouse.move(770, 700, { steps: 10 });
  await page.mouse.up();
  await saveP;
  await saved();
  const moved = (await row()).conteudo.elements.find(
    (x) => x.id === rectangle.id,
  );
  assert(moved.x > rectangle.x);
  saveP = nextSave();
  await page.keyboard.press("Control+z");
  await saveP;
  await saved();
  assert.equal(
    (await row()).conteudo.elements.find((x) => x.id === rectangle.id).x,
    rectangle.x,
  );
  saveP = nextSave();
  await page.keyboard.press("Control+Shift+z");
  await saveP;
  await saved();
  assert.equal(
    (await row()).conteudo.elements.find((x) => x.id === rectangle.id).x,
    moved.x,
  );
  pass("Seleção, movimentação, desfazer e refazer nativos persistidos");

  saveP = nextSave();
  await page.mouse.move(850, 760);
  await page.mouse.down();
  await page.mouse.move(900, 810, { steps: 10 });
  await page.mouse.up();
  await saveP;
  await saved();
  assert(
    (await row()).conteudo.elements.find((x) => x.id === rectangle.id).width >
      moved.width,
  );
  pass("Redimensionamento nativo salvo sem reconstruir elementos");
  saveP = nextSave();
  await tool("Desenhar");
  await page.mouse.move(650, 580);
  await page.mouse.down();
  for (let i = 0; i < 12; i++)
    await page.mouse.move(650 + i * 12, 580 + (i % 2) * 30);
  await page.mouse.up();
  await saveP;
  await saved();
  assert(
    (await row()).conteudo.elements.some(
      (x) => x.type === "freedraw" && !x.isDeleted,
    ),
  );
  pass("Desenho livre nativo preservado");
  const panBefore = network.saves;
  const viewportBefore = await page.locator(".editor-canvas").screenshot();
  await page.keyboard.press("v");
  await page.keyboard.down("Space");
  await page.mouse.move(1000, 850);
  await page.mouse.down();
  await page.mouse.move(1080, 880, { steps: 10 });
  await page.mouse.up();
  await page.keyboard.up("Space");
  const viewportAfter = await page.locator(".editor-canvas").screenshot();
  assert(!viewportBefore.equals(viewportAfter));
  await page.waitForTimeout(2300);
  assert.equal(network.saves, panBefore);
  pass("Movimentação do canvas por espaço/arraste sem gravação desnecessária");
  const snapshot = await exportFile(page);
  const typingFrames = await page.evaluate(() => window.editorProbe.frames);
  assert(
    typingFrames.length > 100,
    "Typing measurements must exist before navigation",
  );
  await page.reload();
  await page.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await page.getByRole("button", { name: "Texto", exact: true }).waitFor();
  const reloaded = await exportFile(page);
  assert.deepEqual(
    normalizeNative(reloaded.elements),
    normalizeNative(snapshot.elements),
  );
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(reloaded.files).map(([k, v]) => [k, v.dataURL]),
    ),
    Object.fromEntries(
      Object.entries(snapshot.files).map(([k, v]) => [k, v.dataURL]),
    ),
  );
  pass("Recarregar após confirmação recupera elementos e imagem");
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Biblioteca", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("tabpanel")).toBeVisible();
  await page.getByTestId("sidebar-close").click();
  await expect(
    page.getByRole("button", { name: "Biblioteca", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await page.getByTestId("main-menu-trigger").click();
  await page.getByTestId("toggle-dark-mode").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect
    .poll(async () =>
      page
        .getByTestId("toggle-dark-mode")
        .evaluate((el) => getComputedStyle(el).color),
    )
    .toBe("rgb(227, 227, 232)");
  await page.screenshot({ path: `${dir}/dark.png` });
  if (!(await page.getByTestId("toggle-dark-mode").isVisible()))
    await page.getByTestId("main-menu-trigger").click();
  await page.getByTestId("toggle-dark-mode").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.keyboard.press("Escape");
  pass("Menu nativo alterna tema claro/escuro com a aplicação integrada");
  await page.mouse.click(1200, 800);
  await page.keyboard.press("Alt+Shift+d");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.keyboard.press("Alt+Shift+d");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  pass("Atalho nativo de tema não cria ciclo de atualização React");

  await page.screenshot({ path: `${dir}/desktop.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${dir}/mobile.png` });
  assert((await page.locator(".editor-canvas").boundingBox()).height > 500);
  pass("Biblioteca nativa e canvas responsivo em viewport móvel");
  const clean = await browser.newContext({
    storageState,
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const p = await clean.newPage();
  await p.goto(url);
  await p.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await p.getByRole("button", { name: "Texto", exact: true }).waitFor();
  const restored = await exportFile(p);
  assert.deepEqual(
    normalizeNative(restored.elements),
    normalizeNative(snapshot.elements),
  );
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(restored.files).map(([k, v]) => [k, v.dataURL]),
    ),
    Object.fromEntries(
      Object.entries(snapshot.files).map(([k, v]) => [k, v.dataURL]),
    ),
  );
  await clean.close();
  pass("Contexto realmente novo sem IndexedDB/cache recupera cena e bytes");
  assert.equal(errors.length, 0);
  report.status = "passed";
  const finalFrames = typingFrames.concat(
    await page.evaluate(() => window.editorProbe.frames),
  );
  report.frames = finalFrames.length;
  report.maxPaintedScroll = Math.max(
    0,
    ...finalFrames.filter((f) => f.phase === "paint").map((f) => f.scrollLeft),
  );
  report.maxInputScroll = Math.max(
    0,
    ...finalFrames.filter((f) => f.phase === "input").map((f) => f.scrollLeft),
  );
  report.deviceScaleFactor = Number(e.CLOUD_TEST_DEVICE_SCALE || 1);
  report.cpuSlowdown = Number(e.CLOUD_TEST_CPU_RATE || 1);
  report.reducedMotion = e.CLOUD_TEST_REDUCED_MOTION || "reduce";
  report.browser = await browser.version();
  report.pageErrors = errors;
  report.auth = "JWTs fictícios válidos; não reexecuta OAuth";
  writeFileSync(`${dir}/report.json`, JSON.stringify(report, null, 2));
} catch (error) {
  await page
    .screenshot({ path: `dir/failure.png`.replace("dir", dir) })
    .catch(() => {});
  console.error(error.message);
  report.status = "failed";
  report.reason = error.message.split("\n")[0];
  writeFileSync(`${dir}/report.json`, JSON.stringify(report, null, 2));
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}
