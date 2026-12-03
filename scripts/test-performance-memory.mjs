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

const browser = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await browser.newContext({
  storageState,
  viewport: { width: 1280, height: 900 },
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Performance.enable");
const samples = [];
await page.goto(url);
for (let i = 0; i < 8; i++) {
  await page.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await page.locator("canvas.interactive").waitFor();
  await page.mouse.dblclick(500, 400);
  const text = page.locator("textarea.excalidraw-wysiwyg");
  await text.pressSequentially("Sessao prolongada ficticia " + i);
  await text.press("Escape");
  await page.keyboard.press("Alt+Shift+d");
  await expect(page.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    { timeout: 40000 },
  );
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Voltar para Meus quadros", { exact: true }).click();
  await page
    .getByRole("heading", { name: "Meus quadros", exact: true })
    .waitFor();
  await page.waitForTimeout(1200);
  await cdp.send("HeapProfiler.collectGarbage");
  await page.waitForTimeout(200);
  await cdp.send("HeapProfiler.collectGarbage");
  const metrics = (await cdp.send("Performance.getMetrics")).metrics;
  samples.push({
    cycle: i,
    heap: metrics.find((x) => x.name === "JSHeapUsedSize")?.value,
    nodes: metrics.find((x) => x.name === "Nodes")?.value,
    listeners: metrics.find((x) => x.name === "JSEventListeners")?.value,
  });
}
mkdirSync("outputs/performance", { recursive: true });
writeFileSync(
  `outputs/performance/memory-cycles-${e.PERF_LABEL || "after"}.json`,
  JSON.stringify(
    {
      url,
      samples,
      limitation:
        "8 cycles; not a multi-hour leak proof; forced GC between measurements",
    },
    null,
    2,
  ),
);
await browser.close();
console.log(samples);
