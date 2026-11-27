import type { BinaryFileData } from "@excalidraw/excalidraw/types";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export async function fileToBlob(file: BinaryFileData): Promise<Blob> {
  if (!file.dataURL.startsWith("data:image/"))
    throw new Error("Somente imagens incorporadas são aceitas.");
  const blob = await fetch(file.dataURL).then((response) => response.blob());
  if (blob.size > MAX_IMAGE_BYTES)
    throw new Error("Uma imagem excede o limite de 10 MiB.");
  if (!blob.size) throw new Error("Foi encontrada uma imagem vazia.");
  return blob;
}
export async function sha256(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    await blob.arrayBuffer(),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
export function blobToDataURL(blob: Blob): Promise<BinaryFileData["dataURL"]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as BinaryFileData["dataURL"]);
    reader.onerror = () =>
      reject(new Error("Não foi possível recuperar uma imagem."));
    reader.readAsDataURL(blob);
  });
}
