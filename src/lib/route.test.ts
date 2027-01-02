import { expect, it } from "vitest";
import {
  air,
  endOf,
  float,
  plan,
  startOf,
  walkPath,
  type Leg,
  type Spot,
} from "./route";

const line = (from: Spot, to: Spot, count = 40) =>
  Array.from({ length: count + 1 }, (_, index) => ({
    x: from.x + ((to.x - from.x) * index) / count,
    y: from.y + ((to.y - from.y) * index) / count,
  }));
const a = { x: 0, y: 0 };
const b = { x: 300, y: 0 };
const c = { x: 300, y: 200 };
const far = { x: 700, y: 400 };
const first = line(a, b);
const second = line(b, c);
const third = line(far, { x: 900, y: 400 });
const legs: Leg[] = [
  { points: first, speed: 1, beat: 0 },
  { points: second, speed: 1, beat: 1 },
  { points: air(c, far, endOf(second), startOf(third)), speed: 1.8 },
  { points: third, speed: 1, beat: 2 },
];
const walk = (route: ReturnType<typeof plan>, step = 8) =>
  Array.from({ length: Math.ceil(route.time / step) }, (_, index) =>
    route.at(index * step),
  );

it("passa por tudo, na ordem, sem parar no caminho", () => {
  const route = plan(legs, 0.4);
  const way = walk(route);
  const speeds = way.map(({ velocity }) => Math.hypot(velocity.x, velocity.y));
  expect(Math.min(...speeds)).toBeGreaterThan(0.1);
  expect([...new Set(way.map(({ beat }) => beat))]).toEqual([
    0,
    1,
    undefined,
    2,
  ]);
  expect(route.at(route.time).spot).toEqual({ x: 900, y: 400 });
  expect(route.at(route.time).part).toBe(1);
});
it("nunca dá tranco: a velocidade muda aos poucos e freia na quina", () => {
  const way = walk(plan(legs, 0.4));
  const speeds = way.map(({ velocity }) => Math.hypot(velocity.x, velocity.y));
  for (let at = 1; at < speeds.length; at++)
    expect(Math.abs(speeds[at] - speeds[at - 1])).toBeLessThan(0.35);
  const corner = way.findIndex(({ beat }) => beat === 1);
  expect(speeds[corner]).toBeLessThan(Math.max(...speeds) * 0.7);
});
it("chega mais rápido do que devia e ainda assim freia aos poucos", () => {
  const way = walk(plan([legs[0]], 4));
  expect(Math.hypot(way[0].velocity.x, way[0].velocity.y)).toBeGreaterThan(3);
  expect(Math.hypot(way.at(-1)!.velocity.x, 0)).toBeLessThan(1.6);
});
it("voando, sai na direção em que vinha e chega na direção do próximo risco", () => {
  const points = air(a, far, { x: 0, y: -1 }, { x: 1, y: 0 });
  expect(startOf(points).y).toBeLessThan(-0.7);
  expect(endOf(points).x).toBeGreaterThan(0.9);
});
it("sem serviço, segue do jeito que vinha, chega perto e continua viva", () => {
  let hand = { spot: a, velocity: { x: 1.5, y: 0 } };
  const moves: number[] = [];
  for (let now = 0; now < 4000; now += 16) {
    const next = float(hand, { x: 400, y: 100 }, now, 16, 1);
    moves.push(
      Math.hypot(next.spot.x - hand.spot.x, next.spot.y - hand.spot.y),
    );
    hand = next;
  }
  expect(moves[0]).toBeGreaterThan(20);
  expect(Math.hypot(hand.spot.x - 400, hand.spot.y - 100)).toBeLessThan(16);
  expect(Math.max(...moves.slice(-60))).toBeGreaterThan(0.05);
  expect(Math.max(...moves.slice(-60))).toBeLessThan(1);
});
it("mede o traço do editor sem perguntar ao navegador", () => {
  const box = walkPath("M0 0 L100 0 C110 0, 110 0, 110 10 L110 60 Z");
  expect(box.points[0]).toEqual({ x: 0, y: 0 });
  expect(box.points.at(-1)!.x).toBeCloseTo(0);
  expect(box.length).toBeCloseTo(100 + 18 + 50 + Math.hypot(110, 60), 0);
  const steps = box.points
    .slice(1)
    .map((point, at) =>
      Math.hypot(point.x - box.points[at].x, point.y - box.points[at].y),
    );
  expect(Math.max(...steps)).toBeLessThan(5.1);
  expect(walkPath("m10 10 h20 v-5.5 q1e1 0 10 10").points.at(-1)).toEqual({
    x: 40,
    y: 14.5,
  });
});
