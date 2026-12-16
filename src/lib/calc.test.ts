import { describe, expect, it } from "vitest";
import { closerOf, emptyCalc, evaluate, format, isOpener, press } from "./calc";
import type { Calc, Token } from "./calc";

// "|" marks the cursor. Keys are separated by spaces.
const type = (keys: string, from: Calc = emptyCalc) =>
  keys.split(" ").reduce((calc, key) => press(calc, key), from);
const show = ({ tokens, at }: Calc) =>
  [...tokens.slice(0, at), "|", ...tokens.slice(at)].join("");
const result = (keys: string, degrees = true) => {
  const value = evaluate(type(keys).tokens, degrees);
  return value === null ? null : format(value);
};

describe("escrita", () => {
  it("abre a função com o cursor dentro e sai com )", () => {
    expect(show(type("log("))).toBe("log(|)");
    expect(show(type("log( 1 0 0 )"))).toBe("log(100)|");
    expect(show(type("2 + √( 9"))).toBe("2+√(9|)");
  });
  it("sai do expoente ao digitar um operador, mas não de outros grupos", () => {
    expect(show(type("2 ^( 3 + 1"))).toBe("2^(3)+1|");
    expect(show(type("2 ^( − 3 + 1"))).toBe("2^(−3)+1|");
    expect(show(type("2 ^( ( 3 + 1"))).toBe("2^((3+1|))");
    expect(show(type("log( 3 + 1"))).toBe("log(3+1|)");
  });
  it("empilha o segundo expoente", () => {
    expect(show(type("2 ^( 3 ) x²"))).toBe("2^(3^(2))|");
    expect(result("2 ^( 3 ) x²")).toBe("512");
  });
  it("corrige operadores em vez de acumular", () => {
    expect(show(type("5 + ×"))).toBe("5×|");
    expect(show(type("5 × −"))).toBe("5×−|");
    expect(show(type("5 × − +"))).toBe("5+|");
    expect(show(type("×"))).toBe("|");
    expect(show(type("− +"))).toBe("|");
  });
  it("abraça o que já está escrito e deixa mover o fechamento", () => {
    const wrapped = type("2 + 3 home √(");
    expect(show(wrapped)).toBe("√(|2+3)");
    expect(show(type("right )", wrapped))).toBe("√(2)|+3");
  });
  it("apaga sem perder conteúdo nem desequilibrar", () => {
    expect(show(type("log( back"))).toBe("|");
    expect(show(type("log( ) back"))).toBe("|");
    expect(show(type("log( 5 ) back"))).toBe("log(5|)");
    expect(show(type("log( 5 left back"))).toBe("|5");
  });
  it("cuida de zeros, vírgulas e produtos implícitos", () => {
    expect(show(type("0 5"))).toBe("5|");
    expect(show(type(", 5 , 2"))).toBe("0,52|");
    expect(show(type("3 ! 2"))).toBe("3!×2|");
    expect(result("2 π")).toBe("6,28318530718");
    expect(result("2 ( 3 + 1 ) ( 2")).toBe("16");
  });
  it("continua a partir do resultado ou começa de novo", () => {
    const done = { ...type("1 ÷ 3"), done: true };
    expect(evaluate(type("× 3", done).tokens, true)).toBe(1);
    expect(show(type("7", done))).toBe("7|");
    expect(show(type("log(", done))).toBe("log(|)");
    expect(show(type("back", done))).toBe("1÷|");
  });
  it("nunca fica com parênteses soltos", () => {
    const keys =
      "1 0 , + − × ÷ ( ) log( ^( √( sin( ! % π x² x⁻¹ back left right home end".split(
        " ",
      );
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647);
    let calc = emptyCalc;
    for (let n = 0; n < 20000; n++) {
      calc = press(calc, keys[next() % keys.length]);
      if (calc.tokens.length > 40) calc = emptyCalc;
      const opened = calc.tokens.filter(isOpener).length;
      expect(calc.tokens.filter((t: Token) => t === ")").length).toBe(opened);
      calc.tokens.forEach((t, i) => {
        if (isOpener(t)) expect(closerOf(calc.tokens, i)).toBeGreaterThan(i);
      });
      expect(calc.at).toBeGreaterThanOrEqual(0);
      expect(calc.at).toBeLessThanOrEqual(calc.tokens.length);
      evaluate(calc.tokens, true);
    }
  });
});

describe("contas", () => {
  it.each([
    ["2 + 3 × 4", "14"],
    ["0 , 1 + 0 , 2", "0,3"],
    ["0 , 3 − 0 , 1 − 0 , 2", "0"],
    ["1 0 0 0 0 0 0 ÷ 8", "125.000"],
    ["− 3 x²", "−9"],
    ["2 0 0 + 1 0 %", "220"],
    ["2 0 0 − 1 0 %", "180"],
    ["2 0 0 × 1 0 %", "20"],
    ["5 0 %", "0,5"],
    ["5 !", "120"],
    ["1 7 1 !", "Indefinido"],
    ["4 x⁻¹", "0,25"],
    ["log( 1 0 0", "2"],
    ["log( 1 0 0 0", "3"],
    ["log₂( 8", "3"],
    ["ln( e", "1"],
    ["√( 9 + 1 6", "5"],
    ["∛( − 2 7", "−3"],
    ["sin( 3 0", "0,5"],
    ["sin( 1 8 0", "0"],
    ["cos( 6 0", "0,5"],
    ["tan( 4 5", "1"],
    ["tan( 9 0", "Indefinido"],
    ["sin⁻¹( 1", "90"],
    ["1 ÷ 0", "Indefinido"],
    ["√( − 1", "Indefinido"],
    ["1 ÷ 3", "0,333333333333"],
    ["2 ^( 1 0 0", "1,2676506 × 10³⁰"],
  ])("%s = %s", (keys, expected) => expect(result(keys)).toBe(expected));
  it("usa radianos quando pedido", () => {
    expect(result("sin( π", false)).toBe("0");
    expect(result("cos( π", false)).toBe("−1");
  });
  it("espera a conta ficar completa", () => {
    for (const keys of ["2 +", "log(", "2 ^(", "( )"])
      expect(result(keys)).toBeNull();
    expect(evaluate([], true)).toBeNull();
  });
});
