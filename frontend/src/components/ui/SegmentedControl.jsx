export default function SegmentedControl({ options, value, onChange, ariaLabel }) {
  return (
    <div className="segmented" role="group" aria-label={ariaLabel}>
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.title || undefined}
            aria-pressed={active}
            className={`segmented-item ${active ? 'is-active' : ''}`}
            onClick={() => onChange(opt.value)}
          >
            {Icon && <Icon size={14} strokeWidth={2} aria-hidden="true" />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
