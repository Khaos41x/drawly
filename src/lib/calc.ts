// The expression is a flat list of tokens with a cursor between them. Every
// opener ("(", "log(", "^(", "√(") always has its closer, so nothing the
// person can press leaves a parenthesis to fix by hand.

/** A number token is a previous result, kept at full precision. */
export type Token = string | number;
export interface Calc {
  tokens: Token[];
  at: number;
  /** The expression was finished with "="; the next key decides what it starts. */
  done: boolean;
}
export const emptyCalc: Calc = { tokens: [], at: 0, done: false };

const OPERATORS = "+−×÷";
const isOperator = (t?: Token) =>
  typeof t === "string" && OPERATORS.includes(t);
export const isOpener = (t?: Token): t is string =>
  typeof t === "string" && t.endsWith("(");
const isDigit = (t?: Token) => typeof t === "string" && /^[\d,]$/.test(t);
/** Something a value can end with: an operator or exponent may follow it. */
const endsValue = (t?: Token) =>
  t !== undefined && !isOperator(t) && !isOpener(t);

/** Index of the ")" that closes the opener at `open`. */
export function closerOf(tokens: Token[], open: number) {
  let depth = 0;
  for (let i = open; i < tokens.length; i++) {
    if (isOpener(tokens[i])) depth++;
    else if (tokens[i] === ")" && --depth === 0) return i;
  }
  return -1;
}
/** Index of the opener around position `at`, or -1 at the top level. */
function openerAround(tokens: Token[], at: number) {
  let depth = 0;
  for (let i = at - 1; i >= 0; i--) {
    if (tokens[i] === ")") depth++;
    else if (isOpener(tokens[i]) && depth-- === 0) return i;
  }
  return -1;
}

const insert = ({ tokens, at }: Calc, ...added: Token[]): Calc => ({
  tokens: [...tokens.slice(0, at), ...added, ...tokens.slice(at)],
  at: at + added.length,
  done: false,
});

function open(calc: Calc, opener: string): Calc {
  const { tokens } = calc;
  let { at } = calc;
  if (opener === "^(") {
    // A second exponent belongs on top of the first, which is how it reads.
    while (
      tokens[at - 1] === ")" &&
      tokens[openerAround(tokens, at - 1)] === "^("
    )
      at--;
    if (!endsValue(tokens[at - 1])) return calc;
  }
  // Opened in front of a value, it embraces what is already written.
  const around = openerAround(tokens, at);
  const next = tokens[at];
  const end =
    next === undefined || next === ")" || isOperator(next) || next === "^("
      ? at
      : around < 0
        ? tokens.length
        : closerOf(tokens, around);
  return {
    tokens: [
      ...tokens.slice(0, at),
      opener,
      ...tokens.slice(at, end),
      ")",
      ...tokens.slice(end),
    ],
    at: at + 1,
    done: false,
  };
}

function close(calc: Calc): Calc {
  const { tokens, at } = calc;
  const around = openerAround(tokens, at);
  if (around < 0) return calc;
  // At the end it only steps out; in the middle the closer comes to the cursor.
  const closer = closerOf(tokens, around);
  return {
    tokens: [
      ...tokens.slice(0, at),
      ")",
      ...tokens.slice(at, closer),
      ...tokens.slice(closer + 1),
    ],
    at: at + 1,
    done: false,
  };
}

function operator(calc: Calc, key: string): Calc {
  const { tokens } = calc;
  let { at } = calc;
  // 2³ + … : an operator leaves a filled exponent, as in handwriting.
  while (
    tokens[at] === ")" &&
    endsValue(tokens[at - 1]) &&
    tokens[openerAround(tokens, at)] === "^("
  )
    at++;
  const previous = tokens[at - 1];
  if (
    endsValue(previous) ||
    (key === "−" && !(previous === "+" || previous === "−"))
  )
    return insert({ ...calc, at }, key);
  // A second operator corrects the first.
  let start = at;
  while (isOperator(tokens[start - 1])) start--;
  if (start === at) return calc;
  const corrected = {
    tokens: [...tokens.slice(0, start), ...tokens.slice(at)],
    at: start,
    done: false,
  };
  return endsValue(tokens[start - 1]) || key === "−"
    ? insert(corrected, key)
    : corrected;
}

function backspace(calc: Calc): Calc {
  const { tokens, at } = calc;
  if (!at) return { ...calc, done: false };
  const previous = tokens[at - 1];
  // Stepping back over ")" goes inside, so content is never lost by surprise.
  if (previous === ")") {
    const inside = { ...calc, at: at - 1, done: false };
    return isOpener(tokens[at - 2]) ? backspace(inside) : inside;
  }
  const closer = isOpener(previous) ? closerOf(tokens, at - 1) : -1;
  return {
    tokens: tokens.filter((_, i) => i !== at - 1 && i !== closer),
    at: at - 1,
    done: false,
  };
}

function digit(calc: Calc, key: string): Calc {
  const { tokens, at } = calc;
  let start = at;
  let end = at;
  while (isDigit(tokens[start - 1])) start--;
  while (isDigit(tokens[end])) end++;
  const written = tokens.slice(start, end);
  if (key === ",") {
    if (written.includes(",")) return calc;
    if (start === at) return insert(digit(calc, "0"), ",");
  } else if (written.length === 1 && written[0] === "0" && at === end)
    return insert(
      { ...calc, tokens: tokens.filter((_, i) => i !== start), at: start },
      key,
    );
  // 5! 3 or π 3 would read as one number: make the product explicit.
  return start === at && endsValue(tokens[at - 1])
    ? insert(calc, "×", key)
    : insert(calc, key);
}

export function press(calc: Calc, key: Token, degrees = true): Calc {
  if (key === "clear") return emptyCalc;
  if (calc.done) {
    const continues =
      isOperator(key) || ["%", "!", "^(", "x²", "x⁻¹"].includes(String(key));
    const value = continues ? evaluate(calc.tokens, degrees) : null;
    if (value !== null && Number.isFinite(value))
      calc = { tokens: [value], at: 1, done: false };
    else if (
      ["back", "left", "right", "home", "end", ")"].includes(String(key)) ||
      continues
    )
      calc = { ...calc, at: calc.tokens.length, done: false };
    else calc = emptyCalc;
  }
  const { tokens, at } = calc;
  if (typeof key === "number")
    return endsValue(tokens[at - 1])
      ? insert(calc, "×", key)
      : insert(calc, key);
  if (isDigit(key)) return digit(calc, key);
  if (isOperator(key)) return operator(calc, key);
  if (isOpener(key)) return open(calc, key);
  switch (key) {
    case ")":
      return close(calc);
    case "%":
    case "!":
      return endsValue(tokens[at - 1]) ? insert(calc, key) : calc;
    case "π":
    case "e":
      return insert(calc, key);
    case "x²":
    case "x⁻¹": {
      const base = open(calc, "^(");
      if (base === calc) return calc;
      const power = close(
        key === "x²" ? insert(base, "2") : insert(base, "−", "1"),
      );
      // Finished in one press: the cursor is back where it was, after it.
      return { ...power, at: power.tokens.length - (tokens.length - at) };
    }
    case "back":
      return backspace(calc);
    case "left":
      return { ...calc, at: Math.max(0, at - 1) };
    case "right":
      return { ...calc, at: Math.min(tokens.length, at + 1) };
    case "home":
      return { ...calc, at: 0 };
    case "end":
      return { ...calc, at: tokens.length };
  }
  return calc;
}

// Removes the binary noise that would turn sin(180°) into 1,2 × 10⁻¹⁶.
const clean = (x: number) => Math.round(x * 1e15) / 1e15;
function tangent(x: number) {
  const cosine = clean(Math.cos(x));
  return cosine === 0 ? NaN : clean(Math.tan(x));
}
function factorial(n: number) {
  if (!Number.isInteger(n) || n < 0) return NaN;
  let product = 1;
  for (let i = 2; i <= n && product !== Infinity; i++) product *= i;
  return product;
}
function add(a: number, b: number) {
  const sum = a + b;
  return Math.abs(sum) < 5e-16 * Math.max(Math.abs(a), Math.abs(b)) ? 0 : sum;
}
function apply(opener: string, x: number, degrees: boolean) {
  const angle = degrees ? Math.PI / 180 : 1;
  switch (opener) {
    case "sin(":
      return clean(Math.sin(x * angle));
    case "cos(":
      return clean(Math.cos(x * angle));
    case "tan(":
      return tangent(x * angle);
    case "sin⁻¹(":
      return Math.asin(x) / angle;
    case "cos⁻¹(":
      return Math.acos(x) / angle;
    case "tan⁻¹(":
      return Math.atan(x) / angle;
    case "log(":
      return x > 0 ? Math.log10(x) : NaN;
    case "log₂(":
      return x > 0 ? Math.log2(x) : NaN;
    case "ln(":
      return x > 0 ? Math.log(x) : NaN;
    case "√(":
      return Math.sqrt(x);
    case "∛(":
      return Math.cbrt(x);
  }
  return x;
}

const INCOMPLETE = Symbol();
/** null while the expression is unfinished; NaN or ±Infinity when undefined. */
export function evaluate(tokens: Token[], degrees: boolean): number | null {
  let i = 0;
  // Whether the last term is a lone percentage: 200 + 10% adds 10% of 200.
  let percentage = false;

  function sum(): number {
    let total = product();
    while (tokens[i] === "+" || tokens[i] === "−") {
      const sign = tokens[i++] === "+" ? 1 : -1;
      const term = product();
      total = add(total, sign * (percentage ? total * term : term));
    }
    percentage = false;
    return total;
  }
  function product(): number {
    let total = signed();
    for (;;) {
      const token = tokens[i];
      if (token === "×" || token === "÷") i++;
      else if (!endsValue(token) && !isOpener(token)) return total;
      else if (token === ")") return total;
      const factor = signed();
      total = token === "÷" ? total / factor : total * factor;
      percentage = false;
    }
  }
  function signed(): number {
    if (tokens[i] !== "−") return power();
    i++;
    return -signed();
  }
  function power(): number {
    let value = atom();
    percentage = false;
    for (;;) {
      if (tokens[i] === "!") value = factorial(value);
      else if (tokens[i] === "%") value /= 100;
      else if (tokens[i] === "^(") {
        i++;
        value = value ** sum();
      } else return value;
      percentage = tokens[i++] === "%";
    }
  }
  function atom(): number {
    const token = tokens[i++];
    if (typeof token === "number") return token;
    if (token === "π") return Math.PI;
    if (token === "e") return Math.E;
    if (isDigit(token)) {
      let text = token;
      while (isDigit(tokens[i])) text += tokens[i++];
      return Number(text.replace(",", "."));
    }
    if (!isOpener(token) || token === "^(") throw INCOMPLETE;
    const value = apply(token, sum(), degrees);
    i++;
    return value;
  }
  try {
    const value = sum();
    return i < tokens.length ? null : value;
  } catch (error) {
    if (error === INCOMPLETE) return null;
    throw error;
  }
}

const superscript = (n: number) =>
  [...String(n)].map((c) => (c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c])).join("");
export function format(value: number, grouping = true): string {
  if (!Number.isFinite(value)) return "Indefinido";
  const size = Math.abs(value);
  if (size && (size >= 1e15 || size < 1e-9)) {
    const [mantissa, exponent] = value.toExponential(9).split("e");
    return `${format(Number(mantissa))} × 10${superscript(Number(exponent))}`;
  }
  const rounded = Number.isInteger(value)
    ? value
    : Number(value.toPrecision(12));
  return (rounded || 0)
    .toLocaleString("pt-BR", {
      maximumFractionDigits: 20,
      useGrouping: grouping,
    })
    .replace("-", "−");
}
