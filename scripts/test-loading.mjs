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

const names = readdirSync("dist/assets").filter(
  (n) =>
    n.endsWith(".js") &&
    readFileSync("dist/assets/" + n, "utf8").includes("excalidraw-wysiwyg"),
);
assert(names.length > 0, "Build must include native editor text surface");
const browser = await chromium.launch({ headless: true, channel: "chrome" });
const c = await browser.newContext({ storageState });
const p = await c.newPage();
try {
  await p.goto(url);
  await p.getByRole("heading", { name: "Todos os quadros", exact: true }).waitFor();
  await p.waitForTimeout(1500);
  const resources = await p.evaluate(() =>
    performance.getEntriesByType("resource").map((r) => ({
      name: new URL(r.name).pathname,
      encoded: r.encodedBodySize,
      transfer: r.transferSize,
    })),
  );
  assert(
    !resources.some((r) => names.some((n) => r.name.endsWith("/" + n))),
    "Editor chunk loaded on dashboard",
  );
  assert(
    !resources.some(
      (r) =>
        r.name.includes("/excalidraw-assets/fonts/") &&
        !r.name.includes("/Assistant/"),
    ),
    "Drawing-only fonts loaded on dashboard",
  );
  mkdirSync("outputs/performance", { recursive: true });
  writeFileSync(
    "outputs/performance/loading-" +
      (url.startsWith("http:") ? "local" : "production") +
      ".json",
    JSON.stringify(
      {
        status: "passed",
        url,
        editorChunks: names,
        resources,
        checks: [
          "Editor JavaScript not fetched on dashboard",
          "Only shared Assistant UI fonts loaded on dashboard",
        ],
      },
      null,
      2,
    ),
  );
  console.log("PASS dashboard skips editor JavaScript and drawing-only fonts");
} finally {
  await browser.close();
}
