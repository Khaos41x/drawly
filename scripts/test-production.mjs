import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { mkdirSync } from "node:fs";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const env = process.env;
if (
  env.CLOUD_TEST_ALLOW_REMOTE !== "dedicated-test-project" ||
  env.CLOUD_TEST_PROJECT_REF !== "mbhgkjekulzhdyvpgqge"
)
  throw new Error(
    "Exige configuração autorizada do projeto dedicado em .env.test",
  );
const auth = createClient(
  env.VITE_SUPABASE_URL,
  env.VITE_SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const sessions = [];
for (const token of [env.CLOUD_TEST_JWT_A, env.CLOUD_TEST_JWT_B]) {
  const { data, error } = await auth.auth.getUser(token);
  if (error) throw new Error("Sessão fictícia inválida ou expirada");
  sessions.push({
    access_token: token,
    refresh_token: "",
    token_type: "bearer",
    expires_at: JSON.parse(Buffer.from(token.split(".")[1], "base64url")).exp,
    user: data.user,
  });
}
assert.notEqual(sessions[0].user.id, sessions[1].user.id);
const url = env.CLOUD_TEST_APP_URL || "https://drawly-agu.pages.dev",
  title = `Demonstração fictícia ${Date.now()}`,
  folder = `Pasta fictícia ${Date.now()}`;
assert(
  ["https://drawly-agu.pages.dev", "https://excalidraw-cloud-7ya.pages.dev", "http://127.0.0.1:5182"].includes(
    url,
  ),
);
mkdirSync("outputs", { recursive: true });
const browser = await chromium.launch({ headless: true });
const state = (session) => ({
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
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  storageState: state(sessions[0]),
  acceptDownloads: true,
});
await context.addInitScript(() => {
  delete window.showOpenFilePicker;
  delete window.showSaveFilePicker;
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
async function exported(p) {
  const downloading = p.waitForEvent("download");
  await p.locator(".main-menu-trigger").click();
  await p.getByText("Exportar quadro completo", { exact: true }).click();
  const download = await downloading;
  return JSON.parse(readFileSync(await download.path(), "utf8"));
}
try {
  await page.goto(url);
  await page
    .getByRole("heading", { name: "Todos os quadros", exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Nova pasta", exact: true })
    .first()
    .click();
  await page.getByLabel("Nome da pasta").fill(folder);
  await page.getByRole("button", { name: "Criar pasta", exact: true }).click();
  await page.getByRole("button", { name: folder, exact: true }).click();
  await page.getByRole("button", { name: "Novo quadro", exact: true }).click();
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Renomear quadro", { exact: true }).click();
  await page.getByLabel("Nome do quadro", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await page.getByRole("button", { name: "Retângulo", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Retângulo", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const autoSave = page.waitForResponse(
    (r) => r.url().endsWith("/rpc/salvar_quadro") && r.status() === 200,
    { timeout: 30000 },
  );
  await page.mouse.move(500, 350);
  await page.mouse.down();
  await page.mouse.move(780, 530, { steps: 15 });
  await page.mouse.up();
  await expect
    .poll(
      async () =>
        (await exported(page)).elements.filter((e) => !e.isDeleted).length,
    )
    .toBeGreaterThan(0);
  await autoSave;
  console.log(
    "PASS salvamento automático confirmado pela resposta real do Supabase",
  );
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    { timeout: 30000 },
  );
  const imageChooser = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Mais ferramentas", exact: true })
    .click();
  await page.getByRole("menuitem", { name: /Inserir imagem/ }).click();
  const chooser = await imageChooser;
  await chooser.setFiles("scripts/fixtures/test-image.png");
  await page.mouse.click(900, 470);
  await expect
    .poll(async () => Object.keys((await exported(page)).files || {}).length)
    .toBeGreaterThan(0);
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    { timeout: 30000 },
  );
  const saved = await exported(page);
  assert(saved.elements.some((e) => e.type === "image" && !e.isDeleted));
  writeFileSync("outputs/round-trip-teste.excalidraw", JSON.stringify(saved));
  await page.screenshot({ path: "outputs/producao-editor-com-imagem.png" });
  console.log(
    "PASS editor oficial: retângulo desenhado, imagem inserida, salvamento manual e exportação com bytes",
  );
  await context.setOffline(true);
  await page.getByRole("button", { name: "Elipse", exact: true }).click();
  await page.mouse.move(500, 650);
  await page.mouse.down();
  await page.mouse.move(700, 790, { steps: 10 });
  await page.mouse.up();
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText("Sem conexão", {
    timeout: 15000,
  });
  const offline = await exported(page);
  assert(offline.elements.some((e) => e.type === "ellipse"));
  console.log("PASS falha de rede explícita e exportação preservada");
  await context.setOffline(false);
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    { timeout: 30000 },
  );
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Voltar aos quadros", { exact: true }).click();
  await page
    .getByRole("button", { name: "Sair da conta", exact: true })
    .click();
  await page.getByRole("button", { name: /Continuar com GitHub/ }).waitFor();
  await context.close();
  const clean = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    storageState: state(sessions[0]),
    acceptDownloads: true,
  });
  const cleanPage = await clean.newPage();
  await cleanPage.goto(url);
  await cleanPage.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await cleanPage
    .getByRole("button", { name: "Retângulo", exact: true })
    .waitFor();
  const restored = await exported(cleanPage);
  assert(restored.elements.some((e) => e.type === "rectangle"));
  assert(restored.elements.some((e) => e.type === "ellipse"));
  assert(restored.elements.some((e) => e.type === "image"));
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(restored.files).map(([id, f]) => [
        id,
        { dataURL: f.dataURL, mimeType: f.mimeType, created: f.created },
      ]),
    ),
    Object.fromEntries(
      Object.entries(saved.files).map(([id, f]) => [
        id,
        { dataURL: f.dataURL, mimeType: f.mimeType, created: f.created },
      ]),
    ),
  );
  await cleanPage.screenshot({
    path: "outputs/producao-recuperacao-contexto-limpo.png",
  });
  console.log(
    "PASS contexto Chromium novo sem cache recupera desenho e imagem exatos",
  );
  await cleanPage.locator(".main-menu-trigger").click();
  await cleanPage
    .getByText("Voltar aos quadros", { exact: true })
    .click();
  await cleanPage
    .locator("input[type=file]")
    .setInputFiles("outputs/round-trip-teste.excalidraw");
  await cleanPage.getByRole("status").waitFor();
  const imported = await exported(cleanPage);
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(imported.files).map(([id, f]) => [id, f.dataURL]),
    ),
    Object.fromEntries(
      Object.entries(saved.files).map(([id, f]) => [id, f.dataURL]),
    ),
  );
  assert.equal(imported.elements.length, saved.elements.length);
  console.log("PASS importação nativa em outro quadro com imagem");
  await clean.close();
  const isolated = await browser.newContext({
    storageState: state(sessions[1]),
  });
  const pageB = await isolated.newPage();
  await pageB.goto(url);
  await pageB
    .getByRole("heading", { name: "Todos os quadros", exact: true })
    .waitFor();
  await expect(
    pageB.getByRole("button", { name: `Abrir ${title}`, exact: true }),
  ).toHaveCount(0);
  console.log("PASS interface segunda conta não lista quadros da primeira");
  await isolated.close();
  assert.equal(errors.length, 0);
  writeFileSync(
    "outputs/testes-producao.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        url,
        status: "passed",
        oauth:
          "Não exercitado por este script; OAuth real validado separadamente em testes-oauth.json",
        checks: [
          "pasta e quadro criados pela UI",
          "desenho no editor oficial",
          "inserção de imagem pela UI",
          "salvamento manual e automático",
          "falha offline e recuperação",
          "logout",
          "recuperação de elementos e bytes em contexto novo sem cache",
          "exportação e importação nativa",
          "isolamento visual entre contas",
        ],
        pageErrors: errors,
        limitations: [
          "OAuth não exercitado: sessões Auth fictícias válidas fornecidas ao navegador",
          "Seletor de imagem usa fallback HTML sem File System Access API em Chromium headless",
          "Quadros e pasta desta execução contêm somente dados fictícios e permanecem na conta de teste",
        ],
      },
      null,
      2,
    ),
  );
} catch (e) {
  await page.screenshot({ path: "outputs/producao-falha.png" }).catch(() => {});
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
