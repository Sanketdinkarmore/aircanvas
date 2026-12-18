"""Hand-sign doodle recognition.

A doodle is triggered when the user holds a known hand sign for a short time.
The signs are chosen so they never match a drawing pose:

- Point Mode draw:  index only.
- Point Mode lift:  open palm (four fingers).
- Pinch Mode draw:  thumb and index touch.

Sign table (pose -> doodle):

- rock (index + pinky)            -> cat
- victory (index + middle)        -> star
- thumbs up (thumb only)          -> heart
- fist (no fingers, thumb folded) -> panda
- three (index + middle + ring)   -> flower
- shaka (thumb + pinky)           -> rainbow
- bunny (thumb + middle + ring)  -> bunny
- fox (middle + ring + pinky)     -> fox
- crown (index + ring + pinky)    -> crown
- moon (pinky only, thumb folded) -> moon
- cone (ring + pinky)             -> ice_cream
- wings (middle + pinky)          -> butterfly

The recognizer keeps a small hold count and a grace window, so a short
landmark flicker does not cancel the hold. It triggers once per hold; the
sign must change or be released before the same doodle can trigger again.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

from .gestures import FINGERS, finger_extension, palm_size
from .landmarks import Landmark, distance

MIN_LANDMARKS = 21
THUMB_TIP = 4
INDEX_MCP = 5

SIGN_DOODLES: dict[str, str] = {
    "rock": "cat",
    "victory": "star",
    "thumbs_up": "heart",
    "fist": "panda",
    "three": "flower",
    "shaka": "rainbow",
    "bunny": "bunny",
    "fox": "fox",
    "crown": "crown",
    "moon": "moon",
    "cone": "ice_cream",
    "wings": "butterfly",
}
DOODLE_IDS: tuple[str, ...] = tuple(SIGN_DOODLES.values())


@dataclass(frozen=True, slots=True)
class DoodleConfig:
    """Tunable doodle sign values.

    At about 15 FPS, hold_frames=10 is about 0.9 seconds. A folded thumb tip
    sits close to the index MCP (about 0.5 palm sizes); an extended thumb tip
    sits far from it (about 1.0 palm size), so 0.8 separates the two poses.
    """

    hold_frames: int = 10
    grace_frames: int = 2
    finger_extended_ratio: float = 1.15
    thumb_extended_distance: float = 0.8

    def __post_init__(self) -> None:
        if not 1 <= self.hold_frames <= 60:
            raise ValueError("hold_frames must be between 1 and 60.")
        if not 0 <= self.grace_frames <= 10:
            raise ValueError("grace_frames must be between 0 and 10.")
        if self.finger_extended_ratio <= 1.0:
            raise ValueError("finger_extended_ratio must be greater than 1.0.")
        if self.thumb_extended_distance <= 0.0:
            raise ValueError("thumb_extended_distance must be greater than 0.")


@dataclass(frozen=True, slots=True)
class DoodleResult:
    """One frame of doodle sign state.

    doodle_sign: doodle id for the current held sign, or None.
    progress: hold progress from 0.0 to 1.0 for the cursor ring.
    triggered: doodle id on the one frame where the hold completes.
    """

    doodle_sign: str | None
    progress: float
    triggered: str | None


def thumb_extended(
    landmarks: Sequence[Landmark], config: DoodleConfig | None = None
) -> bool:
    """True when the thumb tip is far from the index knuckle."""
    cfg = config or DoodleConfig()
    span = distance(landmarks[THUMB_TIP], landmarks[INDEX_MCP]) / palm_size(landmarks)
    return span >= cfg.thumb_extended_distance


def classify_doodle_pose(
    landmarks: Sequence[Landmark] | None, config: DoodleConfig | None = None
) -> str | None:
    """Return the sign name for a hand pose, or None for draw/lift/other poses."""
    if landmarks is None or len(landmarks) < MIN_LANDMARKS:
        return None
    cfg = config or DoodleConfig()
    extended = {
        name: finger_extension(landmarks, pip, tip) >= cfg.finger_extended_ratio
        for name, pip, tip in FINGERS
    }
    thumb = thumb_extended(landmarks, cfg)

    index = extended["index"]
    middle = extended["middle"]
    ring = extended["ring"]
    pinky = extended["pinky"]

    if not any((index, middle, ring, pinky)):
        return "thumbs_up" if thumb else "fist"
    if index and middle and not ring and not pinky:
        return "victory"
    if index and middle and ring and not pinky:
        return "three"
    if index and not middle and not ring and pinky:
        return "rock"
    if not index and not middle and not ring and pinky:
        return "shaka" if thumb else "moon"
    if not index and middle and ring and not pinky:
        return "bunny" if thumb else None
    if not index and middle and ring and pinky:
        return "fox"
    if index and not middle and ring and pinky:
        return "crown"
    if not index and not middle and ring and pinky:
        return "cone"
    if not index and middle and not ring and pinky:
        return "wings"
    return None


class DoodleRecognizer:
    """Stateful sign holder. One instance lives in each tracking session."""

    def __init__(self, config: DoodleConfig | None = None) -> None:
        self._config = config or DoodleConfig()
        self._hold_sign: str | None = None
        self._hold_count = 0
        self._grace = 0
        self._latched: str | None = None

    @property
    def config(self) -> DoodleConfig:
        return self._config

    def reset(self) -> None:
        """Forget the current hold. Used for hand loss and mode changes."""
        self._hold_sign = None
        self._hold_count = 0
        self._grace = 0
        self._latched = None

    def update(self, landmarks: Sequence[Landmark] | None) -> DoodleResult:
        sign = classify_doodle_pose(landmarks, self._config)

        if sign is None:
            # A short flicker breaks the pose for a frame. Keep the hold for a
            # small grace window, but release a latched sign at once.
            if (
                self._hold_sign is not None
                and self._latched is None
                and self._grace < self._config.grace_frames
            ):
                self._grace += 1
            else:
                self.reset()
            return DoodleResult(None, 0.0, None)

        self._grace = 0
        if sign != self._hold_sign:
            self._hold_sign = sign
            self._hold_count = 1
            self._latched = None
        elif sign != self._latched:
            self._hold_count += 1

        triggered = None
        if self._latched is None and self._hold_count >= self._config.hold_frames:
            self._latched = sign
            triggered = SIGN_DOODLES[sign]

        if self._latched == sign:
            progress = 1.0
        else:
            progress = min(1.0, self._hold_count / self._config.hold_frames)
        return DoodleResult(SIGN_DOODLES[sign], progress, triggered)
