import { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { TimerRing } from "./TimerRing";
import {
  ROUNDS,
  clock,
  hold,
  parseDuration,
  reset,
  secondsOf,
  skipPause,
} from "./lib/timer";
import type { Mode } from "./lib/timer";
import { setTimer, startTimer, useTimer } from "./lib/timerStore";
import { playChime } from "./lib/chime";

const MODES: [Mode, string][] = [
  ["focus", "Pomodoro"],
  ["timer", "Timer"],
  ["stopwatch", "Cronômetro"],
];
const PRESETS = [5, 10, 15, 30, 45];

/** "25" means minutes; "1:30" means one minute and a half. */
function DurationInput({
  value,
  label,
  placeholder,
  onCommit,
  onEnter,
}: {
  value: string;
  label: string;
  placeholder?: string;
  onCommit: (ms: number | null) => void;
  onEnter?: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const duration = parseDuration(draft);
    if (duration || !draft.trim()) onCommit(duration);
    setDraft(null);
  };
  return (
    <input
      inputMode="numeric"
      autoComplete="off"
      maxLength={8}
      aria-label={label}
      title="Minutos, ou minutos:segundos"
      placeholder={placeholder}
      value={draft ?? value}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(event.target.value.replace(/[^\d:]/g, ""))}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        commit();
        if (onEnter) onEnter();
        else event.currentTarget.blur();
      }}
    />
  );
}

export function StudyTimer() {
  const { timer, now } = useTimer();
  const [permission, setPermission] = useState(() =>
    "Notification" in window ? Notification.permission : "denied",
  );
  const { mode, active } = timer;
  const running = timer.startedAt !== null;
  const pausing = mode === "focus" && timer.phase === "pause";
  const time = clock(secondsOf(timer, now));
  const status = pausing
    ? "Pausa"
    : active && !running
      ? "Parado"
      : mode === "focus"
        ? "Foco"
        : mode === "stopwatch" && active && timer.alertAt && !timer.alerted
          ? `Aviso em ${clock(timer.alertAt / 1000)}`
          : "";

  return (
    <div className="study-timer">
      <div className="segments" role="group" aria-label="Modo" inert={active}>
        {MODES.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={mode === key}
            onClick={() => setTimer((t) => ({ ...reset(t), mode: key }))}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="timer-face">
        <TimerRing timer={timer} now={now} size={196} />
        <div>
          {mode === "timer" && !active ? (
            <DurationInput
              label="Duração"
              value={time}
              onCommit={(ms) => ms && setTimer((t) => ({ ...t, duration: ms }))}
              onEnter={startTimer}
            />
          ) : (
            <time role="timer">{time}</time>
          )}
          <span className="timer-status">{status}</span>
          {mode === "focus" && (
            <span
              className="timer-rounds"
              role="img"
              aria-label={`${timer.round} de ${ROUNDS} focos concluídos`}
            >
              {Array.from({ length: ROUNDS }, (_, i) => (
                <i
                  key={i}
                  className={
                    i < timer.round + (pausing ? 1 : 0) ? "done" : undefined
                  }
                />
              ))}
            </span>
          )}
        </div>
      </div>

      <div className="timer-options">
        {active ? (
          permission === "default" && (
            <button
              type="button"
              className="timer-link"
              onClick={() =>
                void Notification.requestPermission().then(setPermission)
              }
            >
              Avisar também fora desta aba
            </button>
          )
        ) : mode === "focus" ? (
          ([25, 50] as const).map((rhythm) => (
            <button
              key={rhythm}
              type="button"
              aria-pressed={timer.rhythm === rhythm}
              onClick={() => setTimer((t) => ({ ...t, rhythm }))}
            >
              {rhythm} + {rhythm / 5} min
            </button>
          ))
        ) : mode === "timer" ? (
          PRESETS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              aria-label={`${minutes} minutos`}
              aria-pressed={timer.duration === minutes * 60_000}
              onClick={() =>
                setTimer((t) => ({ ...t, duration: minutes * 60_000 }))
              }
            >
              {minutes}
            </button>
          ))
        ) : (
          <label>
            Avisar aos
            <DurationInput
              label="Avisar ao chegar em"
              value={timer.alertAt ? clock(timer.alertAt / 1000) : ""}
              placeholder="25:00"
              onCommit={(alertAt) => setTimer((t) => ({ ...t, alertAt }))}
            />
          </label>
        )}
      </div>

      <div className="timer-actions">
        <button
          type="button"
          className="timer-sound"
          aria-label={timer.sound ? "Silenciar aviso" : "Ligar som do aviso"}
          title={timer.sound ? "Silenciar aviso" : "Ligar som do aviso"}
          onClick={() => {
            if (!timer.sound) playChime("mark");
            setTimer((t) => ({ ...t, sound: !t.sound }));
          }}
        >
          {timer.sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
        {pausing ? (
          <button
            type="button"
            className="timer-main quiet"
            onClick={() => setTimer(skipPause)}
          >
            Pular pausa
          </button>
        ) : running ? (
          <button
            type="button"
            className="timer-main quiet"
            onClick={() => setTimer((t) => hold(t, Date.now()))}
          >
            Pausar
          </button>
        ) : (
          <button
            type="button"
            className="timer-main"
            data-autofocus
            onClick={startTimer}
          >
            {active ? "Continuar" : "Iniciar"}
          </button>
        )}
        {active && (
          <button
            type="button"
            className="timer-end"
            onClick={() => setTimer(reset)}
          >
            {mode === "stopwatch" ? "Zerar" : "Encerrar"}
          </button>
        )}
      </div>
    </div>
  );
}
