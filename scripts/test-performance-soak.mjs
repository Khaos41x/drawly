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
  reducedMotion: "reduce",
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Performance.enable");
const samples = [];
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
  await page.goto(url);
  await page.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await page.locator("canvas.interactive").waitFor();
  await page.mouse.dblclick(500, 400);
  const area = page.locator("textarea.excalidraw-wysiwyg");
  const start = Date.now();
  for (let i = 0; i < 100; i++) {
    await area.pressSequentially("x");
    if (i === 45) await ctx.setOffline(true);
    if (i === 48) await ctx.setOffline(false);
    await page.waitForTimeout(3000);
    if (i % 20 === 0) {
      await cdp.send("HeapProfiler.collectGarbage");
      const m = (await cdp.send("Performance.getMetrics")).metrics;
      samples.push({
        seconds: (Date.now() - start) / 1000,
        heap: m.find((x) => x.name === "JSHeapUsedSize")?.value,
      });
    }
  }
  await area.press("Escape");
  await expect(page.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    { timeout: 40000 },
  );
  const result = await sb
    .from("quadros")
    .select("conteudo")
    .eq("id", id)
    .single();
  assert(!result.error);
  assert(
    result.data.conteudo.elements.some(
      (x) => x.originalText === "x".repeat(100),
    ),
  );
  assert.equal(errors.length, 0);
  mkdirSync("outputs/performance", { recursive: true });
  writeFileSync(
    "outputs/performance/soak-production.json",
    JSON.stringify(
      {
        status: "passed",
        url,
        seconds: (Date.now() - start) / 1000,
        samples,
        pageErrors: errors,
        checks: [
          "100 editing cycles over at least five minutes",
          "Offline/reconnection during same session",
          "Final 100 characters confirmed in cloud",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS five-minute editing session, offline recovery and exact cloud content",
  );
} finally {
  await browser.close();
}
