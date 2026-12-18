"""Gesture recognition for Point Mode and Pinch Mode.

The recognizer is stateful per camera session. It applies:
- Palm-size normalized geometry, so thresholds do not depend on camera resolution.
- Hysteresis on the pinch distance (separate on/off thresholds).
- Temporal stability, so one noisy frame cannot start or stop a stroke.
- Immediate pen-up when the hand disappears, plus state reset on mode change.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

from .landmarks import Landmark, distance

MODE_POINT = "point"
MODE_PINCH = "pinch"
VALID_MODES: tuple[str, ...] = (MODE_POINT, MODE_PINCH)

GESTURE_NONE = "none"
GESTURE_DRAW = "draw"
GESTURE_LIFT = "lift"
GESTURE_IDLE = "idle"

WRIST = 0
THUMB_TIP = 4
MIDDLE_MCP = 9

# MediaPipe hand landmark indices: (PIP joint, fingertip).
FINGERS: tuple[tuple[str, int, int], ...] = (
    ("index", 6, 8),
    ("middle", 10, 12),
    ("ring", 14, 16),
    ("pinky", 18, 20),
)

MIN_LANDMARKS = 21


def validate_mode(mode: str) -> str:
    if mode not in VALID_MODES:
        raise ValueError(f"Unsupported gesture mode {mode!r}. Use 'point' or 'pinch'.")
    return mode


@dataclass(frozen=True, slots=True)
class GestureConfig:
    """Tunable thresholds, checked against real MediaPipe hand samples.

    A clear pointing index measures about 1.3x wrist->PIP with the other
    fingers folded at 0.5-0.9x. A real pinch grip measures about 0.19 palm
    sizes, while an open palm measures about 0.47. The defaults keep margin
    on both sides, so drawing engages reliably and releases when fingers open.
    """

    stability_frames: int = 2
    # Distance between thumb tip and index tip, divided by palm size.
    pinch_on: float = 0.30
    pinch_off: float = 0.42
    # Finger is extended when wrist->tip is this many times wrist->PIP.
    finger_extended_ratio: float = 1.15
    open_palm_min_fingers: int = 4

    def __post_init__(self) -> None:
        if not 1 <= self.stability_frames <= 10:
            raise ValueError("stability_frames must be between 1 and 10.")
        if not 0.0 < self.pinch_on < self.pinch_off:
            raise ValueError("pinch thresholds must satisfy 0 < pinch_on < pinch_off.")
        if self.finger_extended_ratio <= 1.0:
            raise ValueError("finger_extended_ratio must be greater than 1.0.")
        if not 1 <= self.open_palm_min_fingers <= len(FINGERS):
            raise ValueError("open_palm_min_fingers must be between 1 and 4.")


@dataclass(frozen=True, slots=True)
class GestureResult:
    gesture: str
    drawing_active: bool


def palm_size(landmarks: Sequence[Landmark]) -> float:
    """Wrist to middle-finger MCP. Gives geometry a hand-relative scale."""
    return max(distance(landmarks[WRIST], landmarks[MIDDLE_MCP]), 1e-6)


def pinch_distance(landmarks: Sequence[Landmark]) -> float:
    """Thumb-tip to index-tip distance, normalized by palm size."""
    return distance(landmarks[THUMB_TIP], landmarks[8]) / palm_size(landmarks)


def finger_extension(landmarks: Sequence[Landmark], pip_index: int, tip_index: int) -> float:
    wrist = landmarks[WRIST]
    return distance(wrist, landmarks[tip_index]) / max(
        distance(wrist, landmarks[pip_index]), 1e-6
    )


def classify_point_pose(
    landmarks: Sequence[Landmark], config: GestureConfig | None = None
) -> str:
    """Raw Point Mode pose: index only = draw, open palm = lift, else idle."""
    cfg = config or GestureConfig()
    extended = {
        name: finger_extension(landmarks, pip, tip) >= cfg.finger_extended_ratio
        for name, pip, tip in FINGERS
    }
    if (
        extended["index"]
        and not extended["middle"]
        and not extended["ring"]
        and not extended["pinky"]
    ):
        return GESTURE_DRAW
    if sum(extended.values()) >= cfg.open_palm_min_fingers:
        return GESTURE_LIFT
    return GESTURE_IDLE


class GestureRecognizer:
    """Stateful, stable gesture classifier for one tracking session."""

    def __init__(self, mode: str = MODE_POINT, config: GestureConfig | None = None) -> None:
        self._config = config or GestureConfig()
        self._mode = validate_mode(mode)
        self._stable = GESTURE_NONE
        self._pending: str | None = None
        self._pending_count = 0
        self._pinch_engaged = False

    @property
    def mode(self) -> str:
        return self._mode

    @property
    def config(self) -> GestureConfig:
        return self._config

    @property
    def stable_gesture(self) -> str:
        return self._stable

    def set_mode(self, mode: str) -> str:
        mode = validate_mode(mode)
        if mode != self._mode:
            self._mode = mode
            self.reset()
        return self._mode

    def reset(self) -> None:
        """Forget stability and pinch history. Used for pen-up and mode changes."""
        self._stable = GESTURE_NONE
        self._pending = None
        self._pending_count = 0
        self._pinch_engaged = False

    def _raw_pinch_gesture(self, landmarks: Sequence[Landmark]) -> str:
        ratio = pinch_distance(landmarks)
        if self._pinch_engaged:
            if ratio > self._config.pinch_off:
                self._pinch_engaged = False
        elif ratio <= self._config.pinch_on:
            self._pinch_engaged = True
        return GESTURE_DRAW if self._pinch_engaged else GESTURE_LIFT

    def update(self, landmarks: Sequence[Landmark] | None) -> GestureResult:
        """Feed one frame of landmarks. Returns the stabilized gesture."""
        if landmarks is None or len(landmarks) < MIN_LANDMARKS:
            self.reset()
            return GestureResult(GESTURE_NONE, False)

        if self._mode == MODE_POINT:
            raw = classify_point_pose(landmarks, self._config)
        else:
            raw = self._raw_pinch_gesture(landmarks)

        if raw == self._stable:
            self._pending = None
            self._pending_count = 0
        else:
            if raw == self._pending:
                self._pending_count += 1
            else:
                self._pending = raw
                self._pending_count = 1
            if self._pending_count >= self._config.stability_frames:
                self._stable = raw
                self._pending = None
                self._pending_count = 0

        return GestureResult(self._stable, self._stable == GESTURE_DRAW)
