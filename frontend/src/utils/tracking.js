// Labels and state helpers shared by the camera panel, topbar and debug panel.

export const BACKEND_STATUS = {
  offline: { label: 'Offline', chip: 'Backend offline', short: 'Offline', dot: 'dot--warning' },
  connecting: {
    label: 'Connecting',
    chip: 'Backend connecting',
    short: 'Connecting…',
    dot: 'dot--accent',
  },
  waking: { label: 'Waking up', chip: 'Backend waking', short: 'Waking…', dot: 'dot--warning' },
  reconnecting: {
    label: 'Reconnecting',
    chip: 'Backend reconnecting',
    short: 'Retrying…',
    dot: 'dot--warning',
  },
  error: { label: 'Error', chip: 'Backend error', short: 'Error', dot: 'dot--error' },
  connected: { label: 'Connected', chip: 'Backend online', short: 'Connected', dot: 'dot--success' },
};

export function backendInfo(status) {
  return BACKEND_STATUS[status] || BACKEND_STATUS.offline;
}

export const GESTURE_LABELS = {
  draw: 'Draw',
  lift: 'Lift',
  idle: 'Idle',
  none: 'None',
};

export function gestureLabel(gesture) {
  return GESTURE_LABELS[gesture] || 'None';
}

export function formatPoint(point) {
  if (!point || typeof point.x !== 'number' || typeof point.y !== 'number') return '—';
  return `x ${point.x.toFixed(3)} · y ${point.y.toFixed(3)}`;
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

/**
 * Active drawing point in raw camera coordinates.
 * Point Mode uses the index fingertip. Pinch Mode uses the midpoint between
 * the thumb tip and the index fingertip, so the stroke stays between them.
 */
export function handCursorPoint(snapshot) {
  if (!snapshot || !snapshot.hand_detected || !snapshot.index_tip) return null;
  const index = snapshot.index_tip;
  if (snapshot.mode === 'pinch' && snapshot.thumb_tip) {
    return {
      x: (index.x + snapshot.thumb_tip.x) / 2,
      y: (index.y + snapshot.thumb_tip.y) / 2,
    };
  }
  return { x: index.x, y: index.y };
}

/**
 * Map a normalized camera point to the canvas document.
 * Camera preview is mirrored, so x is flipped to match what the user sees.
 * The mapping is independent of camera resolution because both axes are 0..1.
 */
export function mapTrackingPointToCanvas(point, { width, height, mirror = true } = {}) {
  if (!point) return null;
  const nx = clamp01(mirror ? 1 - point.x : point.x);
  const ny = clamp01(point.y);
  return { x: nx * width, y: ny * height, nx, ny };
}

/**
 * Short, human-readable tracking state for the camera panel.
 */
export function trackingSummary({ cameraOn, backend, telemetry = null }) {
  const status = backend?.status || 'offline';
  const info = backendInfo(status);
  const sample = backend?.isConnected ? telemetry : null;

  if (!cameraOn || status === 'offline') {
    return {
      key: 'offline',
      label: cameraOn ? 'Backend offline' : 'Tracking off',
      detail: cameraOn
        ? 'Waiting for the backend connection.'
        : 'Start the camera to connect and track your hand.',
      dot: '',
      short: 'Offline',
    };
  }
  if (status === 'connecting') {
    return {
      key: 'connecting',
      label: 'Connecting to backend…',
      detail: 'Preparing the live frame stream.',
      dot: info.dot,
      short: info.short,
    };
  }
  if (status === 'waking') {
    return {
      key: 'waking',
      label: 'Waking the backend…',
      detail: 'The first start can take a few seconds.',
      dot: info.dot,
      short: info.short,
    };
  }
  if (status === 'reconnecting') {
    return {
      key: 'reconnecting',
      label: 'Backend disconnected · retrying',
      detail: backend?.error?.message || 'Trying to reconnect…',
      dot: info.dot,
      short: info.short,
    };
  }
  if (status === 'error') {
    return {
      key: 'error',
      label: 'Tracking error',
      detail: backend?.error?.message || 'Hand tracking is not available.',
      dot: info.dot,
      short: info.short,
    };
  }

  // Connected
  if (!sample) {
    return {
      key: 'connected',
      label: 'Tracker connected',
      detail: 'Waiting for the first tracking result…',
      dot: info.dot,
      short: 'Waiting…',
    };
  }
  if (!sample.hand_detected) {
    return {
      key: 'connected',
      label: 'Tracker connected · No hand',
      detail: 'Show one hand inside the camera view.',
      dot: info.dot,
      short: 'No hand',
    };
  }
  const gesture = gestureLabel(sample.gesture);
  return {
    key: 'tracking',
    label: `Hand detected · ${gesture}`,
    detail: sample.drawing_active
      ? 'Drawing is active. Hold the gesture to paint.'
      : 'Pen is up. Make the draw gesture to paint.',
    dot: 'dot--success',
    short: `Hand: ${gesture}`,
  };
}
