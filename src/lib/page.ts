import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFileData, BinaryFiles } from "@excalidraw/excalidraw/types";
import { CloudError, documentImageUrl, loadBoard, rpc } from "./cloud";
import type { Blocks } from "./document";
import { withParts } from "./excerpt";
import { kanbanOf, type Column } from "./kanban";
import { readHref } from "./mentions";
import type { Board } from "./model";
import { client } from "./supabase";

export const pageShows = {
  os_dois: "Documento e quadro",
  documento: "Só o documento",
  quadro: "Só o quadro",
};
export type PageShows = keyof typeof pageShows;
export type PageLink = {
  codigo: string;
  mostra: PageShows;
  publicado_em: string;
};
export type PageKanban = {
  titulo: string;
  colunas: {
    nome: string;
    cartoes: { titulo: string; prazo?: string; cor?: string }[];
  }[];
};
type Pieces = { elementos: ExcalidrawElement[]; arquivos: BinaryFiles };
export type PageContent = {
  blocos: Blocks;
  elementos: ExcalidrawElement[];
  fundo: string;
  arquivos: BinaryFiles;
  /** Address in the document → the picture itself. */
  imagens: Record<string, string>;
  kanbans: Record<string, PageKanban>;
  /** Block → the part of another board it shows. */
  trechos?: Record<string, Pieces>;
};
export type Page = {
  titulo: string;
  autor: string;
  autor_id: string;
  rosto: string | null;
  mostra: PageShows;
  conteudo: PageContent;
  publicado_em: string;
};

export const pageCode = () =>
  /^\/v\/([0-9a-f]{32})\/?$/.exec(location.pathname)?.[1];
export const pageAddress = (link: PageLink) =>
  `${location.origin}/v/${link.codigo}`;
export const pageOf = (board: string) =>
  rpc<PageLink | null>("drawly_pagina_do_quadro", { p_quadro: board });
/** Whether the document has anything besides empty lines. */
export async function whatIsWritten(board: string) {
  const { data, error } = await client()
    .from("documentos")
    .select("blocos")
    .eq("quadro_id", board)
    .maybeSingle();
  if (error) throw new CloudError(error);
  return hasText((data?.blocos ?? []) as Blocks);
}
export const closePage = (board: string) =>
  rpc<void>("drawly_pagina_desligar", { p_quadro: board });
export const readPage = (code: string) =>
  rpc<Page | null>("drawly_pagina_ler", { p_codigo: code });

/** Only addresses that open a page: never a script. */
export const safeHref = (href: unknown) =>
  typeof href === "string" && /^(https?:|mailto:)/i.test(href.trim())
    ? href.trim()
    : undefined;

/**
 * What leaves with the document: the text and its look. People and other
 * boards stay as words, without the address that has their id.
 */
export function cleanBlocks(blocks: unknown): Blocks {
  const clean = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(clean);
    if (!value || typeof value !== "object") return value;
    const item = value as Record<string, unknown>;
    if (item.type === "link" && "href" in item) {
      const href = safeHref(item.href);
      const own = readHref(String(item.href));
      return {
        type: "link",
        content: clean(item.content),
        ...(own?.person ? { pessoa: true } : !own && href ? { href } : {}),
      };
    }
    return Object.fromEntries(
      Object.entries(item).map(([key, part]) => [key, clean(part)]),
    );
  };
  return clean(blocks) as Blocks;
}
export function cleanElements(
  elements: readonly ExcalidrawElement[],
): ExcalidrawElement[] {
  return elements
    .filter((element) => !element.isDeleted)
    .map((element) => ({
      ...element,
      customData: undefined,
      link: kanbanOf(element)
        ? element.link
        : element.link && !readHref(element.link)
          ? (safeHref(element.link) ?? null)
          : null,
    }));
}
export const cleanKanban = (kanban: {
  titulo: string;
  conteudo: { colunas: Column[] };
}): PageKanban => ({
  titulo: kanban.titulo,
  colunas: kanban.conteudo.colunas.map((column) => ({
    nome: column.nome,
    cartoes: column.cartoes.map(({ titulo, prazo, cor }) => ({
      titulo,
      ...(prazo && { prazo }),
      ...(cor && { cor }),
    })),
  })),
});

export const hasText = (blocks: Blocks): boolean =>
  blocks.some(
    (block) =>
      !Array.isArray(block.content) ||
      block.content.length > 0 ||
      hasText((block.children ?? []) as Blocks),
  );
const every = (blocks: Blocks): Blocks =>
  blocks.flatMap((block) => [
    block,
    ...every((block.children ?? []) as Blocks),
  ]);
const prop = (block: Blocks[number], name: string) =>
  String((block.props as Record<string, unknown> | undefined)?.[name] ?? "");

/** At most 1600 px, so the page opens fast; the board keeps the original. */
async function lighter(address: string): Promise<string> {
  const picture = new Image();
  picture.crossOrigin = "anonymous";
  picture.src = address;
  await picture.decode();
  const scale = Math.min(
    1,
    1600 / Math.max(picture.naturalWidth, picture.naturalHeight, 1),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
  canvas
    .getContext("2d")!
    .drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", 0.85);
}

async function picturesOf(
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
): Promise<BinaryFiles> {
  const used = new Set(
    elements.flatMap((element) =>
      element.type === "image" && element.fileId ? [element.fileId] : [],
    ),
  );
  const pictures = await Promise.all(
    Object.values(files)
      .filter((file) => used.has(file.id))
      .map(async (file): Promise<BinaryFileData> => ({
        id: file.id,
        created: file.created,
        mimeType: "image/webp" as BinaryFileData["mimeType"],
        dataURL: (await lighter(file.dataURL)) as BinaryFileData["dataURL"],
      })),
  );
  return Object.fromEntries(pictures.map((file) => [file.id, file]));
}

async function contentOf(
  board: Board,
  shows: PageShows,
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
  background: string,
): Promise<PageContent> {
  const saved =
    shows === "quadro"
      ? null
      : await client()
          .from("documentos")
          .select("blocos")
          .eq("quadro_id", board.id)
          .maybeSingle();
  if (saved?.error) throw new CloudError(saved.error);
  const written = (saved?.data?.blocos ?? []) as Blocks;
  const blocks = cleanBlocks(hasText(written) ? written : []);
  const all = every(blocks);
  const pieces = cleanElements(elements);
  // Without the board, only what the document shows of it leaves.
  const excerpts = all.filter(
    (block) => block.type === "trecho" && !prop(block, "quadro"),
  );
  const outside = await Promise.all(
    all
      .filter((block) => block.type === "trecho" && prop(block, "quadro"))
      .map(async (block): Promise<[string, Pieces]> => {
        const empty: Pieces = { elementos: [], arquivos: {} };
        const id = String(block.id);
        const other = await loadBoard(prop(block, "quadro")).catch(() => null);
        if (!other) return [id, empty];
        const { scene, files } = other.snapshot;
        const ids = prop(block, "pecas").split(",").filter(Boolean);
        const every = cleanElements(scene.elements);
        const elementos = ids.length ? withParts(every, new Set(ids)) : every;
        return [
          id,
          { elementos, arquivos: await picturesOf(elementos, files) },
        ];
      }),
  );
  // The address of the other board stays here.
  for (const block of all)
    if (block.type === "trecho")
      Object.assign(block.props ?? {}, { quadro: "" });
  const wanted = new Set(
    excerpts.flatMap((block) => prop(block, "pecas").split(",")),
  );
  const whole =
    shows !== "documento" || excerpts.some((block) => !prop(block, "pecas"));
  const shown = whole ? pieces : withParts(pieces, wanted);

  const kanbans = [
    ...new Set([
      ...shown.map(kanbanOf),
      ...all
        .filter((block) => block.type === "kanban")
        .map((block) => prop(block, "kanban")),
    ]),
  ].filter(Boolean);
  const read = kanbans.length
    ? await client()
        .from("kanbans")
        .select("id,titulo,conteudo")
        .in("id", kanbans)
    : null;
  if (read?.error) throw new CloudError(read.error);

  const images = [
    ...new Set(
      all
        .filter((block) => block.type === "image")
        .map((block) => prop(block, "url")),
    ),
  ].filter(Boolean);
  const inDocument = await Promise.all(
    images.map(async (address) => {
      const own = await documentImageUrl(board, address);
      return [
        address,
        // A picture from another site may not let itself be copied.
        await lighter(own).catch(() => safeHref(address) ?? ""),
      ] as const;
    }),
  );
  return {
    blocos: blocks,
    elementos: shown,
    fundo: background,
    arquivos: await picturesOf(shown, files),
    trechos: Object.fromEntries(outside),
    imagens: Object.fromEntries(inDocument),
    kanbans: Object.fromEntries(
      (read?.data ?? []).map((item) => [
        item.id,
        cleanKanban(item as Parameters<typeof cleanKanban>[0]),
      ]),
    ),
  };
}

const LIMIT = 11 * 1024 * 1024;
/** Copies the board as it is now; the link stays the same. */
export async function publishPage(id: string, shows: PageShows) {
  const { board, snapshot } = await loadBoard(id);
  const content = await contentOf(
    board,
    shows,
    snapshot.scene.elements,
    snapshot.files,
    snapshot.scene.appState?.viewBackgroundColor ?? "#ffffff",
  );
  if (!content.blocos.length && !content.elementos.length)
    throw new Error("Ainda não há nada para mostrar neste link.");
  if (new Blob([JSON.stringify(content)]).size > LIMIT)
    throw new Error(
      "As imagens deste quadro são grandes demais para um link. Mostre só o documento ou tire algumas fotos.",
    );
  return rpc<PageLink>("drawly_pagina_publicar", {
    p_quadro: id,
    p_mostra: shows,
    p_conteudo: content,
  });
}
