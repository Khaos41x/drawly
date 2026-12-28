import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export function Dialog({
  title,
  busy,
  className = "",
  onClose,
  children,
}: {
  title: string;
  busy?: boolean;
  className?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const outside = useRef(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const still = (event: React.SyntheticEvent) => event.stopPropagation();
  // Out of the editor, whose styles and shortcuts are not for this window.
  return createPortal(
    <dialog
      ref={dialog}
      className={`action-dialog ${className}`}
      aria-labelledby={id}
      onKeyDown={still}
      onKeyUp={still}
      onPaste={still}
      onCopy={still}
      onCut={still}
      onContextMenu={still}
      onPointerDown={(event) => {
        event.stopPropagation();
        outside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (outside.current && event.target === event.currentTarget && !busy)
          onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="dialog-body">
        <div className="dialog-heading">
          <h2 id={id}>{title}</h2>
          <button
            className="icon-button"
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}
