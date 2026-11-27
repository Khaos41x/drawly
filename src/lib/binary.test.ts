import { describe, expect, it } from "vitest";
import type { BinaryFileData } from "@excalidraw/excalidraw/types";
import { fileToBlob, MAX_IMAGE_BYTES, sha256 } from "./binary";

const file = (dataURL: string): BinaryFileData => ({
  id: "fixture" as BinaryFileData["id"],
  mimeType: "image/png",
  created: 0,
  dataURL: dataURL as BinaryFileData["dataURL"],
});
describe("private image persistence", () => {
  it("hashes bytes using the standard SHA-256 vector", async () => {
    expect(await sha256(new Blob(["abc"]))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
  it("preserves the bytes of an embedded image", async () => {
    const blob = await fileToBlob(file("data:image/png;base64,AQIDBA=="));
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([1, 2, 3, 4]);
  });
  it("rejects remote image URLs, preventing arbitrary fetches during save", async () => {
    await expect(
      fileToBlob(file("https://example.com/private.png")),
    ).rejects.toThrow("incorporadas");
  });
  it("rejects empty images", async () => {
    await expect(fileToBlob(file("data:image/png;base64,"))).rejects.toThrow(
      "vazia",
    );
  });
  it("enforces the 10 MiB image limit", async () => {
    const data = btoa("a".repeat(MAX_IMAGE_BYTES + 1));
    await expect(
      fileToBlob(file(`data:image/png;base64,${data}`)),
    ).rejects.toThrow("10 MiB");
  });
});
