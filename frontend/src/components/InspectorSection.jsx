import { ChevronDown } from 'lucide-react';

export default function InspectorSection({ id, title, icon: Icon, open, onToggle, meta, children }) {
  return (
    <section className={`insp-section ${open ? 'is-open' : ''}`} data-section={id}>
      <button
        type="button"
        className="insp-head"
        aria-expanded={open}
        aria-controls={`insp-body-${id}`}
        onClick={() => onToggle(id)}
      >
        <span className="insp-head-left">
          {Icon && <Icon size={14} strokeWidth={1.9} aria-hidden="true" />}
          <span className="insp-title">{title}</span>
        </span>
        <span className="insp-head-right">
          {meta && <span className="insp-meta">{meta}</span>}
          <ChevronDown size={14} className="insp-chevron" aria-hidden="true" />
        </span>
      </button>
      <div className="insp-collapse" id={`insp-body-${id}`}>
        <div className="insp-collapse-inner">
          <div className="insp-body">{children}</div>
        </div>
      </div>
    </section>
  );
}
