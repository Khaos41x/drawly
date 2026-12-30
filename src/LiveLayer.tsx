import { MousePointer2 } from "lucide-react";
import { AI_NAME, type Sketch } from "./lib/ai";
import { useStudio } from "./studioContext";
import { useView } from "./useView";
import type { Hand } from "./useLive";

/** Otto's hand on the board: his cursor, and what he is about to draw. */
export function LiveLayer({ hand }: { hand: Hand | null }) {
  const { api } = useStudio();
  const view = useView(api);
  if (!hand || !api) return null;
  return (
    <div className="proposal-layer" aria-hidden="true">
      <div
        className="live-scene"
        style={{
          transform: `scale(${view.zoom}) translate(${view.x}px, ${view.y}px)`,
        }}
      >
        <svg className="live-sketch">
          {hand.sketch.map((item, index) => (
            <Outline key={index} item={item} all={hand.sketch} />
          ))}
        </svg>
        <span
          className="live-cursor"
          style={{ transform: `translate(${hand.x}px, ${hand.y}px)` }}
        >
          <span
            className="proposal-cursor"
            style={{ transform: `scale(${1 / view.zoom})` }}
          >
            <MousePointer2 size={18} fill="currentColor" />
            <b>{AI_NAME}</b>
          </span>
        </span>
      </div>
    </div>
  );
}

function Outline({ item, all }: { item: Sketch; all: Sketch[] }) {
  const { api } = useStudio();
  const { x = 0, y = 0, tipo, texto } = item;
  const width = item.largura ?? item.tamanho ?? 0;
  const height = item.altura ?? item.tamanho ?? 0;
  if (item.de || item.para || item.pontos?.length) {
    const centerOf = (name?: string): [number, number] | undefined => {
      const near = all.find((other) => name && other.ref === name);
      if (near)
        return [
          (near.x ?? 0) + (near.largura ?? near.tamanho ?? 0) / 2,
          (near.y ?? 0) + (near.altura ?? near.tamanho ?? 0) / 2,
        ];
      const piece = api?.getSceneElements().find((other) => other.id === name);
      return piece && [piece.x + piece.width / 2, piece.y + piece.height / 2];
    };
    const points = [
      centerOf(item.de),
      ...(item.pontos ?? []),
      centerOf(item.para),
    ].filter((point) => !!point);
    return points.length > 1 ? (
      <polyline points={points.map((point) => point.join()).join(" ")} />
    ) : null;
  }
  const size = item.tamanho_fonte ?? 20;
  if (!width || !height)
    return texto ? (
      <text x={x} y={y + size} fontSize={size}>
        {texto.split("\n")[0]}
      </text>
    ) : null;
  const middle = [x + width / 2, y + height / 2];
  return (
    <>
      {tipo === "elipse" ? (
        <ellipse cx={middle[0]} cy={middle[1]} rx={width / 2} ry={height / 2} />
      ) : tipo === "losango" ? (
        <polygon
          points={`${middle[0]},${y} ${x + width},${middle[1]} ${middle[0]},${y + height} ${x},${middle[1]}`}
        />
      ) : (
        <rect x={x} y={y} width={width} height={height} rx={10} />
      )}
      {texto && (
        <text
          x={middle[0]}
          y={middle[1] + size / 3}
          fontSize={size}
          textAnchor="middle"
        >
          {texto.split("\n")[0]}
        </text>
      )}
    </>
  );
}
