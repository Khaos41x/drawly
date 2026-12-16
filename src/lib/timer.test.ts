import { describe as group, expect, it } from "vitest";
import {
  advance,
  clock,
  describe,
  hold,
  initialTimer,
  parseDuration,
  secondsOf,
  start,
  studying,
} from "./timer";
import type { Timer } from "./timer";

const min = 60_000;
const at = (over: Partial<Timer>) => start({ ...initialTimer, ...over }, 0);

group("timer", () => {
  it("só foco, timer e cronômetro contando valem como estudo", () => {
    expect(studying(initialTimer)).toBe(false);
    expect(studying(at({}))).toBe(true);
    expect(studying(at({ phase: "pause" }))).toBe(false);
    expect(studying(at({ mode: "stopwatch" }))).toBe(true);
    expect(studying(hold(at({}), min))).toBe(false);
  });
  it("conta, pausa e retoma sem perder tempo", () => {
    let timer = at({ mode: "timer", duration: 10 * min });
    timer = hold(timer, 4 * min);
    expect(secondsOf(timer, 60 * min)).toBe(360);
    timer = start(timer, 60 * min);
    expect(secondsOf(timer, 61 * min)).toBe(300);
    expect(advance(timer, 66 * min - 1).notice).toBeNull();
    const end = advance(timer, 66 * min);
    expect(end.notice?.title).toBe("Tempo encerrado");
    expect(end.timer).toMatchObject({ active: false, elapsed: 0 });
  });
  it("avisa uma vez no cronômetro e continua contando", () => {
    const timer = at({ mode: "stopwatch", alertAt: 25 * min });
    const first = advance(timer, 25 * min);
    expect(first.notice?.title).toBe("25 min");
    expect(advance(first.timer, 30 * min).notice).toBeNull();
    expect(secondsOf(first.timer, 30 * min)).toBe(1800);
    expect(advance(at({ mode: "stopwatch" }), 999 * min).notice).toBeNull();
  });
  it("emenda a pausa no foco e espera antes do próximo foco", () => {
    const pause = advance(at({}), 25 * min + 1000);
    expect(pause.timer).toMatchObject({ phase: "pause", startedAt: 25 * min });
    expect(secondsOf(pause.timer, 25 * min + 1000)).toBe(299);
    const back = advance(pause.timer, 30 * min);
    expect(back.timer).toMatchObject({
      phase: "focus",
      active: false,
      round: 1,
    });
  });
  it("dá a pausa longa no quarto foco e recomeça o ciclo", () => {
    const pause = advance(at({ round: 3 }), 25 * min);
    expect(pause.notice?.body).toBe("Respire por 15 min.");
    expect(advance(pause.timer, 40 * min).timer.round).toBe(0);
  });
  it("alcança a hora certa depois de o computador dormir", () => {
    const { timer, notice } = advance(at({}), 600 * min);
    expect(timer).toMatchObject({ phase: "focus", active: false, round: 1 });
    expect(notice?.title).toBe("Pausa concluída");
  });
  it("lê e escreve durações", () => {
    expect(parseDuration("25")).toBe(25 * min);
    expect(parseDuration("1:30")).toBe(90_000);
    expect(parseDuration("1:30:00")).toBe(90 * min);
    for (const bad of ["", "0", "abc", "1:2:3:4", "-5", "1441"])
      expect(parseDuration(bad)).toBeNull();
    expect(clock(65)).toBe("01:05");
    expect(clock(3661)).toBe("1:01:01");
    expect(describe(90 * min)).toBe("1 h 30 min");
  });
});
