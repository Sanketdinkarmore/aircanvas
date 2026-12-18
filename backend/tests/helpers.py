"""Shared test helpers: synthetic hand landmarks and image frames."""

from __future__ import annotations

import cv2
import numpy as np

from backend.landmarks import Landmark
from backend.vision import HandDetection

PALM_SIZE = 0.25


def make_hand(
    *,
    index: bool = False,
    middle: bool = False,
    ring: bool = False,
    pinky: bool = False,
    thumb_tip: tuple[float, float] | None = None,
    index_tip: tuple[float, float] | None = None,
) -> list[Landmark]:
    """Build 21 landmarks in a palm-up pose. Selected fingers are extended."""
    points: list[tuple[float, float]] = [(0.50, 0.85)] * 21

    # Thumb chain.
    points[1] = (0.44, 0.79)
    points[2] = (0.38, 0.75)
    points[3] = (0.33, 0.71)
    points[4] = thumb_tip if thumb_tip is not None else (0.30, 0.68)

    # Index finger (MCP 5, PIP 6, DIP 7, tip 8).
    points[5] = (0.42, 0.63)
    if index:
        points[6], points[7], points[8] = (0.42, 0.54), (0.42, 0.45), (0.42, 0.36)
    else:
        points[6], points[7], points[8] = (0.42, 0.58), (0.43, 0.63), (0.44, 0.68)

    # Middle finger (MCP 9, PIP 10, DIP 11, tip 12).
    points[9] = (0.50, 0.60)
    if middle:
        points[10], points[11], points[12] = (0.50, 0.50), (0.50, 0.42), (0.50, 0.32)
    else:
        points[10], points[11], points[12] = (0.50, 0.56), (0.51, 0.61), (0.52, 0.66)

    # Ring finger (MCP 13, PIP 14, DIP 15, tip 16).
    points[13] = (0.57, 0.62)
    if ring:
        points[14], points[15], points[16] = (0.58, 0.53), (0.59, 0.46), (0.60, 0.37)
    else:
        points[14], points[15], points[16] = (0.57, 0.58), (0.57, 0.63), (0.58, 0.68)

    # Pinky finger (MCP 17, PIP 18, DIP 19, tip 20).
    points[17] = (0.64, 0.65)
    if pinky:
        points[18], points[19], points[20] = (0.66, 0.57), (0.67, 0.50), (0.68, 0.42)
    else:
        points[18], points[19], points[20] = (0.64, 0.61), (0.64, 0.66), (0.65, 0.71)

    if index_tip is not None:
        points[8] = index_tip

    return [Landmark(x=x, y=y, z=0.0) for x, y in points]


def pinch_hand(ratio: float) -> list[Landmark]:
    """Index-extended hand with thumb tip placed at `ratio` x palm size from index tip."""
    hand = make_hand(index=True)
    tip = hand[8]
    hand[4] = Landmark(x=tip.x - ratio * PALM_SIZE, y=tip.y, z=0.0)
    return hand


def make_jpeg(width: int = 160, height: int = 120, quality: int = 80) -> bytes:
    frame = np.zeros((height, width, 3), dtype=np.uint8)
    frame[:, :, 1] = 36
    ok, encoded = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    assert ok
    return encoded.tobytes()


def make_png(width: int = 160, height: int = 120) -> bytes:
    frame = np.zeros((height, width, 3), dtype=np.uint8)
    ok, encoded = cv2.imencode(".png", frame)
    assert ok
    return encoded.tobytes()


def detection_from(hand: list[Landmark], confidence: float = 0.93) -> HandDetection:
    return HandDetection(
        landmarks=tuple(hand),
        handedness="Right",
        confidence=confidence,
    )


class StaticTracker:
    """Fake tracker that returns the same detection for every frame."""

    def __init__(self, detection: HandDetection | None = None, error: Exception | None = None):
        self.detection = detection
        self.error = error
        self.calls = 0
        self.closed = False

    def detect(self, frame):
        self.calls += 1
        if self.error is not None:
            raise self.error
        return self.detection

    def close(self) -> None:
        self.closed = True
