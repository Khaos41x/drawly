import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { ArrowUp, ImagePlus, Square, X } from "lucide-react";
import { AI_NAME } from "./lib/ai";
import { pictureOf, toJpeg, useDraft } from "./lib/draft";

/** Picks a picture from outside, such as an idea that needs one. */
export interface FieldHandle {
  pickPhoto: () => void;
  focus: () => void;
}

/** Where a message to Otto is written, in the panel and on his page. */
export function AiField({
  place,
  placeholder,
  context,
  tools,
  onSend,
  onStop,
  onRecall,
  handle,
}: {
  /** Each place keeps its own unsent words. */
  place: string;
  placeholder: string;
  context?: ReactNode;
  tools?: ReactNode;
  /** True when it went, and the field is emptied. */
  onSend: (text: string, photo: string) => Promise<boolean>;
  onStop?: () => void;
  /** The last thing asked, for the up arrow. */
  onRecall?: () => string | undefined;
  handle?: Ref<FieldHandle>;
}) {
  const [{ text, photo }, write] = useDraft(place);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (!field.current) return;
    field.current.style.height = "auto";
    field.current.style.height = `${Math.min(220, field.current.scrollHeight)}px`;
  }, [text]);
  useImperativeHandle(handle, () => ({
    pickPhoto: () => file.current?.click(),
    focus: () => field.current?.focus(),
  }));
  const ready = !!(text.trim() || photo);
  const send = async () => {
    if (!ready || sending) return;
    setSending(true);
    if (
      await onSend(
        text.trim().slice(0, 8000) || "Copie esta imagem para o quadro",
        photo,
      )
    )
      write({ text: "", photo: "" });
    setSending(false);
    field.current?.focus();
  };
  const attach = (picture?: File | null) => {
    if (!picture) return;
    setProblem("");
    toJpeg(picture)
      .then((next) => {
        write({ photo: next });
        field.current?.focus();
      })
      .catch(() => setProblem("Não consegui abrir essa imagem."));
  };
  return (
    <form
      className="ai-composer"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
      onPaste={(event) => {
        const picture = pictureOf(event.clipboardData.files);
        if (!picture) return;
        event.preventDefault();
        attach(picture);
      }}
    >
      {(context || photo) && (
        <div className="ai-context">
          {photo && (
            <span className="ai-photo">
              <img src={`data:image/jpeg;base64,${photo}`} alt="Sua imagem" />
              <button
                type="button"
                aria-label="Tirar imagem"
                onClick={() => write({ photo: "" })}
              >
                <X size={12} />
              </button>
            </span>
          )}
          {context}
        </div>
      )}
      <textarea
        ref={field}
        rows={1}
        maxLength={8000}
        aria-label={`Mensagem para o ${AI_NAME}`}
        placeholder={
          photo ? "Diga o que fazer com a imagem, ou só envie" : placeholder
        }
        value={text}
        onChange={(event) => write({ text: event.target.value })}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "ArrowUp" && !text) {
            const last = onRecall?.();
            if (!last) return;
            event.preventDefault();
            return write({ text: last });
          }
          if (event.key !== "Enter" || event.shiftKey) return;
          event.preventDefault();
          void send();
        }}
      />
      {problem && (
        <p className="ai-note error" role="alert">
          {problem}
        </p>
      )}
      <div className="ai-bar">
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            attach(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          className="icon-button"
          aria-label="Mandar uma imagem"
          title="Mandar uma imagem. Também dá para colar ou arrastar"
          onClick={() => file.current?.click()}
        >
          <ImagePlus size={17} />
        </button>
        {tools}
        {onStop && !ready ? (
          <button
            type="button"
            className="ai-send"
            aria-label="Parar"
            title="Parar"
            onClick={onStop}
          >
            <Square size={12} fill="currentColor" aria-hidden="true" />
          </button>
        ) : (
          <button
            className="ai-send"
            aria-label="Enviar"
            title="Enviar"
            disabled={!ready || sending}
          >
            <ArrowUp size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </form>
  );
}
