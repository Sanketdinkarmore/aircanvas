export default function RangeControl({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
  hint,
  ariaLabel,
}) {
  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  return (
    <div className="range-control">
      {label && (
        <div className="control-head">
          <span className="control-label">{label}</span>
          <span className="control-value">
            {value}
            {unit}
          </span>
        </div>
      )}
      <input
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel || label}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--fill': `${pct}%` }}
      />
      {hint && <p className="control-hint">{hint}</p>}
    </div>
  );
}
