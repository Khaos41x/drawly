import { useEffect } from "react";
import { X } from "lucide-react";
import { dismissNotice, useTimer } from "./lib/timerStore";

/** Shown over any screen, so the end of a focus is never missed. */
export function TimerNotice() {
  const { notice } = useTimer();
  useEffect(() => {
    if (!notice) return;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    // It only starts to leave once someone is here to have seen it.
    const wait = () => {
      clearTimeout(timeout);
      if (!document.hidden) timeout = setTimeout(dismissNotice, 9000);
    };
    wait();
    document.addEventListener("visibilitychange", wait);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", wait);
    };
  }, [notice]);
  return (
    <div className="timer-notice-area" role="status">
      {notice && (
        <div className="timer-notice">
          <img src="/brand/drawly-icon.svg" alt="" width={38} height={38} />
          <div>
            <strong>{notice.title}</strong>
            <span>{notice.body}</span>
          </div>
          {notice.join && (
            <button
              type="button"
              onClick={() => {
                notice.join?.();
                dismissNotice();
              }}
            >
              Entrar
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label="Fechar aviso"
            onClick={dismissNotice}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
