import { test } from "node:test";
import assert from "node:assert/strict";
import { textEditorPlacement } from "./editor-text-placement.mjs";
const base = {
  x: 100,
  y: 200,
  width: 98.46,
  height: 25,
  boxWidth: 98.46,
  editorHeight: 26.25,
  wraps: false,
  align: "left",
  angle: 0,
  zoom: 0.8,
};
test("growing text stays at the same top-left anchor for different widths and zooms", () => {
  for (const zoom of [0.5, 0.8, 1, 1.3, 2])
    for (const width of [9.13, 98.46, 365.25]) {
      const p = textEditorPlacement({ ...base, zoom, width, boxWidth: width });
      assert.equal(p.width, `${Math.ceil(width) + 2}px`);
      assert.equal(p.left, "0px");
      assert.equal(p.transformOrigin, "0 0");
      assert.ok(p.transform.startsWith("translate(100px, 200px)"));
    }
});
test("wrapping text retains exact width and centered text retains its alignment anchor", () => {
  const p = textEditorPlacement({ ...base, wraps: true, align: "center" });
  assert.equal(p.width, "98.46px");
  assert.ok(p.transform.endsWith("translate(-49.23px, 0px)"));
  assert.ok(
    Math.abs(Number(p.transform.match(/translate\(([^p]+)/)[1]) - 139.384) <
      1e-9,
  );
});
test("rotation retains the same alignment anchor in canvas coordinates", () => {
  const p = textEditorPlacement({
    ...base,
    angle: Math.PI / 2,
    zoom: 1,
    width: 100,
    height: 20,
    boxWidth: 100,
    align: "left",
  });
  assert.ok(p.transform.startsWith("translate(160px, 160px) rotate(90deg)"));
});
