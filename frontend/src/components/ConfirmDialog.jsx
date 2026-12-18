import { useEffect } from 'react';
import { Trash2 } from 'lucide-react';

export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  icon: Icon = Trash2,
  tone = 'danger',
}) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onCancel}>
      <div
        className="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        aria-describedby="dialog-desc"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <span className={`dialog-icon ${tone === 'accent' ? 'dialog-icon--accent' : ''}`} aria-hidden="true">
          <Icon size={18} strokeWidth={1.9} />
        </span>
        <h2 id="dialog-title" className="dialog-title">
          {title}
        </h2>
        <p id="dialog-desc" className="dialog-text">
          {message}
        </p>
        <div className="dialog-actions">
          <button type="button" className="btn-ghost" onClick={onCancel} autoFocus>
            {cancelLabel}
          </button>
          <button type="button" className="btn-danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
