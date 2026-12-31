import { describe, expect, it } from "vitest";
import { outline } from "./laser";

describe("rastro do laser", () => {
  it("só desenha quando há o bastante para uma forma", () => {
    expect(outline([])).toBe("");
    expect(
      outline([
        [0, 0],
        [1, 1],
        [2, 2],
      ]),
    ).toBe("");
  });
  it("fecha a forma passando pelo meio dos pontos", () => {
    expect(
      outline([
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ]),
    ).toBe("M0.00,0.00 Q10.00,0.00 10.00,5.00 T5.00,10.00 Z");
  });
});
