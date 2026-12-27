import { expect, it } from "vitest";
import { boundsOf, refine, settle } from "./cut";

it("ajusta o contorno torto à cor do objeto", () => {
  const [width, height] = [120, 90];
  const data = new Uint8ClampedArray(width * height * 4);
  const real = new Uint8Array(width * height);
  const rough = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      real[at] = +(x >= 40 && x < 80 && y >= 30 && y < 65);
      // O contorno da IA vem deslocado.
      rough[at] = +(x >= 43 && x < 83 && y >= 28 && y < 63);
      data.set(real[at] ? [200, 60, 50, 255] : [230, 230, 220, 255], at * 4);
    }
  const wrong = (mask: Uint8Array) =>
    mask.reduce((sum, value, at) => sum + Math.abs(value - real[at]), 0);
  const fixed = refine(data, width, height, rough, 5);
  expect(wrong(rough)).toBeGreaterThan(300);
  expect(wrong(fixed)).toBeLessThan(30);
  expect(boundsOf(fixed, width, height)).toEqual({
    x: 40,
    y: 30,
    width: 40,
    height: 35,
  });
  expect(boundsOf(new Uint8Array(12), 4, 3)).toBeNull();
});

it("fecha o buraco seguindo o degradê em volta", () => {
  const [width, height] = [60, 40];
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const hole = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      hole[at] = +(x > 15 && x < 45 && y > 8 && y < 30);
      data.fill(hole[at] ? 0 : 40 + y * 4, at * 4, at * 4 + 3);
    }
  settle(data, width, height, hole);
  for (const y of [12, 20, 27])
    expect(Math.abs(data[(y * width + 30) * 4] - (40 + y * 4))).toBeLessThan(3);
});
