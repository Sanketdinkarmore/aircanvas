import { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';

export default function ArtworkNameDialog({
  title,
  description,
  initialValue = '',
  confirmLabel = 'Save',
  onConfirm,
  onCancel,
}) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const handleSubmit = (event) => {
    event.preventDefault();
    const name = value.trim();
    if (!name) {
      setError('Enter a name for this artwork.');
      inputRef.current?.focus();
      return;
    }
    onConfirm(name.slice(0, 80));
  };

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onCancel}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="name-dialog-title"
        onSubmit={handleSubmit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span className="dialog-icon dialog-icon--accent" aria-hidden="true">
          <Pencil size={18} strokeWidth={1.9} />
        </span>
        <h2 id="name-dialog-title" className="dialog-title">
          {title}
        </h2>
        {description && <p className="dialog-text">{description}</p>}
        <label className="dialog-label" htmlFor="artwork-name-input">
          Artwork name
        </label>
        <input
          id="artwork-name-input"
          ref={inputRef}
          className="dialog-input"
          type="text"
          value={value}
          maxLength={80}
          placeholder="My drawing"
          autoComplete="off"
          onChange={(event) => {
            setValue(event.target.value);
            if (error) setError('');
          }}
        />
        {error && (
          <p className="dialog-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn-primary">
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
