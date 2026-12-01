import { describe, expect, it } from "vitest";
import { fingerprint } from "./fingerprint";
import type { Snapshot } from "./model";

const snapshot = (scene: unknown) => ({ scene, files: {} }) as Snapshot;

describe("JSONB scene comparison", () => {
  it("ignores a restored freehand pointer marker while preserving stroke points", () => {
    const saved = snapshot({
      elements: [
        {
          type: "freedraw",
          points: [
            [0, 0],
            [12, 30],
          ],
          lastCommittedPoint: [12, 30],
        },
      ],
    });
    const restored = snapshot({
      elements: [
        {
          type: "freedraw",
          points: [
            [0, 0],
            [12, 30],
          ],
          lastCommittedPoint: null,
        },
      ],
    });
    const edited = snapshot({
      elements: [
        {
          type: "freedraw",
          points: [
            [0, 0],
            [15, 30],
          ],
          lastCommittedPoint: null,
        },
      ],
    });
    expect(fingerprint(saved)).toBe(fingerprint(restored));
    expect(fingerprint(saved)).not.toBe(fingerprint(edited));
  });
  it("does not treat server object-key ordering as an edit", () => {
    const exported = snapshot({
      type: "excalidraw",
      appState: { viewBackgroundColor: "#fff", gridSize: 20 },
      elements: [{ id: "a", x: 10, y: 30 }],
    });
    const database = snapshot({
      elements: [{ y: 30, x: 10, id: "a" }],
      appState: { gridSize: 20, viewBackgroundColor: "#fff" },
      type: "excalidraw",
    });
    expect(fingerprint(exported)).toBe(fingerprint(database));
  });

  it("still detects edits and changes to drawing-layer order", () => {
    const original = snapshot({ elements: [{ id: "a", x: 10 }, { id: "b" }] });
    const edited = snapshot({ elements: [{ id: "a", x: 11 }, { id: "b" }] });
    const reordered = snapshot({ elements: [{ id: "b" }, { id: "a", x: 10 }] });
    expect(fingerprint(original)).not.toBe(fingerprint(edited));
    expect(fingerprint(original)).not.toBe(fingerprint(reordered));
  });

  it("treats restored empty bindings as unchanged, while detecting new bindings", () => {
    const saved = snapshot({ elements: [{ id: "a", boundElements: null }] });
    const restored = snapshot({ elements: [{ id: "a", boundElements: [] }] });
    const linked = snapshot({
      elements: [{ id: "a", boundElements: [{ id: "b", type: "arrow" }] }],
    });
    expect(fingerprint(saved)).toBe(fingerprint(restored));
    expect(fingerprint(saved)).not.toBe(fingerprint(linked));
  });
});
