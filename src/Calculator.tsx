import { Fragment, useEffect, useRef, useState } from "react";
import { Delete, SquareFunction } from "lucide-react";
import {
  closerOf,
  emptyCalc,
  evaluate,
  format,
  isOpener,
  press,
} from "./lib/calc";
import type { Token } from "./lib/calc";

type Key = {
  key: string;
  face?: React.ReactNode;
  name?: string;
  tone?: "operator" | "equals";
};
const sup = (base: string, power: string) => (
  <span>
    {base}
    <sup>{power}</sup>
  </span>
);
const SCIENTIFIC: Key[] = [
  { key: "(", name: "Abrir parênteses" },
  { key: ")", name: "Fechar parênteses" },
  { key: "π", name: "Pi" },
  { key: "e", face: <i>e</i>, name: "Número e" },
  { key: "sin(", face: "sin", name: "Seno" },
  { key: "cos(", face: "cos", name: "Cosseno" },
  { key: "tan(", face: "tan", name: "Tangente" },
  { key: "angle" },
  { key: "sin⁻¹(", face: sup("sin", "−1"), name: "Arco seno" },
  { key: "cos⁻¹(", face: sup("cos", "−1"), name: "Arco cosseno" },
  { key: "tan⁻¹(", face: sup("tan", "−1"), name: "Arco tangente" },
  { key: "!", face: "x!", name: "Fatorial" },
  { key: "x²", face: sup("x", "2"), name: "Ao quadrado" },
  { key: "^(", face: sup("x", "y"), name: "Potência" },
  { key: "√(", face: "√", name: "Raiz quadrada" },
  { key: "∛(", face: "∛", name: "Raiz cúbica" },
  { key: "log(", face: "log", name: "Logaritmo na base 10" },
  { key: "ln(", face: "ln", name: "Logaritmo natural" },
  { key: "log₂(", face: "log₂", name: "Logaritmo na base 2" },
  { key: "x⁻¹", face: "1/x", name: "Inverso" },
];
const BASIC: Key[] = [
  { key: "clear", face: "AC", name: "Limpar tudo", tone: "operator" },
  { key: "back", face: <Delete size={19} />, name: "Apagar", tone: "operator" },
  { key: "%", name: "Por cento", tone: "operator" },
  { key: "÷", name: "Dividir", tone: "operator" },
  ...["7", "8", "9"].map((key) => ({ key })),
  { key: "×", name: "Multiplicar", tone: "operator" },
  ...["4", "5", "6"].map((key) => ({ key })),
  { key: "−", name: "Menos", tone: "operator" },
  ...["1", "2", "3"].map((key) => ({ key })),
  { key: "+", name: "Mais", tone: "operator" },
  { key: "scientific" },
  { key: "0" },
  { key: ",", name: "Vírgula" },
  { key: "=", name: "Igual", tone: "equals" },
];
const KEYBOARD: Record<string, string> = {
  "*": "×",
  x: "×",
  X: "×",
  "/": "÷",
  "-": "−",
  ".": ",",
  "^": "^(",
  "(": "(",
  Enter: "=",
  Backspace: "back",
  ArrowLeft: "left",
  ArrowRight: "right",
  Home: "home",
  End: "end",
};
/** Words are typed as they are said; "sen" and "tg" are the school names. */
const WORDS: Record<string, string> = {
  log: "log(",
  ln: "ln(",
  sin: "sin(",
  sen: "sin(",
  cos: "cos(",
  tan: "tan(",
  tg: "tan(",
  sqrt: "√(",
  raiz: "√(",
  pi: "π",
  e: "e",
};
const isDigit = (token?: Token) =>
  typeof token === "string" && /^\d$/.test(token);

function Radical({ index }: { index: number }) {
  return (
    <svg data-i={index} viewBox="0 0 10 20" preserveAspectRatio="none">
      <path d="M0 12.5 2.4 11 5.6 19 10 .7" />
    </svg>
  );
}

/** Draws the flat tokens the way they are written on paper. */
function Expression({
  tokens,
  at,
  word,
}: {
  tokens: Token[];
  at?: number;
  word?: string;
}) {
  const caret = (i: number) =>
    i === at && (
      <span className="calc-caret" key="caret">
        {word}
      </span>
    );
  const draw = (from: number, to: number): React.ReactNode[] => {
    const nodes: React.ReactNode[] = [];
    for (let i = from; i < to; i++) {
      const token = tokens[i];
      if (isOpener(token)) {
        const end = closerOf(tokens, i);
        const inside = (
          <>
            {draw(i + 1, end)}
            {caret(end)}
            {end === i + 1 && at !== end && <span className="calc-blank" />}
          </>
        );
        nodes.push(
          <Fragment key={i}>
            {caret(i)}
            {token === "^(" ? (
              <sup>{inside}</sup>
            ) : token === "√(" || token === "∛(" ? (
              <span className="calc-root">
                {token === "∛(" && <small>3</small>}
                <Radical index={i} />
                <span>{inside}</span>
              </span>
            ) : (
              <>
                <span data-i={i}>{token}</span>
                {inside}
                <span data-i={end}>)</span>
              </>
            )}
          </Fragment>,
        );
        i = end;
        continue;
      }
      // Thousands are grouped while typing; the dots are only drawn.
      let following = 0;
      while (isDigit(tokens[i + 1 + following])) following++;
      let start = i;
      while (isDigit(tokens[start - 1])) start--;
      const grouped =
        isDigit(token) &&
        tokens[start - 1] !== "," &&
        following > 0 &&
        following % 3 === 0;
      nodes.push(
        <Fragment key={i}>
          {caret(i)}
          <span
            data-i={i}
            className={
              "+−×÷".includes(String(token)) ? "calc-operator" : undefined
            }
          >
            {typeof token === "number" ? format(token) : token}
            {grouped && "."}
          </span>
        </Fragment>,
      );
    }
    return nodes;
  };
  return (
    <>
      {draw(0, tokens.length)}
      {caret(tokens.length)}
    </>
  );
}

function usePreference(name: string, initial: boolean) {
  const [value, setValue] = useState(() => {
    try {
      return (localStorage.getItem(name) ?? String(initial)) === "true";
    } catch {
      return initial;
    }
  });
  const toggle = () => {
    setValue(!value);
    try {
      localStorage.setItem(name, String(!value));
    } catch {
      // Not remembered in private windows; nothing else depends on it.
    }
  };
  return [value, toggle] as const;
}

export function Calculator() {
  const [calc, setCalc] = useState(emptyCalc);
  const [history, setHistory] = useState<{ tokens: Token[]; value: number }[]>(
    [],
  );
  const [word, setWord] = useState("");
  const [copied, setCopied] = useState(false);
  const [scientific, toggleScientific] = usePreference(
    "drawly-calc-scientific",
    false,
  );
  const [degrees, toggleDegrees] = usePreference("drawly-calc-degrees", true);
  const display = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);

  const value = evaluate(calc.tokens, degrees);
  const isCalculation = calc.tokens.some(
    (token) => typeof token === "string" && !/^[\d,]$/.test(token),
  );
  const answer =
    value !== null && (calc.done || (isCalculation && Number.isFinite(value)))
      ? format(value)
      : "";

  useEffect(() => {
    if (display.current)
      display.current.scrollTop = display.current.scrollHeight;
    const row = line.current;
    const caret = row?.querySelector<HTMLElement>(".calc-caret");
    if (!row || !caret) return;
    // Keeps the writing point in view in expressions wider than the panel.
    const box = row.getBoundingClientRect();
    const point = caret.getBoundingClientRect();
    if (point.left < box.left + 24)
      row.scrollLeft -= box.left + 24 - point.left;
    else if (point.right > box.right - 4)
      row.scrollLeft += point.right - box.right + 4;
  }, [calc, word, scientific]);
  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(timeout);
  }, [copied]);

  const refuse = () => {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      line.current?.animate(
        { transform: ["none", "translateX(-5px)", "translateX(4px)", "none"] },
        { duration: 220, easing: "ease-out" },
      );
  };
  const hit = (key: Token) => {
    setWord("");
    setCopied(false);
    if (key === "angle") return toggleDegrees();
    if (key === "scientific") return toggleScientific();
    if (key !== "=") return setCalc(press(calc, key, degrees));
    if (calc.done || !calc.tokens.length) return;
    if (value === null) return refuse();
    setCalc({ ...calc, at: calc.tokens.length, done: true });
    if (isCalculation && Number.isFinite(value))
      setHistory([...history.slice(-19), { tokens: calc.tokens, value }]);
  };
  const copy = () => {
    if (value === null || !Number.isFinite(value)) return;
    void navigator.clipboard
      ?.writeText(format(value, false))
      .then(() => setCopied(true))
      .catch(() => undefined);
  };
  const typed = (event: React.KeyboardEvent) => {
    const { key } = event;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // Tab focus on a key keeps the usual meaning of Enter and Space.
    if (
      event.target instanceof HTMLButtonElement &&
      (key === "Enter" || key === " ")
    )
      return;
    let action: string | undefined;
    if (/^[\d,+)!%=]$/.test(key)) action = key;
    else if (key === "Delete") action = calc.tokens.length ? "delete" : "clear";
    // On Brazilian and international layouts "^" is a dead key.
    else if (key === "Dead" && event.shiftKey) action = "^(";
    else if (Object.hasOwn(KEYBOARD, key)) action = KEYBOARD[key];
    if (action) {
      event.preventDefault();
      if (action === "delete") {
        setWord("");
        if (calc.at < calc.tokens.length)
          setCalc(press(press(calc, "right", degrees), "back", degrees));
      } else if (action === "back" && word) setWord(word.slice(0, -1));
      else hit(action);
      return;
    }
    if (!/^[a-z]$/i.test(key)) return;
    event.preventDefault();
    const names = Object.keys(WORDS);
    const next = [word + key.toLowerCase(), key.toLowerCase()].find((text) =>
      names.some((name) => name.startsWith(text)),
    );
    if (next && Object.hasOwn(WORDS, next)) hit(WORDS[next]);
    else setWord(next ?? "");
  };
  const paste = (event: React.ClipboardEvent) => {
    event.preventDefault();
    let text = event.clipboardData.getData("text/plain").slice(0, 200);
    if (text.includes(",")) text = text.replaceAll(".", "");
    setCalc(
      [...text].reduce((next, char) => {
        const key = Object.hasOwn(KEYBOARD, char) ? KEYBOARD[char] : char;
        return /^[\d,+−×÷()!%π]$|^\^\($/.test(key)
          ? press(next, key, degrees)
          : next;
      }, calc),
    );
  };
  const place = (event: React.PointerEvent) => {
    const target =
      event.target instanceof Element && event.target.closest("[data-i]");
    let at = calc.tokens.length;
    if (target) {
      const { left, width } = target.getBoundingClientRect();
      at =
        Number(target.getAttribute("data-i")) +
        (event.clientX > left + width / 2 ? 1 : 0);
    }
    setWord("");
    setCalc({ ...calc, at, done: false });
  };

  const button = ({ key, face, name, tone }: Key) => {
    const label =
      key === "angle"
        ? `Ângulos em ${degrees ? "graus" : "radianos"}. Trocar`
        : key === "scientific"
          ? "Calculadora científica"
          : name;
    return (
      <button
        key={key}
        type="button"
        className={`calc-key ${tone ?? ""}`}
        aria-label={label}
        title={key === "angle" || key === "scientific" ? label : undefined}
        aria-pressed={key === "scientific" ? scientific : undefined}
        onClick={() => hit(key)}
      >
        {key === "angle" ? (
          <span className="calc-angle">{degrees ? "graus" : "rad"}</span>
        ) : key === "scientific" ? (
          <SquareFunction size={19} />
        ) : (
          (face ?? key)
        )}
      </button>
    );
  };

  return (
    <div
      className="calculator"
      onKeyDown={typed}
      onPaste={paste}
      onCopy={(event) => {
        if (value === null || !Number.isFinite(value)) return;
        event.preventDefault();
        event.clipboardData.setData("text/plain", format(value, false));
        setCopied(true);
      }}
      // Clicking a key keeps the keyboard in the expression.
      onMouseDown={(event) => {
        event.preventDefault();
        line.current?.focus({ preventScroll: true });
      }}
    >
      <div ref={display} className={`calc-display ${calc.done ? "done" : ""}`}>
        {history.slice(0, calc.done ? -1 : undefined).map((entry, i) => (
          <button
            key={i}
            type="button"
            className="calc-past"
            title="Usar este resultado"
            onClick={() => hit(entry.value)}
          >
            <Expression tokens={entry.tokens} />
            <span className="calc-operator">=</span>
            {format(entry.value)}
          </button>
        ))}
        <div
          ref={line}
          className="calc-line"
          tabIndex={0}
          role="textbox"
          aria-label="Expressão"
          data-autofocus
          onPointerDown={place}
        >
          <div>
            <Expression
              tokens={calc.tokens}
              at={calc.done ? undefined : calc.at}
              word={word}
            />
          </div>
        </div>
        <button
          type="button"
          className="calc-answer"
          aria-live="polite"
          title={answer && "Copiar resultado"}
          disabled={!answer}
          onClick={copy}
        >
          {copied ? "Copiado" : answer}
        </button>
      </div>
      <div className={`calc-keys ${scientific ? "scientific" : ""}`}>
        <div className="calc-more" inert={!scientific}>
          <div className="calc-grid">{SCIENTIFIC.map(button)}</div>
        </div>
        <div className="calc-grid">{BASIC.map(button)}</div>
      </div>
    </div>
  );
}
