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

const browser = await chromium.launch({ headless: true, channel: "chrome" });
const ctx = await browser.newContext({
  storageState,
  viewport: { width: 1280, height: 900 },
  reducedMotion: "reduce",
});
const p = await ctx.newPage();
let first = true;
const requests = [];
p.on("request", (r) => {
  if (r.url().endsWith("/rpc/salvar_quadro")) requests.push(Date.now());
});
await p.route("**/rest/v1/rpc/salvar_quadro", async (route) => {
  if (first) {
    first = false;
    await new Promise((r) => setTimeout(r, 1200));
    if (e.CLOUD_TEST_FAIL_FIRST === "1") return route.abort("failed");
  }
  await route.continue();
});
const result = {
  date: new Date().toISOString(),
  failureCase: e.CLOUD_TEST_FAIL_FIRST === "1",
  url,
  checks: [],
};
try {
  await p.goto(url);
  await p.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await p.locator("canvas.interactive").waitFor();
  await p.mouse.dblclick(500, 350);
  const area = p.locator("textarea.excalidraw-wysiwyg");
  await area.pressSequentially("Base ");
  const firstRequest = p.waitForRequest((r) =>
    r.url().endsWith("/rpc/salvar_quadro"),
  );
  await area.press("Control+s");
  await firstRequest;
  const start = Date.now();
  await area.pressSequentially("x".repeat(80), { delay: 70 });
  result.typingSeconds = (Date.now() - start) / 1000;
  result.savesDuringTyping = requests.length;
  result.requestOffsetsMs = requests.map((n) => n - requests[0]);
  assert(
    result.typingSeconds < 14,
    "Typing control exceeded maximum autosave interval; repeat under idle CPU",
  );
  assert.equal(
    result.savesDuringTyping,
    1,
    "An obsolete autosave timer fired during continuous editing after save acknowledgement",
  );
  await expect(p.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    { timeout: 40000 },
  );
  const row = await sb.from("quadros").select("conteudo").eq("id", id).single();
  assert(!row.error);
  assert(
    row.data.conteudo.elements.some(
      (x) => x.originalText === "Base " + "x".repeat(80),
    ),
  );
  result.totalSaves = requests.length;
  assert.equal(result.totalSaves, e.CLOUD_TEST_FAIL_FIRST === "1" ? 3 : 2);
  result.status = "passed";
  result.checks = [
    "Acknowledgement does not leave obsolete autosave timers",
    "Continuous typing remains focused",
    "Final idle synchronization preserves exact text",
  ];
  console.log(
    `PASS autosave timer ownership: ${result.savesDuringTyping} during typing; ${result.totalSaves} total`,
  );
} catch (error) {
  result.status = "failed";
  result.reason = error.message;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  mkdirSync("outputs/performance", { recursive: true });
  writeFileSync(
    "outputs/performance/autosave-timers-" +
      (e.PERF_LABEL || "regression") +
      ".json",
    JSON.stringify(result, null, 2),
  );
  await browser.close();
}
