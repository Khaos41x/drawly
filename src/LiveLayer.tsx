import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { Sketch } from "./lib/ai";
import type { Stage } from "./lib/stage";
import { useStudio } from "./studioContext";
import { useView } from "./useView";

/** The place over the board where the hands of a stage work. */
export function StageView({
  stage,
  children,
}: {
  stage: Stage;
  children?: ReactNode;
}) {
  const { api, theme } = useStudio();
  const view = useView(api);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => stage.mount(host.current!), [stage]);
  useEffect(() => stage.prepare(api, theme), [stage, api, theme]);
  return (
    <div
      className="live-scene"
      style={
        {
          transform: `scale(${view.zoom}) translate(${view.x}px, ${view.y}px)`,
          "--unzoom": 1 / view.zoom,
        } as CSSProperties
      }
    >
      {children}
      <div ref={host} />
    </div>
  );
}

/** Otto's hands on the board, and the outline of what he is about to draw. */
export function LiveLayer({
  stage,
  sketch,
}: {
  stage: Stage;
  sketch: Sketch[] | null;
}) {
  return (
    <div className="proposal-layer" aria-hidden="true">
      <StageView stage={stage}>
        <svg className="live-sketch">
          {sketch?.map((item, index) => (
            <Outline key={index} item={item} all={sketch} />
          ))}
        </svg>
      </StageView>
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
