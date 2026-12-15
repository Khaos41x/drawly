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
  dir = `outputs/editor-immersion-${suffix}`;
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

const page = await context.newPage();
const checks = [];
try {
  await page.goto(url);
  await page.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await page.locator(".main-menu-trigger").waitFor();
  await expect(page).toHaveTitle(title + " — Drawly");
  await expect(page.locator(".editor-header")).toHaveCount(0);
  const canvas = await page.locator(".editor-canvas").boundingBox();
  assert.equal(canvas.y, 0);
  assert.equal(canvas.height, 1000);
  await page.mouse.dblclick(450, 350);
  const area = page.locator("textarea.excalidraw-wysiwyg");
  await area.pressSequentially("Teste imersivo", { delay: 60 });
  await area.press("Escape");
  await expect(page.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    { timeout: 40000 },
  );
  checks.push("Canvas inteiro, digitação e autosave");
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Renomear quadro", { exact: true }).click();
  await page.getByLabel("Nome do quadro", { exact: true }).fill("Quadro renomeado — teste");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page).toHaveTitle("Quadro renomeado — teste — Drawly");
  await page.locator(".main-menu-trigger").click();
  await expect(page.locator(".cloud-board-name")).toHaveText(
    "Quadro renomeado — teste",
  );
  await page.getByText("Sincronização", { exact: true }).click();
  await expect(page.locator(".cloud-menu-sync")).toContainText(
    "Última confirmação",
  );
  await page.screenshot({ path: `${dir}/menu.png` });
  await page.mouse.click(900, 500);
  checks.push("Renomeação real, título da aba e detalhes no menu");
  for (const [width, height] of [
    [1440, 1000],
    [900, 650],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    for (const theme of ["light", "dark"]) {
      const dark = await page
        .locator(".excalidraw")
        .evaluate((el) => el.classList.contains("theme--dark"));
      if (dark !== (theme === "dark")) {
        await page.keyboard.press("Alt+Shift+d");
        await expect
          .poll(() =>
            page
              .locator(".excalidraw")
              .evaluate((el) => el.classList.contains("theme--dark")),
          )
          .toBe(theme === "dark");
      }

      const indicator = page.locator(".cloud-sync-toggle:visible");
      await expect(indicator).toBeVisible();
      let r;
      await expect
        .poll(async () => {
          r = await indicator.boundingBox();
          return !!r && r.x >= 0 && r.x + r.width <= width;
        })
        .toBe(true);
      assert(r.x >= 0 && r.x + r.width <= width);
      assert(r.y + r.height <= height);
      if (width === 390) {
        const nativeControls = page.getByRole("button", {
          name: /^(Desfazer|Refazer|Voltar para o conteúdo)$/,
        });
        for (const control of await nativeControls.all()) {
          if (!(await control.isVisible())) continue;
          const n = await control.boundingBox();
          assert(
            !(
              r.x < n.x + n.width &&
              r.x + r.width > n.x &&
              r.y < n.y + n.height &&
              r.y + r.height > n.y
            ),
            "Cloud status overlaps native mobile control",
          );
        }
      }
      const c = await page.locator(".editor-canvas").boundingBox();
      assert.equal(c.y, 0);
      assert.equal(c.height, height);
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      if (width === 390)
        writeFileSync(
          `${dir}/mobile-layout-${theme}.json`,
          JSON.stringify(
            await page.evaluate(() =>
              [650, 720, 760, 800].map((y) => {
                const el = document.elementFromPoint(200, y);
                return {
                  y,
                  tag: el?.tagName,
                  cls: el?.className,
                  bg: el && getComputedStyle(el).backgroundColor,
                  html: el?.outerHTML.slice(0, 300),
                };
              }),
            ),
            null,
            2,
          ),
        );
      await page.screenshot({ path: `${dir}/${width}-${theme}.png` });
    }
  }
  checks.push("Três dimensões, dois temas, indicador visível sem cabeçalho");
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Voltar aos quadros", { exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Todos os quadros" }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Drawly");
  checks.push("Voltar pelo menu e restauração do título");
  writeFileSync(
    `${dir}/report.json`,
    JSON.stringify({ status: "passed", url, checks }, null, 2),
  );
  console.log(checks);
} finally {
  await context.close();
  await browser.close();
}
