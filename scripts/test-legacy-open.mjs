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

const scene = JSON.parse(
  readFileSync("scripts/fixtures/legacy-scene.excalidraw", "utf8"),
);
delete scene.files;
const seeded = await sb.rpc("salvar_quadro", {
  p_id: id,
  p_revisao: made.data.revisao,
  p_operacao_id: randomUUID(),
  p_conteudo: scene,
});
assert(!seeded.error);
const revision = seeded.data.revisao;
const browser = await chromium.launch({ headless: true, channel: "chrome" });
const ctx = await browser.newContext({
  storageState,
  viewport: { width: 1280, height: 900 },
  reducedMotion: "reduce",
});
const p = await ctx.newPage();
let saves = 0;
p.on("request", (r) => {
  if (r.url().endsWith("/rpc/salvar_quadro")) saves++;
});
try {
  await p.goto(url);
  await p.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await p.locator("canvas.interactive").waitFor();
  await p.waitForTimeout(5000);
  assert.equal(saves, 0, "Opening legacy scene must not save its restoration");
  await p.mouse.click(1100, 700);
  await p.keyboard.press("Alt+Shift+d");
  await p.mouse.move(700, 450);
  await p.keyboard.down("Space");
  await p.mouse.down();
  await p.mouse.move(760, 460, { steps: 10 });
  await p.mouse.up();
  await p.keyboard.up("Space");
  await p.waitForTimeout(2500);
  assert.equal(saves, 0, "Theme/pan must not create cloud revisions");
  const row = await sb.from("quadros").select("revisao").eq("id", id).single();
  assert(!row.error);
  assert.equal(row.data.revisao, revision);
  mkdirSync("outputs/performance", { recursive: true });
  writeFileSync(
    "outputs/performance/legacy-open-" +
      (url.startsWith("http:") ? "local" : "production") +
      ".json",
    JSON.stringify(
      {
        status: "passed",
        url,
        saves,
        checks: [
          "Legacy scene opens without artificial revision",
          "Theme and pan do not save",
        ],
        date: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS legacy scene restoration/theme/pan cause zero cloud revisions",
  );
} finally {
  await browser.close();
}
