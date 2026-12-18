// Frontend constants, palette and gesture definitions.

export const APP_META = {
  name: 'AirCanvas',
  workspace: 'Untitled Canvas',
};

export const COLOR_PRESETS = [
  { name: 'Snow', value: '#F5F5F7' },
  { name: 'Rose', value: '#F472B6' },
  { name: 'Ember', value: '#EF4444' },
  { name: 'Amber', value: '#F59E0B' },
  { name: 'Lime', value: '#A3E635' },
  { name: 'Mint', value: '#22C55E' },
  { name: 'Teal', value: '#14B8A6' },
  { name: 'Sky', value: '#22D3EE' },
  { name: 'Indigo', value: '#6366F1' },
  { name: 'Violet', value: '#8B5CF6' },
];

export const BRUSH_SIZES = [2, 6, 12, 20, 30];

export const BRUSH_LIMITS = { min: 2, max: 30 };
export const ERASER_LIMITS = { min: 8, max: 64 };

export const CANVAS_BACKGROUNDS = [
  { name: 'Ink', value: '#17171D' },
  { name: 'Slate', value: '#232630' },
  { name: 'Dusk', value: '#1B1630' },
  { name: 'Paper', value: '#F3F0E8' },
];

export const CANVAS_META = {
  width: 1280,
  height: 800,
  aspect: '16:10',
};

export const SMOOTHING_ALGORITHMS = [
  { value: 'ema', label: 'EMA', title: 'Exponential moving average' },
  { value: 'oneeuro', label: 'One Euro', title: 'One Euro filter' },
  { value: 'adaptive', label: 'Adaptive', title: 'Adaptive smoothing' },
];

export const SMOOTHING_HINTS = {
  ema: 'Fast and light. A good default for most devices.',
  oneeuro: 'Cancels shake at low speed and keeps fast strokes.',
  adaptive: 'Changes strength with the speed of your hand.',
};

export const GESTURE_MODES = [
  {
    id: 'point',
    name: 'Point Mode',
    short: 'Point',
    description: 'Raise your index finger to draw. An open palm lifts the pen.',
    drawHint: 'Index finger',
    liftHint: 'Open palm',
  },
  {
    id: 'pinch',
    name: 'Pinch Mode',
    short: 'Pinch',
    description: 'Touch thumb and index finger to draw. Separate them to lift the pen.',
    drawHint: 'Thumb + index touch',
    liftHint: 'Fingers apart',
  },
];

export const ZOOM_LIMITS = { min: 50, max: 150, step: 25, default: 100 };
