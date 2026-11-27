import { describe, expect, it } from "vitest";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFileData } from "@excalidraw/excalidraw/types";
import { emptyScene, type Snapshot } from "./model";
import { MAX_SCENE_BYTES, validateSnapshot } from "./validation";

describe("cloud scene integrity", () => {
  it("refuses to save an image element when its bytes are unavailable", () => {
    const snapshot: Snapshot = {
      scene: {
        ...emptyScene(),
        elements: [
          {
            type: "image",
            fileId: "missing",
            isDeleted: false,
          } as unknown as ExcalidrawElement,
        ],
      },
      files: {},
    };
    expect(() => validateSnapshot(snapshot)).toThrow("não está disponível");
  });
  it("allows an image reference when its file is available", () => {
    const snapshot: Snapshot = {
      scene: {
        ...emptyScene(),
        elements: [
          {
            type: "image",
            fileId: "available",
            isDeleted: false,
          } as unknown as ExcalidrawElement,
        ],
      },
      files: {
        available: {
          id: "available",
          dataURL: "data:image/png;base64,AQ==",
          mimeType: "image/png",
          created: 0,
        } as BinaryFileData,
      },
    };
    expect(() => validateSnapshot(snapshot)).not.toThrow();
  });
  it("enforces the serialized scene size limit before upload", () => {
    const snapshot: Snapshot = {
      scene: { ...emptyScene(), source: "x".repeat(MAX_SCENE_BYTES + 1) },
      files: {},
    };
    expect(() => validateSnapshot(snapshot)).toThrow("5 MiB");
  });
});
