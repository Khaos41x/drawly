import { Timer as TimerIcon } from "lucide-react";
import { elapsedOf, targetOf } from "./lib/timer";
import type { Timer } from "./lib/timer";

/** The same ring in the corner button and, larger, around the time. */
export function TimerRing({
  timer,
  now,
  size,
}: {
  timer: Timer;
  now: number;
  size: number;
}) {
  const small = size < 40;
  const target = targetOf(timer);
  if (small && (!timer.active || !target)) return <TimerIcon size={size} />;
  const stroke = small ? 2.5 : 4;
  const radius = (size - stroke) / 2;
  const done = target ? Math.min(1, elapsedOf(timer, now) / target) : 0;
  // A countdown empties the ring; the stopwatch fills it up to the sign.
  const shown = timer.mode === "stopwatch" ? done : 1 - done;
  return (
    <svg
      className="timer-ring"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      fill="none"
      strokeWidth={stroke}
      aria-hidden="true"
    >
      <circle cx={size / 2} cy={size / 2} r={radius} className="track" />
      {shown > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          pathLength={1}
          strokeDasharray={`${shown} 1`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
    </svg>
  );
}
