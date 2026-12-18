// High-frequency tracking samples live outside React state.
// Components subscribe only when they show live tracking data, so the editor
// and the drawing canvas do not re-render at the tracking frame rate.

const listeners = new Set();
let current = null;

function emit() {
  for (const listener of [...listeners]) {
    try {
      listener(current);
    } catch {
      /* One broken listener must not stop the feed for the others. */
    }
  }
}

export function publishTracking(sample) {
  current = sample;
  emit();
}

export function clearTracking() {
  if (current === null) return;
  current = null;
  emit();
}

export function subscribeTracking(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTrackingSample() {
  return current;
}
