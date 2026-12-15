import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";

const e = process.env;
const url = e.CLOUD_TEST_APP_URL || "https://drawly-agu.pages.dev";
assert.equal(e.CLOUD_TEST_ALLOW_REMOTE, "dedicated-test-project");
assert.equal(e.CLOUD_TEST_PROJECT_REF, "mbhgkjekulzhdyvpgqge");
assert(
  [
    "http://127.0.0.1:5182",
    "https://drawly-agu.pages.dev",
    "https://excalidraw-cloud-7ya.pages.dev",
  ].includes(url),
);
const sb = createClient(e.VITE_SUPABASE_URL, e.VITE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { headers: { Authorization: `Bearer ${e.CLOUD_TEST_JWT_A}` } },
});
const auth = await sb.auth.getUser(e.CLOUD_TEST_JWT_A);
assert(!auth.error, "Valid fictitious session required");
const session = {
  access_token: e.CLOUD_TEST_JWT_A,
  refresh_token: "",
  token_type: "bearer",
  expires_at: JSON.parse(
    Buffer.from(e.CLOUD_TEST_JWT_A.split(".")[1], "base64url"),
  ).exp,
  user: auth.data.user,
};
const folderName = `Ideias e projetos fictícios ${Date.now()}`;
const made = await sb.rpc("criar_pasta", { p_nome: folderName });
assert(!made.error);
const folder = Array.isArray(made.data) ? made.data[0] : made.data;
const titles = [
  "Mapa de ideias — estudo fictício",
  "Planejamento da semana — estudo fictício",
  "Referências e anotações de um projeto com um título bastante longo para validar a leitura — fictício",
];
const boardIds = [];
for (const title of titles) {
  const boardId = randomUUID();
  boardIds.push(boardId);
  const r = await sb.rpc("criar_quadro", {
    p_id: boardId,
    p_titulo: title,
    p_pasta_id: folder.id,
    p_operacao_id: randomUUID(),
  });
  assert(!r.error);
}
const dir = `outputs/workspace-design-${url.startsWith("http://") ? "local" : "production"}`;
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: "reduce",
  storageState: {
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
  },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const checks = [];
try {
  await page.goto(url);
  await expect(
    page.getByRole("heading", { name: "Todos os quadros", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: folderName, exact: true }).click();
  await expect(page.locator(".board-card")).toHaveCount(3);
  await expect(
    page.getByRole("button", { name: "Sem pasta", exact: true }),
  ).toHaveCount(0);
  await expect(
    page
      .locator(".list-actions")
      .getByRole("button", { name: "Excluir pasta" }),
  ).toHaveCount(0);
  for (const width of [1440, 900, 390, 320]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
    for (const theme of ["light", "dark"]) {
      if ((await page.locator("html").getAttribute("data-theme")) !== theme)
        await page.getByRole("button", { name: /^Usar tema/ }).first().click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const measure = await page.evaluate(() => {
        const root = document.querySelector(".workspace");
        const css = getComputedStyle(root);
        const card = document.querySelector(".board-open");
        const rgb = getComputedStyle(card).color.match(/\d+/g).map(Number);
        const key = document.querySelector(".page-actions > button:last-child");
        const color = getComputedStyle(key).color.match(/\d+/g).map(Number);
        const background = getComputedStyle(key)
          .backgroundColor.match(/\d+/g)
          .map(Number);
        const luminance = (values) =>
          values
            .slice(0, 3)
            .map((v) => {
              const s = v / 255;
              return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
            })
            .reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
        const a = luminance(color),
          b = luminance(background);
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          ink: rgb,
          primaryContrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
          font: css.fontFamily,
          cards: [...document.querySelectorAll(".board-card")].map((el) => ({
            width: el.getBoundingClientRect().width,
            height: el.getBoundingClientRect().height,
          })),
        };
      });
      assert(!measure.overflow, `Overflow at ${width}/${theme}`);
      assert(
        Math.max(...measure.ink) - Math.min(...measure.ink) <= 3,
        "Neutral text required",
      );
      assert(measure.primaryContrast >= 4.5, "Primary control contrast");
      await page.screenshot({
        path: `${dir}/${width}-${theme}.png`,
        fullPage: true,
      });
      const trigger = page
        .locator(width < 760 ? ".mobile-folders" : ".sidebar")
        .getByRole("button", {
          name: `Ações da pasta ${folderName}`,
          exact: true,
        });
      await trigger.click();
      const menu = page.getByRole("menu");
      await expect(
        menu.getByRole("menuitem", { name: "Renomear", exact: true }),
      ).toBeVisible();
      await expect(
        menu.getByRole("menuitem", { name: "Excluir pasta", exact: true }),
      ).toBeVisible();
      const box = await menu.boundingBox();
      assert(
        box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= width &&
          box.y + box.height <= (width < 600 ? 844 : 1000),
      );
      await page.screenshot({
        path: `${dir}/${width}-${theme}-menu.png`,
        fullPage: true,
      });
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(trigger).toBeFocused();
      checks.push({ width, theme, ...measure, menuWithinViewport: true });
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  const trigger = page
    .locator(".sidebar")
    .getByRole("button", { name: `Ações da pasta ${folderName}`, exact: true });
  await trigger.click();
  await page.getByRole("heading", { name: folderName, exact: true }).click();
  await expect(page.getByRole("menu")).toBeHidden();
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("menuitem", { name: "Adicionar pessoas", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("menuitem", { name: "Renomear", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("menuitem", { name: "Excluir pasta", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  const renamedFolder = `Pasta revisada fictícia ${Date.now()}`;
  await page.getByLabel("Nome da pasta", { exact: true }).fill(renamedFolder);
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: renamedFolder, exact: true }),
  ).toBeVisible();
  await page
    .locator(".sidebar")
    .getByRole("button", {
      name: `Ações da pasta ${renamedFolder}`,
      exact: true,
    })
    .click();
  await page
    .getByRole("menuitem", { name: "Excluir pasta", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Seus quadros serão preservados",
  );
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: renamedFolder, exact: true }),
  ).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Buscar quadros" });
  await search.fill("nenhum resultado ficticio abc123");
  await expect(
    page.getByRole("heading", { name: "Nenhum quadro encontrado" }),
  ).toBeVisible();
  await page.screenshot({ path: `${dir}/empty-search.png` });
  await search.fill("");
  await search.press("Tab");
  assert.notEqual(
    await page.evaluate(
      () => getComputedStyle(document.activeElement).outlineStyle,
    ),
    "none",
  );
  await page
    .getByRole("button", { name: `Ações do quadro ${titles[0]}`, exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Renomear", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.screenshot({ path: `${dir}/rename-dialog.png` });
  const renamed = `Mapa de ideias revisado — fictício ${Date.now()}`;
  await page.getByLabel("Nome do quadro", { exact: true }).fill(renamed);
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: `Abrir ${renamed}`, exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: `Ações do quadro ${renamed}`, exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Mover para pasta", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("combobox").selectOption("");
  await page.getByRole("button", { name: "Mover", exact: true }).click();
  await expect(page.locator(".board-card")).toHaveCount(2);
  await page.getByRole("button", { name: /^Todos os quadros/ }).click();
  await expect(
    page.getByRole("button", { name: `Abrir ${renamed}`, exact: true }),
  ).toBeVisible();
  await search.fill(renamed);
  await page
    .getByRole("button", { name: `Ações do quadro ${renamed}`, exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Excluir", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("não pode ser desfeita");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: `Abrir ${renamed}`, exact: true }),
  ).toBeVisible();
  await page
    .locator(".sidebar")
    .getByRole("button", {
      name: `Ações da pasta ${renamedFolder}`,
      exact: true,
    })
    .click();
  await page
    .getByRole("menuitem", { name: "Excluir pasta", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Excluir", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const remaining = await sb
    .from("quadros")
    .select("id,pasta_id")
    .in("id", boardIds);
  assert(!remaining.error && remaining.data.length === 3);
  assert(
    remaining.data.every((board) => board.pasta_id === null),
    "Deleting folder must preserve its drawings",
  );
  await page
    .getByRole("button", { name: `Abrir ${renamed}`, exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".excalidraw")).toBeVisible();
  assert.equal(await page.locator(".workspace").count(), 0);
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Voltar aos quadros", { exact: true }).click();
  const freshFolder = `Pasta nova fictícia ${Date.now()}`;
  await page
    .locator(".sidebar")
    .getByRole("button", { name: "Nova pasta", exact: true })
    .click();
  await page.getByLabel("Nome da pasta", { exact: true }).fill(freshFolder);
  await page.getByRole("button", { name: "Criar pasta", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: freshFolder, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Nenhum quadro aqui ainda",
      exact: true,
    }),
  ).toBeVisible();
  const freshTitle = `Quadro dentro da pasta fictício ${Date.now()}`;
  await page
    .locator(".empty-state")
    .getByRole("button", { name: "Novo quadro", exact: true })
    .click();
  await expect(page.locator(".excalidraw")).toBeVisible();
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Renomear quadro", { exact: true }).click();
  await page.getByLabel("Nome do quadro", { exact: true }).fill(freshTitle);
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page).toHaveTitle(`${freshTitle} — Drawly`);
  const newFolder = await sb
    .from("pastas")
    .select("id")
    .eq("nome", freshFolder)
    .single();
  const newBoard = await sb
    .from("quadros")
    .select("pasta_id")
    .eq("titulo", freshTitle)
    .single();
  assert(!newFolder.error && !newBoard.error);
  assert.equal(newBoard.data.pasta_id, newFolder.data.id);

  assert.deepEqual(errors, []);
  writeFileSync(
    `${dir}/report.json`,
    JSON.stringify(
      {
        status: "passed",
        url,
        checkedAt: new Date().toISOString(),
        checks,
        functional: [
          "search and empty state",
          "folder menus: left click, keyboard navigation, Escape and viewport bounds at eight layouts",
          "folder rename persisted and deletion preserves all three fictitious boards",
          "new folder opens automatically and new board belongs to it",
          "keyboard focus and open",
          "rename and move persisted through real Supabase",
          "deletion confirmation cancelled; content preserved",
          "native editor opens outside dashboard styling",
        ],
        pageErrors: errors,
      },
      null,
      2,
    ),
  );
  console.log(`Dashboard: eight layouts and functional paths passed (${url})`);
} finally {
  await browser.close();
}
