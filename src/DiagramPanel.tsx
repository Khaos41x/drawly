import { useEffect, useRef, useState } from "react";
import { SidePanel } from "./SidePanel";
import {
  diagramOf,
  diagramText,
  putDiagram,
  showElements,
} from "./lib/diagramScene";
import { friendlyError } from "./lib/supabase";
import { useStudio } from "./studioContext";

const example =
  "(Cliente) > Site\nSite > *API da loja*: pedido\nAPI da loja > Postgres";

/** Text on the left, drawing on the right, one line at a time. */
export default function DiagramPanel() {
  const { api, setPanel } = useStudio();
  // Opens the selected diagram, or starts another one.
  const [initial] = useState(() => {
    const elements = api?.getSceneElements() ?? [];
    const selected = api?.getAppState().selectedElementIds ?? {};
    const id = diagramOf(
      elements.find((element) => selected[element.id] && diagramOf(element)),
    );
    const text = id && diagramText(elements, id);
    return text === undefined || !id
      ? { id: `d${crypto.randomUUID().slice(0, 8)}`, text: "" }
      : { id, text };
  });
  const [text, setText] = useState(initial.text);
  const [error, setError] = useState("");
  const drawn = useRef(initial.text);
  const seen = useRef(false);
  useEffect(() => {
    if (!api || text === drawn.current) return;
    const timer = setTimeout(() => {
      drawn.current = text;
      putDiagram(api, text, initial.id)
        .then((elements) => {
          setError("");
          if (!elements.length) return;
          if (!seen.current) showElements(api, elements);
          seen.current = true;
        })
        .catch((cause: unknown) => setError(friendlyError(cause)));
    }, 350);
    return () => clearTimeout(timer);
  }, [api, text, initial.id]);
  const lines = text.split("\n");
  while (lines.length < 6) lines.push("");
  return (
    <SidePanel
      title="Diagrama por texto"
      side="left"
      onClose={() => setPanel(null)}
    >
      <div className="diagram-editor">
        <div className="diagram-lines" aria-hidden="true">
          {lines.map((line, index) => (
            <div key={index}>{line || " "}</div>
          ))}
        </div>
        <textarea
          autoFocus
          spellCheck={false}
          aria-label="Texto do diagrama"
          placeholder={example}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <footer className="diagram-help">
        <strong>Como escrever</strong>
        <p>
          Um nome vira caixa. O sinal &gt; vira seta. Depois dos dois pontos vai
          o nome da seta.
        </p>
        <dl>
          <dt>(Cliente)</dt>
          <dd>elipse</dd>
          <dt>Pagou?</dt>
          <dd>decisão</dd>
          <dt>*API*</dt>
          <dd>destaque</dd>
          <dt>A --&gt; B</dt>
          <dd>tracejada</dd>
          <dt>Dados {"{ }"}</dt>
          <dd>grupo</dd>
        </dl>
        <p>
          Peça o ícone por escrito: <code>Site com ícone em cima</code>. Vale
          também embaixo, à esquerda, à direita ou sem ícone.
        </p>
        {!text && (
          <button className="secondary" onClick={() => setText(example)}>
            Usar um exemplo
          </button>
        )}
      </footer>
    </SidePanel>
  );
}
