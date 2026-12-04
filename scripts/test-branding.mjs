import { chromium, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const url = process.env.CLOUD_TEST_APP_URL || "https://drawly-agu.pages.dev";
assert(
  [
    "http://127.0.0.1:5182",
    "https://drawly-agu.pages.dev",
    "https://excalidraw-cloud-7ya.pages.dev",
  ].includes(url),
);
const dir = `outputs/branding-${url.startsWith("http://") ? "local" : new URL(url).hostname.startsWith("drawly") ? "drawly" : "legacy"}`;
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: "chrome" });
const context = await browser.newContext({ reducedMotion: "reduce" });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const checks = [];
try {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 1000 });
    for (const theme of ["light", "dark"]) {
      await page.addInitScript(
        (value) => localStorage.setItem("cloud-theme", value),
        theme,
      );
      await page.goto(url);
      await expect(
        page.getByRole("button", { name: "Continuar com GitHub", exact: true }),
      ).toBeVisible();
      await expect(page).toHaveTitle("Drawly");
      await expect(page.getByAltText("Drawly", { exact: true })).toBeVisible();
      await page
        .locator("img")
        .evaluateAll((images) =>
          Promise.all(images.map((image) => image.decode())),
        );
      const images = await page.locator("img").evaluateAll((images) =>
        images.map((image) => ({
          complete: image.complete,
          width: image.naturalWidth,
        })),
      );
      assert(images.every((image) => image.complete && image.width > 0));
      assert(
        !(await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )),
      );
      assert(
        !/Excalidraw Cloud|Excalidraw Clone/i.test(
          await page.locator("body").innerText(),
        ),
      );
      await page.screenshot({
        path: `${dir}/login-${width}-${theme}.png`,
        fullPage: true,
      });
      checks.push(
        `${width}/${theme}: brand, images, title and no horizontal overflow`,
      );
    }
  }
  const manifest = await (
    await context.request.get(url + "/site.webmanifest")
  ).json();
  assert.equal(manifest.name, "Drawly");
  for (const icon of manifest.icons)
    assert.equal((await context.request.get(url + icon.src)).status(), 200);
  const requestPromise = page.waitForRequest((request) =>
    request.url().includes("/auth/v1/authorize?"),
  );
  await page.route("**/auth/v1/authorize?*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: "OAuth redirect intercepted for test",
    }),
  );
  await page
    .getByRole("button", { name: "Continuar com GitHub", exact: true })
    .click();
  const destination = new URL((await requestPromise).url());
  assert.equal(destination.searchParams.get("provider"), "github");
  assert.equal(destination.searchParams.get("redirect_to"), url + "/");
  checks.push(
    "Manifest/icon resources and correct outgoing OAuth destination (intercepted; not human OAuth)",
  );
  assert.deepEqual(errors, []);
  writeFileSync(
    `${dir}/report.json`,
    JSON.stringify(
      {
        status: "passed",
        url,
        checkedAt: new Date().toISOString(),
        checks,
        pageErrors: errors,
      },
      null,
      2,
    ),
  );
  console.log(
    "Drawly identity: login, themes, mobile, assets, metadata and outgoing OAuth passed.",
  );
} finally {
  await browser.close();
}
