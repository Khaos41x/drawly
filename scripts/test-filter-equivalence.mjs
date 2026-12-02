import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const e = process.env,
  // Historical experiment: SDK 0.18.1 filter, not the new renderer.
  url =
    e.CLOUD_TEST_APP_URL || "https://ed1b8b75.excalidraw-cloud-7ya.pages.dev";
assert.equal(e.CLOUD_TEST_ALLOW_REMOTE, "dedicated-test-project");
assert.equal(e.CLOUD_TEST_PROJECT_REF, "mbhgkjekulzhdyvpgqge");
assert(
  [
    "https://ed1b8b75.excalidraw-cloud-7ya.pages.dev",
    "https://4ca91a98.excalidraw-cloud-7ya.pages.dev",
    "http://127.0.0.1:5182",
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

const found = await sb
  .from("quadros")
  .select("titulo")
  .like("titulo", "Demonstração fictícia%")
  .eq("estado", "ativo")
  .order("atualizado_em", { ascending: false })
  .limit(1)
  .single();
assert(!found.error);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await browser.newContext({
  storageState,
  viewport: { width: 1280, height: 900 },
  reducedMotion: "reduce",
});
const page = await ctx.newPage();
try {
  await page.goto(url);
  await page
    .getByRole("button", { name: found.data.titulo, exact: true })
    .click();
  await page.locator("canvas.interactive").waitFor();
  await page.mouse.click(1100, 700);
  if (
    !(await page
      .locator(".excalidraw")
      .evaluate((el) => el.classList.contains("theme--dark")))
  )
    await page.keyboard.press("Alt+Shift+d");
  await expect(page.locator(".excalidraw")).toHaveClass(/theme--dark/);
  await expect(page.getByRole("status")).toContainText(
    "Todas as alterações salvas.",
    { timeout: 40000 },
  );
  await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    c.className = "excalidraw__canvas perf-palette";
    Object.assign(c.style, {
      position: "fixed",
      left: "750px",
      top: "100px",
      width: "256px",
      height: "256px",
      zIndex: "1000",
      pointerEvents: "none",
    });
    const x = c.getContext("2d");
    for (let r = 0; r < 16; r++)
      for (let g = 0; g < 16; g++)
        for (let b = 0; b < 16; b++) {
          const index = r * 256 + g * 16 + b;
          x.fillStyle = `rgba(${r * 17},${g * 17},${b * 17},${index % 4 === 0 ? 0.5 : 1})`;
          x.fillRect((index % 128) * 2, Math.floor(index / 128) * 8, 2, 8);
        }
    document.querySelector(".excalidraw").append(c);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: "outputs/performance/filter-native.png" });
  await page.evaluate(() => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.innerHTML =
      '<defs><filter id="perf-dark-matrix" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".49364 -1.2298 -.12384 0 .93 -.36636 -.3698 -.12384 0 .93 -.36636 -1.2298 .73616 0 .93 0 0 0 1 0"/></filter></defs>';
    document.body.append(svg);
  });
  await page.addStyleTag({
    content:
      ".excalidraw.theme--dark canvas.excalidraw__canvas {filter:url(#perf-dark-matrix)!important}",
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: "outputs/performance/filter-matrix.png" });
  const xml =
    '<svg xmlns="http://www.w3.org/2000/svg"><filter id="m" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".49364 -1.2298 -.12384 0 .93 -.36636 -.3698 -.12384 0 .93 -.36636 -1.2298 .73616 0 .93 0 0 0 1 0"/></filter></svg>';
  await page.addStyleTag({
    content:
      '.excalidraw.theme--dark canvas.excalidraw__canvas {filter:url("data:image/svg+xml,' +
      encodeURIComponent(xml) +
      '#m")!important}',
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: "outputs/performance/filter-data-uri.png" });
  console.log("Filter native, matrix and data-URI screenshots saved");
} finally {
  await browser.close();
}
