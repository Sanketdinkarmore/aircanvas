"""Per-connection tracking pipeline: decode -> detect -> gesture -> response."""

from __future__ import annotations

import time
from collections import deque

from .config import Settings
from .doodles import DoodleConfig, DoodleRecognizer
from .gestures import (
    GESTURE_IDLE,
    GESTURE_NONE,
    MODE_POINT,
    GestureConfig,
    GestureRecognizer,
    validate_mode,
)
from .landmarks import Landmark, clamp01
from .schemas import TrackingMessage
from .vision import HandTracker, decode_frame


def _landmark_dict(landmark: Landmark) -> dict[str, float]:
    return {
        "x": round(clamp01(landmark.x), 6),
        "y": round(clamp01(landmark.y), 6),
        "z": round(float(landmark.z), 6),
    }


class TrackingSession:
    """State for one WebSocket client. One session handles one frame at a time."""

    def __init__(
        self,
        tracker: HandTracker,
        settings: Settings,
        mode: str = MODE_POINT,
        gesture_config: GestureConfig | None = None,
        doodle_config: DoodleConfig | None = None,
    ) -> None:
        self._tracker = tracker
        self._settings = settings
        self._gestures = GestureRecognizer(mode=validate_mode(mode), config=gesture_config)
        self._doodles = DoodleRecognizer(config=doodle_config)
        self._frame_times: deque[float] = deque(maxlen=30)

    @property
    def mode(self) -> str:
        return self._gestures.mode

    def set_mode(self, mode: str) -> str:
        next_mode = self._gestures.set_mode(mode)
        self._doodles.reset()
        return next_mode

    def _update_fps(self, now: float) -> float:
        self._frame_times.append(now)
        if len(self._frame_times) < 2:
            return 0.0
        span = self._frame_times[-1] - self._frame_times[0]
        if span <= 0:
            return 0.0
        return round((len(self._frame_times) - 1) / span, 1)

    def process_frame(self, frame_bytes: bytes) -> dict:
        """Process one encoded frame and return a TrackingMessage dictionary.

        Raises FrameDecodeError for bad input. Tracker errors propagate so the
        caller can report a processing error.
        """
        started = time.perf_counter()
        frame = decode_frame(
            frame_bytes,
            max_bytes=self._settings.max_frame_bytes,
            min_dimension=self._settings.min_frame_dimension,
            max_dimension=self._settings.max_frame_dimension,
        )
        height, width = frame.shape[:2]

        detection = self._tracker.detect(frame)
        landmarks: tuple[Landmark, ...] = ()
        if detection is not None:
            landmarks = tuple(detection.landmarks)
        hand_detected = len(landmarks) >= 21

        hand_landmarks = landmarks[:21] if hand_detected else None
        doodle = self._doodles.update(hand_landmarks)
        # While a doodle sign is held, the pen is up and the draw pose is not
        # evaluated, so a pinch-like fist can never paint by accident.
        gesture = self._gestures.update(None if doodle.doodle_sign else hand_landmarks)
        fps = self._update_fps(time.perf_counter())
        processing_ms = round((time.perf_counter() - started) * 1000.0, 2)

        if hand_detected:
            normalized = [_landmark_dict(point) for point in landmarks[:21]]
            index_tip = {"x": normalized[8]["x"], "y": normalized[8]["y"]}
            thumb_tip = {"x": normalized[4]["x"], "y": normalized[4]["y"]}
            confidence = None
            if detection is not None and detection.confidence is not None:
                confidence = round(clamp01(detection.confidence), 3)
        else:
            normalized = []
            index_tip = None
            thumb_tip = None
            confidence = None

        if not hand_detected:
            gesture_name = GESTURE_NONE
        elif doodle.doodle_sign:
            gesture_name = GESTURE_IDLE
        else:
            gesture_name = gesture.gesture

        message = TrackingMessage(
            hand_detected=hand_detected,
            gesture=gesture_name,
            mode=self._gestures.mode,
            drawing_active=bool(hand_detected and not doodle.doodle_sign and gesture.drawing_active),
            index_tip=index_tip,
            thumb_tip=thumb_tip,
            landmarks=normalized,
            doodle=doodle.triggered,
            doodle_sign=doodle.doodle_sign,
            doodle_progress=doodle.progress,
            fps=fps,
            tracking_confidence=confidence,
            frame_size={"width": width, "height": height},
            timestamp_ms=int(time.time() * 1000),
            processing_ms=processing_ms,
        )
        return message.model_dump(mode="json")
