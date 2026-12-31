import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { expect, it, vi } from "vitest";
import {
  handsFor,
  maxHands,
  paceOf,
  pickTask,
  timeFor,
  waitsOf,
  type Task,
} from "./swarm";
import { dashesFor } from "./stage";

vi.mock("@excalidraw/excalidraw", () => ({ FONT_FAMILY: {} }));

const box = (id: string, x: number, y = 0, extra = {}) =>
  ({
    id,
    type: "rectangle",
    x,
    y,
    width: 100,
    height: 50,
    groupIds: [],
    ...extra,
  }) as unknown as ExcalidrawElement;
const link = (id: string, from: string, to: string) =>
  box(id, 0, 0, {
    type: "arrow",
    startBinding: { elementId: from },
    endBinding: { elementId: to },
  });
const tasksOf = (groups: ExcalidrawElement[][]): Task[] => {
  const waits = waitsOf(groups);
  return groups.map((elements, index) => ({
    elements,
    after: waits[index],
    way: "draw",
    commit: () => undefined,
  }));
};
const chain = tasksOf([
  [box("a", 0)],
  [box("b", 200)],
  [box("c", 400)],
  [link("ab", "a", "b")],
  [link("bc", "b", "c")],
]);
const at = { x: 0, y: 0, index: 0, hands: 1, first: false };

it("a seta espera as duas pontas, e o que está em cima espera o de baixo", () => {
  expect(chain.map((task) => task.after)).toEqual([[], [], [], [0, 1], [1, 2]]);
  const area = box("area", -20, -20, { width: 400, height: 200 });
  expect(waitsOf([[area], [box("a", 0)], [box("b", 900)]])).toEqual([
    [],
    [0],
    [],
  ]);
});
it("sozinho, segue o desenho e liga duas caixas assim que as duas existem", () => {
  const order: number[] = [];
  const waiting = new Set(chain.keys());
  while (waiting.size) {
    const next = pickTask(chain, waiting, new Set(order), at)!;
    waiting.delete(next);
    order.push(next);
  }
  expect(order).toEqual([0, 1, 3, 2, 4]);
});
it("em enxame, começam espalhados e depois cada um pega o que está perto", () => {
  const boxes = tasksOf([0, 1, 2, 3, 4, 5].map((n) => [box(`${n}`, n * 200)]));
  const waiting = new Set(boxes.keys());
  expect(
    [0, 1, 2].map((index) =>
      pickTask(boxes, waiting, new Set(), {
        ...at,
        index,
        hands: 3,
        first: true,
      }),
    ),
  ).toEqual([0, 2, 4]);
  expect(
    pickTask(boxes, waiting, new Set(), { ...at, x: 1050, hands: 3 }),
  ).toBe(5);
});
it("espera por quem ainda está desenhando, mas nunca para num círculo", () => {
  const only = new Set([3]);
  expect(pickTask(chain, only, new Set([0]), { ...at, hands: 2 })).toBe(
    undefined,
  );
  const circle = chain.slice(0, 2).map((task, index) => ({
    ...task,
    after: [1 - index],
  }));
  expect(pickTask(circle, new Set([0, 1]), new Set(), at)).toBe(0);
});
it("mais mãos só quando há trabalho, e desenho grande anda mais depressa", () => {
  expect([handsFor(40, false), handsFor(40, true), handsFor(2, true)]).toEqual([
    1,
    maxHands,
    2,
  ]);
  const many = Array.from({ length: 60 }, () => chain[0]);
  expect(paceOf(chain, 1)).toBe(1);
  expect(paceOf(many, 1)).toBeLessThan(1);
  const total = many.reduce((sum, task) => sum + timeFor(task) + 260, 0);
  expect((total * paceOf(many, 1)) / 1000).toBeLessThanOrEqual(14.01);
});
it("a linha aparece aos poucos, também a tracejada", () => {
  expect(dashesFor(12, [])).toBe("12 99999");
  expect(dashesFor(5, [8, 10])).toBe("5 99999");
  expect(dashesFor(12, [8, 10])).toBe("8 100003");
  expect(dashesFor(20, [8, 10])).toBe("8 10 2 99999");
});
