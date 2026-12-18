import Switch from './ui/Switch';
import { DOODLE_LIBRARY, doodleSvgPath } from '../utils/doodles';

export default function DoodlePicker({ enabled, onEnabledChange, color }) {
  return (
    <div className="doodle-picker">
      <div className="switch-row">
        <span className="switch-row-label">
          <span>Hand-sign doodles</span>
          <span className="switch-row-hint">Hold a sign to stamp a doodle</span>
        </span>
        <Switch checked={enabled} onChange={onEnabledChange} label="Enable hand-sign doodles" />
      </div>

      <p className="panel-note">
        Turn on the camera, then hold a sign for about 0.7 seconds. The doodle appears where your
        hand is and uses your brush color. Each doodle is one Undo step.
      </p>

      <ul className="doodle-grid" aria-label="Doodle library">
        {DOODLE_LIBRARY.map((doodle) => (
          <li key={doodle.id} className={`doodle-card ${enabled ? '' : 'is-dim'}`}>
            <span className="doodle-art" aria-hidden="true">
              <svg
                viewBox="0 0 100 100"
                className="doodle-svg"
                style={{ color: enabled ? color : undefined }}
              >
                <path
                  d={doodleSvgPath(doodle)}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="doodle-copy">
              <span className="doodle-name">{doodle.name}</span>
              <span className="doodle-sign">{doodle.signLabel}</span>
              <span className="doodle-hint">{doodle.signHint}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
