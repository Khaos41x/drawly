import { describe, expect, it } from "vitest";
import { follow, initialTimer, secondsOf } from "./timer";
import type { SharedTimer } from "./timer";

const min = 60_000;
const shared: SharedTimer = {
  pasta: "space",
  autor: "bia",
  nome: "Bia",
  versao: 3,
  modo: "focus",
  ritmo: 25,
  fase: "focus",
  rodada: 1,
  duracao_ms: 25 * min,
  ativo: true,
  correndo: true,
  decorrido_ms: 10 * min,
};
const now = 1_000 * min;

describe("timer em grupo", () => {
  it("entra no tempo do grupo e mantém o som de cada pessoa", () => {
    const timer = follow({ ...initialTimer, sound: false }, shared, now);
    expect(secondsOf(timer, now)).toBe(15 * 60);
    expect(timer).toMatchObject({ round: 1, sound: false });
    expect(timer.group).toMatchObject({ folder: "space", version: 3 });
  });
  it("quem chega tarde cai na pausa, ou no próximo foco em espera", () => {
    const late = follow(
      initialTimer,
      { ...shared, decorrido_ms: 27 * min },
      now,
    );
    expect(late).toMatchObject({ phase: "pause", active: true });
    expect(secondsOf(late, now)).toBe(3 * 60);
    const over = follow(
      initialTimer,
      { ...shared, decorrido_ms: 99 * min },
      now,
    );
    expect(over).toMatchObject({ phase: "focus", round: 2, active: false });
  });
  it("respeita a espera do grupo", () => {
    const held = follow(initialTimer, { ...shared, correndo: false }, now);
    expect(held.startedAt).toBeNull();
    expect(secondsOf(held, now + 5 * min)).toBe(15 * 60);
  });
});
