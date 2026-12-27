import { expect, it } from "vitest";
import { isOutdated } from "./update";

const page = (name: string) =>
  `<script type="module" src="/assets/${name}.js"></script>`;

it("avisa só quando a página publicada usa outro arquivo", () => {
  const running = "https://usedrawly.vercel.app/assets/main-AAA_1.js";
  expect(isOutdated(running, page("main-AAA_1"))).toBe(false);
  expect(isOutdated(running, page("main-B-2"))).toBe(true);
  expect(isOutdated(running, "<h1>Entre no Wi-Fi</h1>")).toBe(false);
  expect(isOutdated("/src/main.tsx", page("main-B-2"))).toBe(false);
});
