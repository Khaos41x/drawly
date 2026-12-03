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
try {
  await page.goto(url);
  await page.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await page.locator("canvas.interactive").waitFor();
  await page.mouse.dblclick(500, 350);
  await page
    .locator("textarea.excalidraw-wysiwyg")
    .pressSequentially("Exportar imediatamente", { delay: 0 });
  await page.keyboard.press("Escape");
  const downloading = page.waitForEvent("download");
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Exportar quadro completo", { exact: true }).click();
  const exported = JSON.parse(
    readFileSync(await (await downloading).path(), "utf8"),
  );
  assert(
    exported.elements.some(
      (el) => el.originalText === "Exportar imediatamente",
    ),
  );
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Voltar para Meus quadros", { exact: true }).click();
  await page.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await page.locator("canvas.interactive").waitFor();
  const row = await sb.from("quadros").select("conteudo").eq("id", id).single();
  assert(!row.error);
  assert(
    row.data.conteudo.elements.some(
      (el) => el.originalText === "Exportar imediatamente",
    ),
  );
  mkdirSync("outputs/performance", { recursive: true });
  writeFileSync(
    `outputs/performance/immediate-snapshot-${url.startsWith("http:") ? "local" : "production"}.json`,
    JSON.stringify(
      {
        url,
        status: "passed",
        checks: [
          "Export immediately materializes latest snapshot",
          "Leave flushes latest edit to cloud",
        ],
      },
      null,
      2,
    ),
  );
  console.log("PASS immediate export and navigation flush");
} finally {
  await browser.close();
}
