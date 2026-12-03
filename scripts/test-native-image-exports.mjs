import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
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
  .select("id,titulo,proprietario_id,criado_em,conteudo")
  .like("titulo", "Estabilidade fictícia%")
  .eq("estado", "ativo")
  .lt("criado_em", "2026-12-02T21:34:00Z")
  .contains("conteudo", { elements: [{ type: "text" }, { type: "image" }] })
  .order("criado_em", { ascending: true })
  .limit(1)
  .single();
assert(
  !found.error && found.data,
  "A mixed fictitious legacy scene is required",
);
const legacy = found.data;

const browser = await chromium.launch({ headless: true, channel: "chrome" });
const ctx = await browser.newContext({
  storageState,
  viewport: { width: 1280, height: 900 },
  acceptDownloads: true,
});
await ctx.addInitScript(() => {
  delete window.showSaveFilePicker;
  delete window.showOpenFilePicker;
});
const p = await ctx.newPage();
try {
  await p.goto(url);
  await p.getByRole("button", { name: `Abrir ${legacy.titulo}`, exact: true }).click();
  await p.locator("canvas.interactive").waitFor();
  await p.locator(".main-menu-trigger").click();
  await p.getByTestId("image-export-button").click();
  const errors = [];
  p.on("pageerror", (x) => errors.push(x.message));
  const sizes = [];
  mkdirSync("outputs/performance", { recursive: true });
  for (const dark of [false, true]) {
    const theme = dark ? "dark" : "light";
    await p
      .getByRole("checkbox", { name: "Modo escuro", exact: true })
      .setChecked(dark);
    await p.waitForTimeout(300);
    await p.screenshot({
      path: "outputs/performance/native-export-preview-" + theme + ".png",
    });
    for (const format of ["PNG", "SVG"]) {
      const waiting = p.waitForEvent("download");
      await p
        .getByRole("button", { name: "Exportar como " + format, exact: true })
        .click();
      const bytes = readFileSync(await (await waiting).path());
      if (format === "PNG") {
        assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
        sizes.push({
          theme,
          width: bytes.readUInt32BE(16),
          height: bytes.readUInt32BE(20),
        });
      } else {
        const text = bytes.toString("utf8");
        assert(text.includes("<svg"));
        assert(
          text.includes("data:image/"),
          "Private image must be embedded in SVG",
        );
      }
      writeFileSync(
        "outputs/performance/native-export-" +
          theme +
          "." +
          format.toLowerCase(),
        bytes,
      );
    }
  }
  assert.equal(sizes[0].width, sizes[1].width);
  assert.equal(sizes[0].height, sizes[1].height);
  assert.equal(errors.length, 0);
  writeFileSync(
    "outputs/performance/native-image-exports.json",
    JSON.stringify(
      {
        status: "passed",
        url,
        sizes,
        errors,
        checks: [
          "Native PNG and SVG exports in light and dark modes",
          "Private image embedded in SVG",
          "Same full export dimensions in both themes",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS native PNG/SVG exports, light/dark, embedded private image, identical dimensions",
  );
} finally {
  await browser.close();
}
