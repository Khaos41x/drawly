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
  start,
} from "./lib/timer";
import type { Mode } from "./lib/timer";
import { setTimer, useTimer } from "./lib/timerStore";
import {
  control,
  isRunning,
  joinGroup,
  leaveGroup,
  useGroup,
} from "./lib/groupTimer";
import { playChime, prepareChime } from "./lib/chime";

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

function startTimer() {
  prepareChime();
  control((timer) => start(timer, Date.now()));
}

export function StudyTimer() {
  const { timer, now } = useTimer();
  const group = useGroup();
  const { space, joining, error } = group;
  const others = group.others && isRunning(group.others) ? group.others : null;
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
            onClick={() =>
              setTimer((t) => ({
                ...reset(t),
                mode: key,
                group: key === "stopwatch" ? null : t.group,
              }))
            }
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

      {(timer.group || (space && (others || mode !== "stopwatch"))) && (
        <label className="timer-group">
          <span>
            <strong className="truncate">
              {others && !timer.group
                ? "O grupo está estudando"
                : "Estudar junto"}
            </strong>
            <small className="truncate">
              {timer.group
                ? "Os botões valem para todos"
                : others
                  ? `Começou com ${others.nome}`
                  : `Com quem está em ${space?.nome}`}
            </small>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={!!timer.group || joining}
            onChange={(event) => {
              if (!event.target.checked) leaveGroup();
              else if (space) {
                prepareChime();
                void joinGroup(space.id);
              }
            }}
          />
        </label>
      )}
      {error && (
        <p className="timer-error" role="alert">
          {error}
        </p>
      )}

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
            onClick={() => control(skipPause)}
          >
            Pular pausa
          </button>
        ) : running ? (
          <button
            type="button"
            className="timer-main quiet"
            onClick={() => control((t) => hold(t, Date.now()))}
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
            onClick={() => control(reset)}
          >
            {mode === "stopwatch" ? "Zerar" : "Encerrar"}
          </button>
        )}
      </div>
    </div>
  );
}
