import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const e = process.env;
if (
  e.CLOUD_TEST_PROJECT_REF !== "mbhgkjekulzhdyvpgqge" ||
  e.CLOUD_TEST_ALLOW_REMOTE !== "dedicated-test-project"
)
  throw new Error("Dedicated project required");
const sb = createClient(e.VITE_SUPABASE_URL, e.VITE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${e.CLOUD_TEST_JWT_A}` } },
});
const { data, error } = await sb.auth.getUser(e.CLOUD_TEST_JWT_A);
if (error) throw new Error("Fictitious session invalid");
const origin = e.CLOUD_TEST_APP_URL || "https://drawly-agu.pages.dev",
  session = {
    access_token: e.CLOUD_TEST_JWT_A,
    refresh_token: "",
    token_type: "bearer",
    expires_at: JSON.parse(
      Buffer.from(e.CLOUD_TEST_JWT_A.split(".")[1], "base64url"),
    ).exp,
    user: data.user,
  },
  title = `Concorrência fictícia ${Date.now()}`;
assert(
  ["https://drawly-agu.pages.dev", "https://excalidraw-cloud-7ya.pages.dev", "http://127.0.0.1:5182"].includes(
    origin,
  ),
);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  storageState: {
    cookies: [],
    origins: [
      {
        origin,
        localStorage: [
          {
            name: "sb-mbhgkjekulzhdyvpgqge-auth-token",
            value: JSON.stringify(session),
          },
        ],
      },
    ],
  },
});
const a = await context.newPage();
const b = await context.newPage();
const draw = async (p, tool, x, y) => {
  await p.getByRole("button", { name: tool, exact: true }).click();
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 150, y + 110, { steps: 8 });
  await p.mouse.up();
};
try {
  await a.goto(origin);
  await a.getByRole("button", { name: "Novo quadro", exact: true }).click();
  await a.locator(".main-menu-trigger").click();
  await a.getByText("Renomear quadro", { exact: true }).click();
  await a.getByLabel("Nome do quadro", { exact: true }).fill(title);
  await a.getByRole("button", { name: "Salvar", exact: true }).click();
  await a.getByRole("button", { name: "Retângulo", exact: true }).waitFor();
  await draw(a, "Retângulo", 500, 350);
  await a.keyboard.press("Control+s");
  await expect(a.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    {
      timeout: 30000,
    },
  );
  console.log("Primeiro desenho sincronizado");
  await b.goto(origin);
  await b.getByRole("button", { name: `Abrir ${title}`, exact: true }).click();
  await b.getByRole("button", { name: "Retângulo", exact: true }).waitFor();
  await expect(b.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    {
      timeout: 30000,
    },
  );
  console.log("Segunda aba carregada");
  await draw(a, "Elipse", 700, 520);
  await a.keyboard.press("Control+s");
  await expect(a.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    {
      timeout: 30000,
    },
  );
  console.log("Primeira aba gravou nova revisão");
  await draw(b, "Losango", 800, 300);
  await b.keyboard.press("Control+s");
  await expect(b.getByRole("status")).toContainText("Conflito de edição", {
    timeout: 30000,
  });
  const downloadP = b.waitForEvent("download");
  await b.locator(".main-menu-trigger").click();
  await b.getByText("Exportar quadro completo", { exact: true }).click();
  const exported = JSON.parse(
    readFileSync(await (await downloadP).path(), "utf8"),
  );
  assert(exported.elements.some((x) => x.type === "diamond" && !x.isDeleted));
  await b
    .getByRole("button", { name: "Salvar como novo quadro", exact: true })
    .click();
  await expect(b).toHaveTitle(`${title} (cópia) — Drawly`, {
    timeout: 30000,
  });
  await expect(b.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    {
      timeout: 30000,
    },
  );
  console.log(
    "PASS conflito em duas abas preserva rascunho, exportação e cópia independente",
  );
  writeFileSync(
    "outputs/testes-concorrencia-ui.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        status: "passed",
        url: origin,
        checks: [
          "Duas abas com a mesma revisão",
          "Primeira aba salva alteração na nuvem",
          "Segunda aba recebe conflito, sem sobrescrever",
          "Exportação mantém losango pendente",
          "Salvar como novo quadro preserva a edição em cópia",
        ],
        data: "Somente figuras e contas fictícias",
      },
      null,
      2,
    ),
  );
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
  await b.screenshot({ path: "outputs/conflito-falha.png" }).catch(() => {});
} finally {
  await browser.close();
}
