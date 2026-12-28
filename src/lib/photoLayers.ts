import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
} from "@excalidraw/excalidraw";
import type {
  ExcalidrawElement,
  ExcalidrawImageElement,
} from "@excalidraw/excalidraw/element/types";
import type {
  BinaryFileData,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import type { Cut } from "./ai";
import { boundsOf, grow, refine, settle } from "./cut";

/** A photo of the person, not one of our icons. */
export const isPhoto = (
  element: ExcalidrawElement | undefined,
): element is ExcalidrawImageElement =>
  element?.type === "image" &&
  !element.isDeleted &&
  !!element.fileId &&
  !/^(icone|rosto|ia|arte)-/.test(element.fileId);
export const layerOf = (
  element: ExcalidrawElement,
): { foto: string; camada: string } | null =>
  typeof element.customData?.camada === "string" &&
  typeof element.customData.foto === "string"
    ? { foto: element.customData.foto, camada: element.customData.camada }
    : null;

const sheet = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return {
    canvas,
    pen: canvas.getContext("2d", { willReadFrequently: true })!,
  };
};
/** The photo as it looks on the board: cropped and mirrored. */
async function open(
  api: ExcalidrawImperativeAPI,
  photo: ExcalidrawImageElement,
  limit: number,
) {
  const file = api.getFiles()[photo.fileId!];
  if (!file) throw new Error("A foto ainda está carregando. Tente de novo.");
  const image = new Image();
  image.src = file.dataURL;
  await image.decode().catch(() => {
    throw new Error("Esta imagem não abre.");
  });
  const crop = photo.crop ?? {
    x: 0,
    y: 0,
    width: image.naturalWidth || photo.width,
    height: image.naturalHeight || photo.height,
  };
  const scale = Math.min(1, limit / Math.max(crop.width, crop.height));
  const { canvas, pen } = sheet(crop.width * scale, crop.height * scale);
  pen.translate(
    photo.scale[0] < 0 ? canvas.width : 0,
    photo.scale[1] < 0 ? canvas.height : 0,
  );
  pen.scale(...photo.scale);
  pen.drawImage(
    image,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return { canvas, pen };
}
export async function photoJpeg(
  api: ExcalidrawImperativeAPI,
  photo: ExcalidrawImageElement,
) {
  const { canvas, pen } = await open(api, photo, 1400);
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.globalCompositeOperation = "destination-over";
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
}

/** Fills the holes with the colors around them, from far to near. */
function heal(source: HTMLCanvasElement) {
  const steps = [source];
  while (Math.max(steps.at(-1)!.width, steps.at(-1)!.height) > 2) {
    const last = steps.at(-1)!;
    const { canvas, pen } = sheet(last.width / 2, last.height / 2);
    pen.drawImage(last, 0, 0, canvas.width, canvas.height);
    steps.push(canvas);
  }
  const small = Math.min(1, 320 / Math.max(source.width, source.height));
  const { canvas, pen } = sheet(source.width * small, source.height * small);
  pen.imageSmoothingQuality = "high";
  // Twice over, so what is half transparent at each size ends up solid.
  for (const step of steps.reverse())
    for (let time = 0; time < (step === source ? 1 : 3); time++)
      pen.drawImage(step, 0, 0, canvas.width, canvas.height);
  const known = sheet(canvas.width, canvas.height);
  known.pen.drawImage(source, 0, 0, canvas.width, canvas.height);
  const area = [0, 0, canvas.width, canvas.height] as const;
  const alpha = known.pen.getImageData(...area).data;
  const pixels = pen.getImageData(...area);
  const hole = Uint8Array.from(
    { length: canvas.width * canvas.height },
    (_, at) => +(alpha[at * 4 + 3] < 250),
  );
  settle(pixels.data, canvas.width, canvas.height, hole);
  pen.putImageData(pixels, 0, 0);
  const full = sheet(source.width, source.height);
  full.pen.imageSmoothingQuality = "high";
  full.pen.drawImage(canvas, 0, 0, source.width, source.height);
  full.pen.drawImage(source, 0, 0);
  return full.canvas;
}

/** Each object becomes a picture of its own; the wall behind closes. */
export async function cutPhoto(
  api: ExcalidrawImperativeAPI,
  photo: ExcalidrawImageElement,
  objects: Cut["objetos"],
): Promise<{ elements: ExcalidrawElement[]; files: BinaryFileData[] }> {
  const { canvas, pen } = await open(api, photo, 1800);
  const { width, height } = canvas;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  const { data } = pen.getImageData(0, 0, width, height);
  // From front to back: what is in front owns the pixel.
  const taken = new Uint8Array(width * height);
  const layers = objects.map(({ nome, contorno }) => {
    const shape = sheet(width, height);
    shape.pen.beginPath();
    contorno.forEach(([x, y]) => shape.pen.lineTo(x * width, y * height));
    shape.pen.fill();
    const alpha = shape.pen.getImageData(0, 0, width, height).data;
    const whole = refine(
      data,
      width,
      height,
      Uint8Array.from(taken, (_, at) => +(alpha[at * 4 + 3] > 127)),
    );
    const visible = whole.map((value, at) => +(value && !taken[at]));
    whole.forEach((value, at) => {
      if (value) taken[at] = 1;
    });
    return { nome, whole, visible, box: boundsOf(whole, width, height) };
  });
  const foto = crypto.randomUUID();
  const files: BinaryFileData[] = [];
  const skeletons: Record<string, unknown>[] = [];
  const scale = photo.width / width;
  const middle = {
    x: photo.x + photo.width / 2,
    y: photo.y + photo.height / 2,
  };
  const paint = (mask: Uint8Array) => {
    const { canvas: piece, pen: ink } = sheet(width, height);
    const pixels = new ImageData(new Uint8ClampedArray(data), width, height);
    mask.forEach((value, at) => {
      if (!value) pixels.data[at * 4 + 3] = 0;
    });
    ink.putImageData(pixels, 0, 0);
    return piece;
  };
  const add = (
    source: HTMLCanvasElement,
    box: { x: number; y: number; width: number; height: number },
    camada: string,
    locked: boolean,
  ) => {
    const { canvas: cut, pen: ink } = sheet(box.width, box.height);
    ink.drawImage(source, -box.x, -box.y);
    const id = crypto.randomUUID() as string as BinaryFileData["id"];
    const dataURL = cut.toDataURL(
      "image/webp",
      0.9,
    ) as BinaryFileData["dataURL"];
    files.push({
      id,
      dataURL,
      // Browsers without WebP hand back a PNG.
      mimeType: dataURL.startsWith("data:image/webp")
        ? "image/webp"
        : "image/png",
      created: Date.now(),
    });
    const size = { width: box.width * scale, height: box.height * scale };
    // Around the middle of the photo, in case it is tilted.
    const dx = photo.x + box.x * scale + size.width / 2 - middle.x;
    const dy = photo.y + box.y * scale + size.height / 2 - middle.y;
    const [sin, cos] = [Math.sin(photo.angle), Math.cos(photo.angle)];
    skeletons.push({
      type: "image",
      fileId: id,
      status: "saved",
      x: middle.x + dx * cos - dy * sin - size.width / 2,
      y: middle.y + dx * sin + dy * cos - size.height / 2,
      ...size,
      angle: photo.angle,
      locked,
      customData: { foto, camada },
    });
  };
  // A little more than the objects, so no rim of them stays on the wall.
  const rim = Math.max(3, Math.round(Math.max(width, height) / 300));
  const back = paint(grow(taken, width, height, rim).map((value) => 1 - value));
  add(heal(back), { x: 0, y: 0, width, height }, "Fundo", true);
  for (const { nome, whole, visible, box } of layers.toReversed()) {
    if (!box) continue;
    // What someone in front was covering is guessed from the object itself.
    const full = heal(paint(visible));
    const ink = full.getContext("2d")!;
    const shape = sheet(width, height);
    const alpha = new ImageData(width, height);
    whole.forEach((value, at) => {
      alpha.data[at * 4 + 3] = value * 255;
    });
    shape.pen.putImageData(alpha, 0, 0);
    ink.globalCompositeOperation = "destination-in";
    // A hair of blur, so the edge does not look cut with scissors.
    ink.filter = "blur(0.7px)";
    ink.drawImage(shape.canvas, 0, 0);
    add(full, box, nome, false);
  }
  return {
    elements: convertToExcalidrawElements(
      skeletons as Parameters<typeof convertToExcalidrawElements>[0],
    ) as ExcalidrawElement[],
    files,
  };
}

/** The layers take the place of the photo, as one undoable step. */
export async function applyCut(api: ExcalidrawImperativeAPI, cut: Cut) {
  const scene = api.getSceneElementsIncludingDeleted();
  const photo = scene.find((element) => element.id === cut.foto);
  if (!isPhoto(photo)) throw new Error("A foto saiu do quadro.");
  const { elements, files } = await cutPhoto(api, photo, cut.objetos);
  api.addFiles(files);
  api.updateScene({
    elements: api.getSceneElementsIncludingDeleted().flatMap((element) =>
      element.id === photo.id
        ? ([
            {
              ...element,
              isDeleted: true,
              version: element.version + 1,
              versionNonce: Math.floor(Math.random() * 2 ** 31),
              updated: Date.now(),
            },
            ...elements.map((made) => ({ ...made, index: null })),
          ] as ExcalidrawElement[])
        : [element],
    ) as Parameters<typeof api.updateScene>[0]["elements"],
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}
