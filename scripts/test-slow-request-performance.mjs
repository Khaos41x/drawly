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
  [
    "https://drawly-agu.pages.dev",
    "https://excalidraw-cloud-7ya.pages.dev",
    "http://127.0.0.1:5182",
    "https://4ca91a98.excalidraw-cloud-7ya.pages.dev",
  ].includes(url),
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

const dir = "outputs/performance";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: process.env.PERF_SOFTWARE === "1" ? ["--disable-gpu"] : [],
});
const results = [];
const elements = Array.from(
  { length: Number(e.PERF_ELEMENTS || 3000) },
  (_, i) => ({
    id: `perf${i}`,
    type: "rectangle",
    x: 250 + (i % 25) * 30,
    y: 200 + Math.floor(i / 25) * 24,
    width: 24,
    height: 18,
    angle: 0,
    strokeColor: "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    index: null,
    roundness: null,
    seed: i + 1,
    version: 1,
    versionNonce: i + 50,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: false,
  }),
);
const scene = {
  type: "excalidraw",
  version: 2,
  source: "performance-fixture",
  elements,
  appState: {
    viewBackgroundColor: "#ffffff",
    gridSize: null,
    gridStep: 5,
    gridModeEnabled: false,
  },
};
const saved = await sb.rpc("salvar_quadro", {
  p_id: id,
  p_revisao: made.data.revisao,
  p_operacao_id: randomUUID(),
  p_conteudo: scene,
});
if (saved.error) throw saved.error;

const ctx = await browser.newContext({
  storageState,
  viewport: { width: 1280, height: 900 },
  reducedMotion: "reduce",
});
await ctx.addInitScript(() => {
  window.largeSceneParses = 0;
  const parse = JSON.parse;
  JSON.parse = function (text, reviver) {
    if (
      typeof text === "string" &&
      text.length > 100000 &&
      text.includes('"elements"')
    )
      window.largeSceneParses++;
    return parse(text, reviver);
  };
});
const p = await ctx.newPage();
let first = true,
  releaseRequest,
  delayTimer;
await p.route("**/rest/v1/rpc/salvar_quadro", async (route) => {
  if (first) {
    first = false;
    await new Promise((resolve) => {
      releaseRequest = resolve;
      delayTimer = setTimeout(resolve, 30000);
    });
    if (p.isClosed()) return;
  }
  await route.continue();
});
const result = { date: new Date().toISOString(), url };
try {
  await p.goto(url);
  await p.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await p.locator("canvas.interactive").waitFor();
  await p.mouse.dblclick(1100, 350);
  const area = p.locator("textarea.excalidraw-wysiwyg");
  await area.pressSequentially("Base\n");
  const requested = p.waitForRequest((r) =>
    r.url().endsWith("/rpc/salvar_quadro"),
  );
  await area.press("Control+s");
  await requested;
  await expect.poll(() => typeof releaseRequest).toBe("function");
  await p.evaluate(() => (window.largeSceneParses = 0));
  const start = Date.now();
  const additions = "abcdefghijklmnop\n".repeat(14);
  await area.pressSequentially(additions.slice(0, 40), { delay: 70 });
  await area.press("Control+s");
  result.parsesOnRepeatedShortcut = await p.evaluate(
    () => window.largeSceneParses,
  );
  await area.pressSequentially(additions.slice(40), { delay: 70 });
  result.typingSeconds = (Date.now() - start) / 1000;
  result.parsesDuringRequest = await p.evaluate(() => window.largeSceneParses);
  assert(
    result.typingSeconds > 15 && result.typingSeconds < 29,
    "The delayed request must span the maximum autosave deadline",
  );
  assert.equal(
    result.parsesDuringRequest,
    0,
    "Scene was serialized redundantly while another save was in flight",
  );
  await expect(area).toBeFocused();
  clearTimeout(delayTimer);
  releaseRequest();
  await expect(p.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    { timeout: 40000 },
  );
  const row = await sb.from("quadros").select("conteudo").eq("id", id).single();
  assert(!row.error);
  assert(
    row.data.conteudo.elements.some(
      (x) => x.originalText === "Base\n" + additions,
    ),
  );
  result.status = "passed";
  result.checks = [
    "No scene serialization on repeated save during an active request",
    "No scene serialization after 15-second deadline while the request remains active",
    "Latest text and focus preserved; exact final cloud content",
  ];
  console.log(
    "PASS long request: zero redundant scene captures; exact final content",
  );
} catch (error) {
  result.status = "failed";
  result.reason = error.message;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  writeFileSync(
    "outputs/performance/slow-request-" +
      (e.PERF_LABEL || "regression") +
      ".json",
    JSON.stringify(result, null, 2),
  );
  clearTimeout(delayTimer);
  await browser.close();
  releaseRequest?.();
}
