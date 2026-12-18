"""OpenCV frame decoding and MediaPipe Hand Landmarker detection."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

import cv2
import numpy as np

from .config import DEFAULT_MODEL_PATH
from .landmarks import Landmark, clamp01


class FrameDecodeError(ValueError):
    """The incoming frame is empty, too large, or not a supported image."""


@dataclass(frozen=True, slots=True)
class HandDetection:
    landmarks: tuple[Landmark, ...]
    handedness: str | None = None
    confidence: float | None = None


class HandTracker(Protocol):
    """Interface used by the tracking pipeline. Tests can inject a fake."""

    def detect(self, frame: np.ndarray) -> HandDetection | None: ...

    def close(self) -> None: ...


def _has_supported_signature(data: bytes) -> bool:
    return (
        data[:2] == b"\xff\xd8"  # JPEG
        or data[:8] == b"\x89PNG\r\n\x1a\n"  # PNG
        or (data[:4] == b"RIFF" and data[8:12] == b"WEBP")  # WebP
    )


def decode_frame(
    data: bytes,
    *,
    max_bytes: int = 2_000_000,
    min_dimension: int = 64,
    max_dimension: int = 1280,
) -> np.ndarray:
    """Validate bytes and decode one BGR frame. Never stores the image."""
    if not isinstance(data, (bytes, bytearray, memoryview)):
        raise FrameDecodeError("The frame must be binary image data.")
    if len(data) == 0:
        raise FrameDecodeError("The frame is empty.")
    if len(data) > max_bytes:
        raise FrameDecodeError(f"The frame is larger than {max_bytes} bytes.")

    raw = bytes(data)
    if not _has_supported_signature(raw):
        raise FrameDecodeError("The frame is not a JPEG, PNG or WebP image.")

    buffer = np.frombuffer(raw, dtype=np.uint8)
    try:
        image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    except cv2.error as exc:
        raise FrameDecodeError("The frame could not be decoded.") from exc
    if image is None or image.ndim != 3 or image.shape[2] != 3:
        raise FrameDecodeError("The frame could not be decoded.")

    height, width = image.shape[:2]
    if min(height, width) < min_dimension:
        raise FrameDecodeError(
            f"The frame is too small. Minimum side is {min_dimension} pixels."
        )
    if max(height, width) > max_dimension:
        raise FrameDecodeError(
            f"The frame is too large. Maximum side is {max_dimension} pixels."
        )
    return image


class HandLandmarkerTracker:
    """MediaPipe Tasks Hand Landmarker in IMAGE mode.

    IMAGE mode is a good fit for a request/response WebSocket: each frame is
    processed once and the result is returned immediately, so no stale frame
    queue can build up. The model is loaded once per process.
    """

    def __init__(
        self,
        model_path: str | Path = DEFAULT_MODEL_PATH,
        *,
        num_hands: int = 1,
        min_hand_detection_confidence: float = 0.5,
        min_hand_presence_confidence: float = 0.5,
        min_tracking_confidence: float = 0.5,
    ) -> None:
        path = Path(model_path)
        if not path.is_file():
            raise FileNotFoundError(f"Hand landmark model not found at {path}.")

        # Imported lazily so the health endpoint can still start and report a
        # degraded state when MediaPipe is not available.
        import mediapipe as mp

        self._mp = mp
        vision = mp.tasks.vision
        options = vision.HandLandmarkerOptions(
            base_options=mp.tasks.BaseOptions(model_asset_path=str(path)),
            running_mode=vision.RunningMode.IMAGE,
            num_hands=num_hands,
            min_hand_detection_confidence=min_hand_detection_confidence,
            min_hand_presence_confidence=min_hand_presence_confidence,
            min_tracking_confidence=min_tracking_confidence,
        )
        self._landmarker = vision.HandLandmarker.create_from_options(options)
        self._closed = False

    def detect(self, frame: np.ndarray) -> HandDetection | None:
        if self._closed:
            raise RuntimeError("The hand tracker is closed.")
        if frame is None or frame.size == 0:
            return None

        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        rgb = np.ascontiguousarray(rgb, dtype=np.uint8)
        image = self._mp.Image(image_format=self._mp.ImageFormat.SRGB, data=rgb)
        result = self._landmarker.detect(image)

        if not result.hand_landmarks:
            return None

        raw_landmarks = result.hand_landmarks[0]
        landmarks = tuple(
            Landmark(
                x=clamp01(float(point.x)),
                y=clamp01(float(point.y)),
                z=float(point.z),
            )
            for point in raw_landmarks
        )

        handedness: str | None = None
        confidence: float | None = None
        handedness_lists = getattr(result, "handedness", None)
        if handedness_lists and handedness_lists[0]:
            category = handedness_lists[0][0]
            handedness = getattr(category, "category_name", None) or getattr(
                category, "display_name", None
            )
            score = getattr(category, "score", None)
            if score is not None:
                confidence = clamp01(float(score))

        return HandDetection(
            landmarks=landmarks,
            handedness=handedness,
            confidence=confidence,
        )

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        try:
            self._landmarker.close()
        except Exception:  # pragma: no cover - defensive cleanup
            pass
