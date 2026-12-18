import { useEffect } from 'react';
import { Info } from 'lucide-react';

export default function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(onDismiss, 3400);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  return (
    <div className="toast" role="status" aria-live="polite" key={toast.id}>
      <Info size={15} strokeWidth={1.9} className="toast-icon" aria-hidden="true" />
      <span>{toast.message}</span>
    </div>
  );
}
