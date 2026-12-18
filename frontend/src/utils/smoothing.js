// Modular stroke smoothing. Every smoother accepts { x, y, t } (t in
// milliseconds) and returns the filtered { x, y } point.
// strength: 0 = raw pointer input, 100 = maximum smoothing.

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function lerp(from, to, alpha) {
  return { x: from.x + (to.x - from.x) * alpha, y: from.y + (to.y - from.y) * alpha };
}

class PassthroughSmoother {
  push(point) {
    return { x: point.x, y: point.y };
  }
}

class EmaSmoother {
  constructor(strength) {
    const s = clamp(strength / 100, 0, 1);
    this.alpha = 1 - 0.85 * s;
    this.value = null;
  }

  push(point) {
    if (!this.value) {
      this.value = { x: point.x, y: point.y };
    } else {
      this.value = lerp(this.value, point, this.alpha);
    }
    return { ...this.value };
  }
}

function lowPassAlpha(cutoffHz, dtSeconds) {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSeconds);
}

class OneEuroSmoother {
  constructor(strength, options = {}) {
    const s = clamp(strength / 100, 0, 1);
    // Soft start at 40 Hz, down to 0.8 Hz at full strength.
    this.minCutoff = options.minCutoff ?? 40 * Math.pow(0.8 / 40, s);
    this.beta = options.beta ?? 0.03 * s * s;
    this.dCutoff = options.dCutoff ?? 1;
    this.value = null;
    this.derivative = { x: 0, y: 0 };
    this.lastTime = 0;
  }

  push(point) {
    if (!this.value) {
      this.value = { x: point.x, y: point.y };
      this.lastTime = point.t;
      return { ...this.value };
    }

    const dt = clamp((point.t - this.lastTime) / 1000, 1 / 240, 0.1);
    this.lastTime = point.t;

    const dx = (point.x - this.value.x) / dt;
    const dy = (point.y - this.value.y) / dt;
    const derivativeAlpha = lowPassAlpha(this.dCutoff, dt);
    this.derivative = lerp(this.derivative, { x: dx, y: dy }, derivativeAlpha);

    const speed = Math.hypot(this.derivative.x, this.derivative.y);
    const cutoff = this.minCutoff + this.beta * speed;
    const alpha = lowPassAlpha(cutoff, dt);
    this.value = lerp(this.value, point, alpha);
    return { ...this.value };
  }
}

class AdaptiveSmoother {
  constructor(strength) {
    const s = clamp(strength / 100, 0, 1);
    this.baseAlpha = 1 - 0.75 * s;
    this.value = null;
    this.lastRaw = null;
  }

  push(point) {
    if (!this.value) {
      this.value = { x: point.x, y: point.y };
      this.lastRaw = { x: point.x, y: point.y };
      return { ...this.value };
    }

    const distance = Math.hypot(point.x - this.lastRaw.x, point.y - this.lastRaw.y);
    const speedFactor = clamp(distance / 22, 0, 1);
    const alpha = this.baseAlpha + (1 - this.baseAlpha) * speedFactor;
    this.value = lerp(this.value, point, alpha);
    this.lastRaw = { x: point.x, y: point.y };
    return { ...this.value };
  }
}

export function createSmoother(algorithm, strength) {
  if (!strength || strength <= 0) return new PassthroughSmoother();
  if (algorithm === 'oneeuro') return new OneEuroSmoother(strength);
  if (algorithm === 'adaptive') return new AdaptiveSmoother(strength);
  return new EmaSmoother(strength);
}

// Post-process smoothing for finished strokes (the Smooth button).
// It runs fully in the browser: it resamples each stroke at an even distance,
// then averages each point with its two neighbors several times. The start and
// end points stay fixed, so letters keep their shape.
const SMOOTH_SAMPLE_STEP = 3;
const SMOOTH_PASSES = 5;

function resamplePoints(points, step) {
  const out = [{ ...points[0] }];
  let prev = points[0];
  let carry = 0;
  for (let i = 1; i < points.length; i += 1) {
    const cur = points[i];
    const segLength = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    if (segLength === 0) continue;
    let along = 0;
    while (carry + (segLength - along) >= step) {
      along += step - carry;
      const t = along / segLength;
      out.push({ x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t });
      carry = 0;
    }
    carry += segLength - along;
    prev = cur;
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last.x - tail.x, last.y - tail.y) > 0.01) out.push({ ...last });
  return out;
}

function smoothPoints(points) {
  let current = resamplePoints(points, SMOOTH_SAMPLE_STEP);
  for (let pass = 0; pass < SMOOTH_PASSES; pass += 1) {
    if (current.length < 3) break;
    const next = new Array(current.length);
    next[0] = current[0];
    next[current.length - 1] = current[current.length - 1];
    for (let i = 1; i < current.length - 1; i += 1) {
      next[i] = {
        x: current[i - 1].x * 0.25 + current[i].x * 0.5 + current[i + 1].x * 0.25,
        y: current[i - 1].y * 0.25 + current[i].y * 0.5 + current[i + 1].y * 0.25,
      };
    }
    current = next;
  }
  return current;
}

/**
 * Returns a smoothed copy of every stroke with 3 or more points.
 * `changed` is false when no stroke had enough points to smooth.
 */
export function smoothStrokes(strokes) {
  let changed = false;
  const next = (strokes || []).map((stroke) => {
    const points = stroke.points;
    if (!points || points.length < 3) return stroke;
    changed = true;
    return { ...stroke, points: smoothPoints(points) };
  });
  return { strokes: next, changed };
}

/**
 * Dedicated stabilizer for the tracked hand point.
 * The resting cutoff removes small landmark shake, while beta lets fast hand
 * motion pass with little delay. The values are tuned for document pixels.
 * A small deadband holds the output still until the filtered point moves far
 * enough, so the cursor does not tremble when the hand rests.
 * The tracked point arrives at the real round-trip rate (often 3-10 FPS on a
 * remote backend), so a small cutoff lag would move the cursor far behind the
 * hand. DrawingCanvas predicts the point forward before this filter runs.
 */
export function createHandStabilizer() {
  const filter = new OneEuroSmoother(100, { minCutoff: 0.9, beta: 0.032, dCutoff: 0.5 });
  const deadband = 0.8;
  let output = null;
  return {
    push(point) {
      const next = filter.push(point);
      if (!output) {
        output = next;
        return { ...output };
      }
      if (Math.hypot(next.x - output.x, next.y - output.y) < deadband) {
        return { ...output };
      }
      output = next;
      return { ...output };
    },
  };
}
