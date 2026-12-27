import { useEffect, useRef } from "react";
import { Camera, Map as MapIcon } from "lucide-react";
import type { Heard } from "./lib/speech";

/** Paper, voice and map: the whole interface of the phone. */
export function PhoneBar({
  onCamera,
  onTalk,
  onRelease,
  onMap,
  mapOpen = false,
  mapLabel,
}: {
  onCamera?: () => void;
  onTalk: () => void;
  /** `held` tells a long press from a tap, which keeps listening. */
  onRelease: (held: boolean) => void;
  onMap: () => void;
  mapOpen?: boolean;
  mapLabel: string;
}) {
  return (
    <div className="phone-bar">
      <button
        aria-label="Fotografar um papel"
        onClick={onCamera}
        disabled={!onCamera}
      >
        <Camera size={26} strokeWidth={1.7} />
      </button>
      <PhoneTalk onTalk={onTalk} onRelease={onRelease} />
      <button aria-label={mapLabel} aria-pressed={mapOpen} onClick={onMap}>
        <MapIcon size={26} strokeWidth={1.7} />
      </button>
    </div>
  );
}

export function PhoneTalk({
  onTalk,
  onRelease,
}: {
  onTalk: () => void;
  onRelease: (held: boolean) => void;
}) {
  const release = useRef(onRelease);
  useEffect(() => {
    release.current = onRelease;
  });
  return (
    <button
      className="phone-talk"
      aria-label="Falar"
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={() => {
        const down = performance.now();
        onTalk();
        // The finger may lift anywhere on the screen.
        const up = () => {
          window.removeEventListener("pointerup", up);
          window.removeEventListener("pointercancel", up);
          release.current(performance.now() - down > 450);
        };
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", up);
      }}
      onClick={(event) => {
        // From a keyboard or a screen reader there is no finger to hold.
        if (event.detail === 0) onTalk();
      }}
    >
      <svg viewBox="0 0 64 24" width="62" height="24" aria-hidden="true">
        <path d="M4 15C14 4 28 2 35 9s-1 14-5 9 8-11 30-7" />
      </svg>
    </button>
  );
}

/** The blue line answers the voice: every new word makes it jump. */
export function Listening({
  heard,
  hint = "Pode falar",
  onStop,
}: {
  heard: Heard;
  hint?: string;
  onStop?: () => void;
}) {
  const line = useRef<SVGPathElement>(null);
  const size = `${heard.sure}${heard.guess}`.length;
  const push = useRef(0);
  useEffect(() => {
    push.current = 1;
  }, [size]);
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let force = 0.25;
    const draw = (time: number) => {
      push.current *= 0.965;
      force += (Math.max(0.25, push.current) - force) * 0.12;
      const width = line.current?.ownerSVGElement?.clientWidth ?? 390;
      let path = "";
      for (let x = -6; x <= width + 6; x += 4) {
        const bell = Math.exp(-(((x - width / 2) / (width * 0.27)) ** 2));
        const y =
          48 +
          Math.sin(x / 9 - time / 70) *
            30 *
            bell *
            force *
            (0.55 + 0.45 * Math.sin(x / 27 + time / 210)) +
          Math.sin(x / 60 + time / 500) * 5;
        path += `${path ? "L" : "M"}${x} ${y.toFixed(1)}`;
      }
      line.current?.setAttribute("d", path);
      if (!still) frame = requestAnimationFrame(draw);
    };
    draw(0);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="phone-listening" onClick={onStop}>
      <p aria-live="polite">
        {size ? (
          <>
            {heard.sure}
            <span>{heard.guess}</span>
          </>
        ) : (
          <span>{hint}</span>
        )}
      </p>
      <svg aria-hidden="true">
        <path ref={line} />
      </svg>
      {onStop && (
        <button className="sr-only" onClick={onStop}>
          Pronto
        </button>
      )}
    </div>
  );
}

/** The same order, typed. It is also where the keyboard dictation lands. */
export function PhoneWriter({
  placeholder,
  onSend,
  onClose,
}: {
  placeholder: string;
  onSend: (text: string) => void;
  onClose: () => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  return (
    <>
      <button className="phone-shade" aria-label="Fechar" onClick={onClose} />
      <form
        className="phone-card phone-writer"
        onSubmit={(event) => {
          event.preventDefault();
          const text = field.current!.value.trim();
          if (text) onSend(text);
        }}
      >
        <textarea
          ref={field}
          autoFocus
          rows={3}
          maxLength={8000}
          aria-label="Pedido"
          placeholder={placeholder}
          enterKeyHint="send"
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey) return;
            event.preventDefault();
            event.currentTarget.form!.requestSubmit();
          }}
        />
        <button>Pedir</button>
      </form>
    </>
  );
}
