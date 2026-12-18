import { Bug } from 'lucide-react';
import InspectorSection from './InspectorSection';
import Switch from './ui/Switch';
import { GESTURE_MODES } from '../data/mockData';
import { backendInfo, formatPoint, gestureLabel } from '../utils/tracking';
import { useTrackingSnapshot } from '../hooks/useTrackingSnapshot';

const CAMERA_STATUS_LABELS = {
  idle: 'Off',
  requesting: 'Requesting permission',
  live: 'Live preview',
  error: 'Error',
};

/* Only mounted while debug mode is on and the section is open, so live
   telemetry does not re-render hidden UI. */
function DebugTelemetry({ camera, backend, gestureMode }) {
  const snapshot = useTrackingSnapshot();
  const live = backend.isConnected ? snapshot : null;
  const modeId = live?.mode || gestureMode;
  const modeName = (GESTURE_MODES.find((m) => m.id === modeId) || GESTURE_MODES[0]).name;
  const backendStatus = backendInfo(backend.status);
  const confidence =
    live && typeof live.tracking_confidence === 'number'
      ? `${Math.round(live.tracking_confidence * 100)}%`
      : '—';

  const stats = [
    { k: 'FPS', v: live ? live.fps.toFixed(1) : '—' },
    { k: 'Confidence', v: live ? confidence : '—' },
    {
      k: 'Hand',
      v: live ? (live.hand_detected ? 'Detected' : 'Not detected') : '—',
      tone: live?.hand_detected ? 'ok' : '',
    },
    { k: 'Gesture', v: live ? gestureLabel(live.gesture) : '—' },
    {
      k: 'Drawing',
      v: live ? (live.drawing_active ? 'Active' : 'Idle') : 'Idle',
      tone: live?.drawing_active ? 'accent' : '',
    },
    { k: 'Landmarks', v: live ? String(live.landmarks?.length ?? 0) : '—' },
  ];

  return (
    <div className="debug-panel">
      <div className="debug-stats">
        {stats.map((s) => (
          <div key={s.k} className={`debug-stat ${s.tone ? `tone-${s.tone}` : ''}`}>
            <span className="debug-stat-key">{s.k}</span>
            <span className="debug-stat-val">{s.v}</span>
          </div>
        ))}
      </div>

      <div className="kv-list">
        <div className="kv-row">
          <span className="kv-key">Mode</span>
          <span className="kv-val">{modeName}</span>
        </div>
        <div className="kv-row">
          <span className="kv-key">Index tip</span>
          <span className="kv-val">{formatPoint(live?.index_tip)}</span>
        </div>
        <div className="kv-row">
          <span className="kv-key">Thumb tip</span>
          <span className="kv-val">{formatPoint(live?.thumb_tip)}</span>
        </div>
        <div className="kv-row">
          <span className="kv-key">Frame</span>
          <span className="kv-val">
            {live?.frame_size ? `${live.frame_size.width} × ${live.frame_size.height}` : '—'}
          </span>
        </div>
        <div className="kv-row">
          <span className="kv-key">Processing</span>
          <span className="kv-val">
            {live && typeof live.processing_ms === 'number'
              ? `${live.processing_ms.toFixed(1)} ms`
              : '—'}
          </span>
        </div>
        <div className="kv-row">
          <span className="kv-key">Round trip</span>
          <span className="kv-val">
            {live && typeof live.client_latency_ms === 'number'
              ? `${Math.round(live.client_latency_ms)} ms`
              : '—'}
          </span>
        </div>
        <div className="kv-row">
          <span className="kv-key">Camera</span>
          <span className="kv-val">{CAMERA_STATUS_LABELS[camera.status] || 'Off'}</span>
        </div>
        <div className="kv-row">
          <span className="kv-key">Backend</span>
          <span className="kv-val">
            <span className={`kv-val-dot ${backendStatus.dot}`} aria-hidden="true" />
            {backendStatus.label}
          </span>
        </div>
        {backend.error && (
          <div className="kv-row">
            <span className="kv-key">Last error</span>
            <span className="kv-val">{backend.error.code}</span>
          </div>
        )}
      </div>

      {backend.error && (
        <p className="panel-note tracking-error-text" role="status">
          {backend.error.message}
        </p>
      )}

      {backend.status === 'error' && (
        <button type="button" className="mini-btn tracking-retry" onClick={backend.reconnect}>
          Reconnect
        </button>
      )}

      <p className="panel-note">
        {live
          ? 'Live telemetry from the Python backend. Hand drawing uses this data on the canvas.'
          : camera.isOn
            ? 'Camera is live. Tracking data appears here after the backend connects.'
            : 'Start the camera to connect to the backend and see live tracking data.'}
      </p>
    </div>
  );
}

export default function DebugPanel({
  open,
  onToggle,
  debugMode,
  onToggleDebug,
  camera,
  backend,
  gestureMode,
}) {
  return (
    <InspectorSection
      id="debug"
      title="Debug"
      icon={Bug}
      open={open}
      onToggle={onToggle}
      meta={debugMode ? 'On' : 'Off'}
    >
      <div className="switch-row">
        <span className="switch-row-label">
          <span>Debug mode</span>
          <span className="switch-row-hint">Show tracking data and FPS</span>
        </span>
        <Switch checked={debugMode} onChange={onToggleDebug} label="Debug mode" />
      </div>

      {debugMode ? (
        open ? (
          <DebugTelemetry camera={camera} backend={backend} gestureMode={gestureMode} />
        ) : null
      ) : (
        <p className="panel-hint">
          Turn on debug mode to inspect hand landmarks, gesture state, FPS and confidence.
        </p>
      )}
    </InspectorSection>
  );
}
