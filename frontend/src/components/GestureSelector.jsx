import { Check } from 'lucide-react';
import { GESTURE_MODES } from '../data/mockData';

const TUBES = {
  point: ['M54 46 V35', 'M63 47 V38', 'M42 46 V19', 'M28 58 L15 51'],
  pinch: ['M54 46 V35', 'M63 47 V38', 'M45 46 C45 32 40 24 34 22', 'M26 56 C13 46 18 28 34 22'],
};

const TIPS = {
  point: { cx: 42, cy: 19 },
  pinch: { cx: 34, cy: 22 },
};

function HandIllustration({ mode }) {
  const tubes = TUBES[mode];
  const tip = TIPS[mode];

  return (
    <svg viewBox="0 0 80 80" className="hand-svg" aria-hidden="true">
      <g className="hand-tubes hand-tubes--outer">
        {tubes.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      <g className="hand-tubes hand-tubes--inner">
        {tubes.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      <rect className="hand-palm" x="24" y="40" width="44" height="34" rx="15" />
      <circle className="hand-tip" cx={tip.cx} cy={tip.cy} r="4.2" />
    </svg>
  );
}

export default function GestureSelector({ mode, onChange }) {
  const active = GESTURE_MODES.find((m) => m.id === mode) || GESTURE_MODES[0];

  return (
    <div className="gesture-selector">
      <div className="gesture-cards" role="group" aria-label="Gesture drawing mode">
        {GESTURE_MODES.map((item) => {
          const isActive = item.id === mode;
          return (
            <button
              key={item.id}
              type="button"
              className={`gesture-card ${isActive ? 'is-active' : ''}`}
              aria-pressed={isActive}
              onClick={() => onChange(item.id)}
            >
              <span className="gesture-art">
                <HandIllustration mode={item.id} />
              </span>
              <span className="gesture-copy">
                <span className="gesture-name-row">
                  <span className="gesture-name">{item.name}</span>
                  <span className="gesture-radio" aria-hidden="true">
                    {isActive && <Check size={10} strokeWidth={3.2} />}
                  </span>
                </span>
                <span className="gesture-desc">{item.description}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="gesture-legend" aria-live="polite">
        <span className="legend-chip">
          <span className="legend-key legend-key--draw">Draw</span>
          {active.drawHint}
        </span>
        <span className="legend-chip">
          <span className="legend-key">Lift</span>
          {active.liftHint}
        </span>
      </div>
    </div>
  );
}
