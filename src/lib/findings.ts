import {
  convertToExcalidrawElements,
  FONT_FAMILY,
} from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { Proposal } from "./ai";
import { mergeProposal, proposalOf } from "./aiScene";
import type { Box } from "./diagram";
import { freeSpot, measure } from "./diagramScene";
import type { Finding } from "./github";
import { iconFor } from "./icons";
import { boxOf, named, piecesOf } from "./pieces";

const apart = (a: Box, b: Box) =>
  a.x > b.x + b.width + 24 ||
  b.x > a.x + a.width + 24 ||
  a.y > b.y + b.height + 24 ||
  b.y > a.y + a.height + 24;

/** Each service gets a box beside who uses it, on a free spot, and an arrow. */
export async function proposalOfFindings(
  findings: Finding[],
  current: readonly ExcalidrawElement[],
): Promise<Proposal> {
  let scene = [...current];
  const base = new Map(current.map((element) => [element.id, element]));
  for (const finding of findings) {
    const pieces = piecesOf(scene);
    const user = finding.users
      .map((name) =>
        named(pieces, (piece) => piece.name, name.replace(/[-_/@]/g, " ")),
      )
      .find(Boolean);
    const icon = iconFor(finding.name);
    const size = {
      width: Math.max(150, measure(finding.name, 400, 20).width + 90),
      height: 66,
    };
    const spots = user
      ? [
          [1, 0],
          [1, -1],
          [1, 1],
          [0, 1],
          [0, -1],
          [-1, 0],
          [2, 0],
          [2, -1],
          [2, 1],
          [0, 2],
          [0, -2],
        ].map(([x, y]) => ({
          x:
            user.box.x +
            x * (x > 0 ? user.box.width + 110 : size.width + 110) +
            (x > 1 ? size.width - user.box.width : 0),
          y: user.box.y + y * 130 + 8,
          ...size,
        }))
      : [];
    const place = spots.find((spot) =>
      pieces.every((piece) => apart(spot, piece.box)),
    ) ?? { ...freeSpot(scene), ...size };
    const group = crypto.randomUUID();
    const made = convertToExcalidrawElements([
      {
        type: "rectangle",
        ...place,
        strokeWidth: 2,
        roundness: { type: 3 },
        groupIds: [group],
        label: {
          text: finding.name,
          fontSize: 20,
          fontFamily: FONT_FAMILY.Excalifont,
          groupIds: [group],
        },
      } as never,
      ...(icon
        ? [
            {
              type: "image",
              fileId: `icone-${icon.id}`,
              status: "saved",
              x: place.x + 14,
              y: place.y + place.height / 2 - 12,
              width: 24,
              height: 24,
              groupIds: [group],
            } as never,
          ]
        : []),
    ]) as ExcalidrawElement[];
    scene = [...scene, ...made];
    if (!user) continue;
    const link = await proposalOf(
      {
        kind: "ligar",
        to: {
          id: made[0].id,
          ids: made.map((element) => element.id),
          box: boxOf(made),
          name: finding.name,
          about: "",
          links: [],
        },
      },
      user,
      scene,
    );
    const changed = new Map(
      mergeProposal(scene, link).map((element) => [element.id, element]),
    );
    scene = [
      ...scene.map((element) => {
        const next = changed.get(element.id);
        changed.delete(element.id);
        return next ?? element;
      }),
      ...changed.values(),
    ];
  }
  return {
    adicionar: scene.filter((element) => !base.has(element.id)),
    mudar: scene
      .filter(
        (element) => base.has(element.id) && base.get(element.id) !== element,
      )
      .map((elemento) => ({ antes: base.get(elemento.id)!, elemento })),
    apagar: [],
    kanban: [],
    kanbans: [],
    documento: "",
  };
}
