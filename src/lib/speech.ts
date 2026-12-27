import { useCallback, useEffect, useRef, useState } from "react";

// Not in the TypeScript library yet: only what is used here.
interface Recognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult:
    | ((event: {
        results: ArrayLike<
          ArrayLike<{ transcript: string }> & { isFinal: boolean }
        >;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
}
type Maker = new () => Recognition;
const maker = () => {
  const scope = window as unknown as Record<string, Maker | undefined>;
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
};
export interface Heard {
  sure: string;
  guess: string;
}
const silence: Heard = { sure: "", guess: "" };

/** Listens while the finger is down. Without a microphone, the caller opens the keyboard. */
export function useSpeech(onUnavailable: () => void) {
  const [heard, setHeard] = useState<Heard | null>(null);
  const live = useRef<{
    recognition: Recognition;
    text: string;
    done: (text: string) => void;
    ended: Promise<string>;
  } | null>(null);
  const start = useCallback(() => {
    const Recognizer = maker();
    if (!Recognizer) {
      onUnavailable();
      return false;
    }
    live.current?.recognition.abort();
    const recognition = new Recognizer();
    let done!: (text: string) => void;
    const ended = new Promise<string>((resolve) => (done = resolve));
    const turn = { recognition, text: "", done, ended };
    live.current = turn;
    recognition.lang = "pt-BR";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = ({ results }) => {
      let sure = "";
      let guess = "";
      for (const result of Array.from(results))
        if (result.isFinal) sure += result[0].transcript;
        else guess += result[0].transcript;
      turn.text = `${sure}${guess}`.trim();
      if (live.current === turn) setHeard({ sure, guess });
    };
    recognition.onerror = ({ error }) => {
      if (live.current !== turn || error === "no-speech" || error === "aborted")
        return;
      // Refused, or a browser that has the name but not the service.
      live.current = null;
      setHeard(null);
      done("");
      onUnavailable();
    };
    recognition.onend = () => done(turn.text);
    try {
      recognition.start();
    } catch {
      live.current = null;
      onUnavailable();
      return false;
    }
    setHeard(silence);
    return true;
  }, [onUnavailable]);
  const stop = useCallback(async () => {
    const turn = live.current;
    if (!turn) return "";
    turn.recognition.stop();
    // The last word arrives after the stop, but never waits for long.
    const text = await Promise.race([
      turn.ended,
      new Promise<string>((resolve) =>
        setTimeout(() => resolve(turn.text), 1500),
      ),
    ]);
    if (live.current !== turn) return "";
    live.current = null;
    setHeard(null);
    return text;
  }, []);
  const cancel = useCallback(() => {
    live.current?.recognition.abort();
    live.current = null;
    setHeard(null);
  }, []);
  useEffect(() => cancel, [cancel]);
  return { heard, start, stop, cancel };
}
