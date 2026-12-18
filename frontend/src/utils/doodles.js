// Hand-sign doodle library.
//
// Each doodle is a small set of strokes in a unit box: x and y run from -1 to
// 1, with y pointing down. The same points draw the inspector preview and the
// real stroke batch on the canvas, so the preview matches the result.
import { DOC_WIDTH, DOC_HEIGHT } from './drawing';

const DOODLE_RADIUS = 92;
const PREVIEW_SCALE = 39;
const PREVIEW_OFFSET = 50;

function round(value) {
  return Math.round(value * 1000) / 1000;
}

function p(x, y) {
  return [round(x), round(y)];
}

function ellipse(cx, cy, rx, ry = rx, startDeg = 0, endDeg = 360, steps = 28) {
  const sweep = endDeg - startDeg;
  const count = Math.max(6, Math.round((steps * Math.abs(sweep)) / 360));
  const points = [];
  for (let i = 0; i <= count; i += 1) {
    const angle = ((startDeg + (sweep * i) / count) * Math.PI) / 180;
    points.push(p(cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry));
  }
  return points;
}

function circle(cx, cy, r, steps = 24) {
  return ellipse(cx, cy, r, r, 0, 360, steps);
}

function mirror(points) {
  return points.map(([x, y]) => p(-x, y));
}

/* ------------------------------------------------------------------ Cat */

const CAT = [
  ellipse(0, 0.12, 0.66, 0.62, 0, 360, 32),
  [p(-0.5, -0.3), p(-0.62, -0.94), p(-0.18, -0.48)],
  [p(0.5, -0.3), p(0.62, -0.94), p(0.18, -0.48)],
  circle(-0.25, 0.02, 0.07, 12),
  circle(0.25, 0.02, 0.07, 12),
  [p(-0.075, 0.18), p(0, 0.255), p(0.075, 0.18)],
  [p(-0.17, 0.3), p(-0.085, 0.4), p(0, 0.32), p(0.085, 0.4), p(0.17, 0.3)],
  [p(-0.9, 0.1), p(-0.68, 0.16)],
  [p(-0.9, 0.3), p(-0.68, 0.26)],
  [p(0.9, 0.1), p(0.68, 0.16)],
  [p(0.9, 0.3), p(0.68, 0.26)],
];

/* ---------------------------------------------------------------- Panda */

const PANDA = [
  ellipse(0, 0.1, 0.68, 0.66, 0, 360, 32),
  circle(-0.56, -0.52, 0.21, 18),
  circle(0.56, -0.52, 0.21, 18),
  ellipse(-0.27, 0.02, 0.12, 0.17, 0, 360, 18),
  ellipse(0.27, 0.02, 0.12, 0.17, 0, 360, 18),
  circle(-0.27, 0.03, 0.045, 10),
  circle(0.27, 0.03, 0.045, 10),
  ellipse(0, 0.21, 0.075, 0.055, 0, 360, 12),
  [p(-0.14, 0.37), p(-0.07, 0.45), p(0, 0.37), p(0.07, 0.45), p(0.14, 0.37)],
];

/* ----------------------------------------------------------------- Star */

function starPoints() {
  const outer = 0.95;
  const inner = 0.42;
  const list = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = ((-90 + i * 36) * Math.PI) / 180;
    list.push(p(Math.cos(angle) * radius, Math.sin(angle) * radius + 0.03));
  }
  list.push(list[0]);
  return list;
}

const STAR = [
  starPoints(),
  circle(-0.14, 0.02, 0.055, 10),
  circle(0.14, 0.02, 0.055, 10),
  ellipse(0, 0.12, 0.14, 0.12, 25, 155, 10),
];

/* ---------------------------------------------------------------- Heart */

function heartPoints(count = 44) {
  const points = [];
  for (let i = 0; i <= count; i += 1) {
    const t = (i / count) * Math.PI * 2;
    const rawX = 16 * Math.sin(t) ** 3;
    const rawY =
      13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    points.push(p((rawX / 17) * 0.94, -rawY / 17 - 0.15));
  }
  return points;
}

const HEART = [
  heartPoints(),
  [p(-0.54, -0.22), p(-0.49, -0.35), p(-0.39, -0.44), p(-0.28, -0.46)],
];

/* --------------------------------------------------------------- Flower */

function flowerStrokes() {
  const centerX = 0;
  const centerY = -0.25;
  const petals = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = ((-90 + i * 60) * Math.PI) / 180;
    const cx = centerX + Math.cos(angle) * 0.45;
    const cy = centerY + Math.sin(angle) * 0.45;
    petals.push(circle(cx, cy, 0.28, 16));
  }
  return [
    ...petals,
    circle(centerX, centerY, 0.17, 14),
    [p(0, 0.42), p(0.03, 0.62), p(0.04, 0.84), p(0.02, 1.04)],
    [p(0.03, 0.86), p(0.2, 0.7), p(0.42, 0.66), p(0.46, 0.82), p(0.28, 0.92), p(0.03, 0.86)],
  ];
}

/* -------------------------------------------------------------- Rainbow */

const LEFT_CLOUD = [
  p(-1.0, 0.84),
  p(-0.97, 0.72),
  p(-0.86, 0.66),
  p(-0.78, 0.54),
  p(-0.62, 0.54),
  p(-0.53, 0.64),
  p(-0.49, 0.84),
  p(-0.74, 0.9),
  p(-1.0, 0.84),
];

const RAINBOW = [
  ellipse(0, 0.58, 0.96, 0.96, 180, 360, 24),
  ellipse(0, 0.58, 0.78, 0.78, 180, 360, 24),
  ellipse(0, 0.58, 0.6, 0.6, 180, 360, 24),
  ellipse(0, 0.58, 0.42, 0.42, 180, 360, 24),
  LEFT_CLOUD,
  mirror(LEFT_CLOUD),
];

/* ---------------------------------------------------------------- Bunny */

const BUNNY = [
  ellipse(0, 0.3, 0.56, 0.52, 0, 360, 30),
  ellipse(-0.26, -0.58, 0.15, 0.4, 0, 360, 22),
  ellipse(0.26, -0.58, 0.15, 0.4, 0, 360, 22),
  circle(-0.2, 0.2, 0.06, 10),
  circle(0.2, 0.2, 0.06, 10),
  [p(-0.08, 0.36), p(0, 0.43), p(0.08, 0.36)],
  [p(-0.14, 0.5), p(-0.07, 0.56), p(0, 0.5), p(0.07, 0.56), p(0.14, 0.5)],
  [p(-0.78, 0.34), p(-0.48, 0.38)],
  [p(-0.78, 0.5), p(-0.48, 0.48)],
  [p(0.78, 0.34), p(0.48, 0.38)],
  [p(0.78, 0.5), p(0.48, 0.48)],
];

/* ------------------------------------------------------------------ Fox */

const FOX = [
  ellipse(0, 0.18, 0.66, 0.6, 0, 360, 32),
  [p(-0.64, -0.26), p(-0.74, -0.92), p(-0.24, -0.58)],
  [p(0.64, -0.26), p(0.74, -0.92), p(0.24, -0.58)],
  circle(-0.25, 0.08, 0.065, 12),
  circle(0.25, 0.08, 0.065, 12),
  [p(-0.1, 0.28), p(0.1, 0.28), p(0, 0.4), p(-0.1, 0.28)],
  [p(0, 0.4), p(0, 0.5), p(-0.1, 0.58)],
  [p(0, 0.5), p(0.1, 0.58)],
];

/* ---------------------------------------------------------------- Crown */

const CROWN = [
  [
    p(-0.82, 0.52),
    p(-0.88, -0.5),
    p(-0.45, 0.02),
    p(0, -0.78),
    p(0.45, 0.02),
    p(0.88, -0.5),
    p(0.82, 0.52),
    p(-0.82, 0.52),
  ],
  circle(-0.88, -0.6, 0.1, 12),
  circle(0, -0.88, 0.1, 12),
  circle(0.88, -0.6, 0.1, 12),
  circle(-0.42, 0.34, 0.075, 10),
  circle(0, 0.34, 0.075, 10),
  circle(0.42, 0.34, 0.075, 10),
];

/* ----------------------------------------------------------------- Moon */

const MOON = [
  [
    ...ellipse(0, 0, 0.9, 0.9, 59.6, 300.4, 30),
    ...ellipse(0.38, 0, 0.78, 0.78, 275.5, 84.5, 26).slice(1),
  ],
  [p(-0.62, -0.56), p(-0.34, -0.56)],
  [p(-0.48, -0.7), p(-0.48, -0.42)],
  [p(0.56, 0.52), p(0.82, 0.52)],
  [p(0.69, 0.39), p(0.69, 0.65)],
  circle(0.62, -0.66, 0.055, 8),
];

/* ----------------------------------------------------------- Ice cream */

const ICE_CREAM = [
  [p(-0.5, 0.08), p(0, 0.94), p(0.5, 0.08), p(-0.5, 0.08)],
  [p(-0.3, 0.28), p(0.14, 0.5)],
  [p(-0.12, 0.5), p(0.3, 0.28)],
  [p(-0.06, 0.66), p(0.12, 0.56)],
  ellipse(0, -0.24, 0.5, 0.44, 0, 360, 28),
  ellipse(0, -0.66, 0.34, 0.28, 0, 360, 20),
  circle(0.1, -0.94, 0.09, 10),
];

/* ------------------------------------------------------------ Butterfly */

const BUTTERFLY = [
  ellipse(-0.46, -0.2, 0.44, 0.36, 0, 360, 24),
  ellipse(0.46, -0.2, 0.44, 0.36, 0, 360, 24),
  ellipse(-0.34, 0.36, 0.3, 0.28, 0, 360, 20),
  ellipse(0.34, 0.36, 0.3, 0.28, 0, 360, 20),
  [p(0, -0.52), p(0, 0.62)],
  [p(0, -0.52), p(-0.24, -0.86), p(-0.36, -0.72)],
  [p(0, -0.52), p(0.24, -0.86), p(0.36, -0.72)],
  circle(0, -0.55, 0.09, 10),
];

/* ------------------------------------------------------------- Library */

export const DOODLE_LIBRARY = [
  {
    id: 'cat',
    name: 'Cat',
    sign: 'rock',
    signLabel: 'Rock sign',
    signHint: 'Index + pinky up',
    strokes: CAT,
  },
  {
    id: 'panda',
    name: 'Panda',
    sign: 'fist',
    signLabel: 'Fist',
    signHint: 'Closed hand',
    strokes: PANDA,
  },
  {
    id: 'star',
    name: 'Star',
    sign: 'victory',
    signLabel: 'Victory sign',
    signHint: 'Index + middle up',
    strokes: STAR,
  },
  {
    id: 'heart',
    name: 'Heart',
    sign: 'thumbs_up',
    signLabel: 'Thumbs up',
    signHint: 'Thumb out, fingers closed',
    strokes: HEART,
  },
  {
    id: 'flower',
    name: 'Flower',
    sign: 'three',
    signLabel: 'Three fingers',
    signHint: 'Index, middle + ring up',
    strokes: flowerStrokes(),
  },
  {
    id: 'rainbow',
    name: 'Rainbow',
    sign: 'shaka',
    signLabel: 'Shaka sign',
    signHint: 'Thumb + pinky out',
    strokes: RAINBOW,
  },
  {
    id: 'bunny',
    name: 'Bunny',
    sign: 'bunny',
    signLabel: 'Bunny ears',
    signHint: 'Thumb, middle + ring up',
    strokes: BUNNY,
  },
  {
    id: 'fox',
    name: 'Fox',
    sign: 'fox',
    signLabel: 'Fox ears',
    signHint: 'Middle, ring + pinky up',
    strokes: FOX,
  },
  {
    id: 'crown',
    name: 'Crown',
    sign: 'crown',
    signLabel: 'Crown sign',
    signHint: 'Index, ring + pinky up',
    strokes: CROWN,
  },
  {
    id: 'moon',
    name: 'Moon',
    sign: 'moon',
    signLabel: 'Pinky sign',
    signHint: 'Pinky up, thumb folded',
    strokes: MOON,
  },
  {
    id: 'ice_cream',
    name: 'Ice cream',
    sign: 'cone',
    signLabel: 'Cone sign',
    signHint: 'Ring + pinky up',
    strokes: ICE_CREAM,
  },
  {
    id: 'butterfly',
    name: 'Butterfly',
    sign: 'wings',
    signLabel: 'Wing sign',
    signHint: 'Middle + pinky up',
    strokes: BUTTERFLY,
  },
];

const DOODLE_MAP = new Map(DOODLE_LIBRARY.map((doodle) => [doodle.id, doodle]));

export function getDoodle(doodleId) {
  return DOODLE_MAP.get(doodleId) || null;
}

export function getDoodleName(doodleId) {
  return DOODLE_MAP.get(doodleId)?.name || '';
}

/** SVG path data for a doodle preview in a 100 x 100 viewBox. */
export function doodleSvgPath(doodle) {
  return doodle.strokes
    .map((points) =>
      points
        .map(([x, y], index) => {
          const px = (PREVIEW_OFFSET + x * PREVIEW_SCALE).toFixed(1);
          const py = (PREVIEW_OFFSET + y * PREVIEW_SCALE).toFixed(1);
          return `${index === 0 ? 'M' : 'L'}${px} ${py}`;
        })
        .join(' ')
    )
    .join(' ');
}

/**
 * Build canvas strokes for one doodle, centered at (x, y) in document pixels.
 * The center is kept inside the document so the whole doodle is visible.
 * The batch is committed as one undo step.
 */
export function buildDoodleStrokes(doodleId, { x, y, color, brushSize }) {
  const doodle = getDoodle(doodleId);
  if (!doodle) return [];
  const margin = DOODLE_RADIUS * 1.12;
  const cx = Math.min(DOC_WIDTH - margin, Math.max(margin, x));
  const cy = Math.min(DOC_HEIGHT - margin, Math.max(margin, y));
  const size = Math.min(8, Math.max(3, brushSize * 0.6));
  const stamp = Date.now().toString(36);
  return doodle.strokes.map((points, index) => ({
    id: `doodle-${doodleId}-${stamp}-${index}`,
    tool: 'brush',
    color,
    size,
    points: points.map(([px, py]) => ({
      x: round(cx + px * DOODLE_RADIUS),
      y: round(cy + py * DOODLE_RADIUS),
    })),
  }));
}
