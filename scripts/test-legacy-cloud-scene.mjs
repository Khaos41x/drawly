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
  viewport: { width: 1440, height: 1000 },
  acceptDownloads: true,
});
const p = await ctx.newPage();
let saves = 0;
p.on("request", (r) => {
  if (r.url().endsWith("/rpc/salvar_quadro")) saves++;
});
try {
  await p.goto(url);
  await p.getByRole("button", { name: `Abrir ${legacy.titulo}`, exact: true }).click();
  await p.locator("canvas.interactive").waitFor();
  await p.waitForTimeout(5000);
  assert.equal(saves, 0, "Opening mixed legacy scene must not rewrite it");
  const download = p.waitForEvent("download");
  await p.locator(".main-menu-trigger").click();
  await p.getByText("Exportar quadro completo", { exact: true }).click();
  const file = JSON.parse(readFileSync(await (await download).path(), "utf8"));
  const originals = legacy.conteudo.elements.filter((x) => !x.isDeleted);
  assert.deepEqual(
    file.elements.map((x) => x.id),
    originals.map((x) => x.id),
  );
  const keys = [
    "type",
    "x",
    "y",
    "width",
    "height",
    "angle",
    "strokeColor",
    "backgroundColor",
    "fillStyle",
    "strokeStyle",
    "roughness",
    "opacity",
    "fontFamily",
    "fontSize",
    "lineHeight",
    "originalText",
    "points",
    "fileId",
    "crop",
    "scale",
  ];
  for (const old of originals) {
    const current = file.elements.find((x) => x.id === old.id);
    for (const key of keys)
      if (key in old)
        assert.deepEqual(
          current[key],
          old[key],
          `Legacy ${old.type}.${key} changed`,
        );
  }
  const metadata = await sb
    .from("arquivos_quadro")
    .select("*")
    .eq("quadro_id", legacy.id);
  assert(!metadata.error);
  let images = 0;
  for (const old of originals.filter((x) => x.type === "image")) {
    const meta = metadata.data.find((x) => x.file_id === old.fileId);
    assert(meta);
    const object = await sb.storage
      .from("quadros-imagens")
      .download(legacy.proprietario_id + "/" + legacy.id + "/" + meta.sha256);
    assert(!object.error);
    assert.deepEqual(
      Buffer.from(file.files[old.fileId].dataURL.split(",")[1], "base64"),
      Buffer.from(await object.data.arrayBuffer()),
    );
    images++;
  }
  assert(images > 0);
  mkdirSync("outputs/performance", { recursive: true });
  writeFileSync(
    "outputs/performance/legacy-mixed-cloud-" +
      (url.startsWith("http:") ? "local" : "production") +
      ".json",
    JSON.stringify(
      {
        status: "passed",
        url,
        legacyCreatedAt: legacy.criado_em,
        saves,
        types: [...new Set(originals.map((x) => x.type))],
        images,
        checks: [
          "Actual mixed 0.18.1 fictitious scene remains unchanged on open",
          "Element order, text, dimensions, colors and points preserved",
          "Private image bytes exported intact",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS mixed legacy cloud scene: geometry/text/images unchanged; zero saves",
  );
} finally {
  await browser.close();
}
