import { ReactNode, useEffect, useRef } from "react";

interface Props {
  readonly children: ReactNode;
  readonly label: string;
  readonly onClose: () => void;
  readonly className?: string;
}

const openDialogs: HTMLDialogElement[] = [];

export default function Modal({ children, label, onClose, className = "modal" }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    if (!dialog) return;
    dialog.showModal();
    openDialogs.push(dialog);
    const firstControl = contentRef.current?.querySelector<HTMLElement>(
      "input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href]",
    );
    (firstControl ?? contentRef.current)?.focus();
    return () => {
      const wasTopmost = openDialogs.at(-1) === dialog;
      const index = openDialogs.indexOf(dialog);
      if (index !== -1) openDialogs.splice(index, 1);
      dialog.close();
      const remainingDialog = openDialogs.at(-1);
      if (wasTopmost && previousFocus instanceof HTMLElement && previousFocus.isConnected
          && (!remainingDialog || remainingDialog.contains(previousFocus))) {
        previousFocus.focus();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="modal-overlay"
      aria-label={label}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      style={{ margin: 0, border: 0, width: "100%", height: "100%", maxWidth: "none", maxHeight: "none", boxSizing: "border-box", color: "inherit" }}
    >
      <button
        className="no-print"
        type="button"
        tabIndex={-1}
        aria-label="Cerrar diálogo"
        onClick={onClose}
        style={{ position: "absolute", inset: 0, zIndex: -1, width: "100%", height: "100%", border: 0, borderRadius: 0, padding: 0, background: "transparent", cursor: "default" }}
      />
      <div ref={contentRef} className={className} tabIndex={-1}>
        {children}
      </div>
    </dialog>
  );
}
