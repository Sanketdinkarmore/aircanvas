from __future__ import annotations

import time

import cv2
import numpy as np
import pytest

from backend.config import DEFAULT_MODEL_PATH, Settings
from backend.pipeline import TrackingSession
from backend.vision import FrameDecodeError, HandLandmarkerTracker, decode_frame
from backend.tests.helpers import StaticTracker, detection_from, make_hand, make_jpeg, make_png, pinch_hand


def test_decode_jpeg_and_png():
    jpeg = decode_frame(make_jpeg(160, 120))
    assert jpeg.shape == (120, 160, 3)
    assert jpeg.dtype == np.uint8

    png = decode_frame(make_png(96, 80))
    assert png.shape == (80, 96, 3)


def test_decode_rejects_empty_frame():
    with pytest.raises(FrameDecodeError, match="empty"):
        decode_frame(b"")


def test_decode_rejects_non_binary_input():
    with pytest.raises(FrameDecodeError, match="binary"):
        decode_frame("not bytes")  # type: ignore[arg-type]


def test_decode_rejects_oversized_payload_before_open_cv():
    data = b"\xff\xd8" + b"0" * 2048
    with pytest.raises(FrameDecodeError, match="larger than"):
        decode_frame(data, max_bytes=1024)


def test_decode_rejects_unsupported_format():
    with pytest.raises(FrameDecodeError, match="JPEG"):
        decode_frame(b"GIF89a" + b"0" * 100)


def test_decode_rejects_corrupt_jpeg():
    with pytest.raises(FrameDecodeError, match="decoded"):
        decode_frame(b"\xff\xd8\xff\xe0" + b"\x00" * 64)


def test_decode_rejects_frame_that_is_too_small():
    with pytest.raises(FrameDecodeError, match="too small"):
        decode_frame(make_jpeg(48, 48), min_dimension=64)


def test_decode_rejects_frame_that_is_too_large():
    with pytest.raises(FrameDecodeError, match="too large"):
        decode_frame(make_png(400, 300), max_dimension=320)


def test_pipeline_without_hand_returns_consistent_empty_message():
    settings = Settings(min_frame_dimension=32, max_frame_dimension=320)
    session = TrackingSession(tracker=StaticTracker(None), settings=settings, mode="point")
    frame = make_jpeg(160, 120)

    first = session.process_frame(frame)
    assert first["type"] == "tracking"
    assert first["hand_detected"] is False
    assert first["gesture"] == "none"
    assert first["drawing_active"] is False
    assert first["mode"] == "point"
    assert first["landmarks"] == []
    assert first["index_tip"] is None
    assert first["thumb_tip"] is None
    assert first["tracking_confidence"] is None
    assert first["frame_size"] == {"width": 160, "height": 120}
    assert first["fps"] == 0.0
    assert first["processing_ms"] >= 0
    assert isinstance(first["timestamp_ms"], int)

    time.sleep(0.01)
    second = session.process_frame(frame)
    assert second["fps"] > 0.0


def test_pipeline_detects_point_gesture_after_stability_frames():
    settings = Settings(min_frame_dimension=32, max_frame_dimension=320)
    tracker = StaticTracker(detection_from(make_hand(index=True), confidence=0.912))
    session = TrackingSession(tracker=tracker, settings=settings, mode="point")
    frame = make_jpeg(160, 120)

    pending = session.process_frame(frame)
    assert pending["hand_detected"] is True
    assert pending["gesture"] == "none"
    assert pending["drawing_active"] is False
    assert len(pending["landmarks"]) == 21

    active = session.process_frame(frame)
    assert active["hand_detected"] is True
    assert active["gesture"] == "draw"
    assert active["drawing_active"] is True
    assert active["index_tip"] == {"x": 0.42, "y": 0.36}
    assert active["thumb_tip"] == {"x": 0.3, "y": 0.68}
    assert active["tracking_confidence"] == 0.912
    assert active["mode"] == "point"
    assert tracker.calls == 2

    for point in active["landmarks"]:
        assert 0.0 <= point["x"] <= 1.0
        assert 0.0 <= point["y"] <= 1.0
        assert set(point) == {"x", "y", "z"}


def test_pipeline_pinch_mode_and_mode_switch():
    settings = Settings(min_frame_dimension=32, max_frame_dimension=320)
    tracker = StaticTracker(detection_from(pinch_hand(0.10)))
    session = TrackingSession(tracker=tracker, settings=settings, mode="pinch")
    frame = make_jpeg(160, 120)

    assert session.process_frame(frame)["drawing_active"] is False
    assert session.process_frame(frame)["drawing_active"] is True
    assert session.process_frame(frame)["gesture"] == "draw"

    assert session.set_mode("point") == "point"
    # Pinch pose in point mode is an extended index with folded fingers, so it
    # needs two new stable frames after the mode switch.
    assert session.process_frame(frame)["gesture"] == "none"
    assert session.process_frame(frame)["gesture"] == "draw"
    assert session.process_frame(frame)["mode"] == "point"


def test_model_file_is_present():
    assert DEFAULT_MODEL_PATH.is_file()
    assert DEFAULT_MODEL_PATH.stat().st_size > 1_000_000


@pytest.mark.skipif(not DEFAULT_MODEL_PATH.is_file(), reason="hand landmark model is missing")
def test_real_hand_landmarker_loads_and_handles_a_blank_frame():
    tracker = HandLandmarkerTracker(DEFAULT_MODEL_PATH)
    try:
        blank = np.zeros((240, 320, 3), dtype=np.uint8)
        assert tracker.detect(blank) is None
    finally:
        tracker.close()

    with pytest.raises(RuntimeError, match="closed"):
        tracker.detect(blank)


@pytest.mark.skipif(not DEFAULT_MODEL_PATH.is_file(), reason="hand landmark model is missing")
def test_real_hand_landmarker_rejects_missing_model(tmp_path):
    with pytest.raises(FileNotFoundError):
        HandLandmarkerTracker(tmp_path / "missing.task")


def test_cv2_color_conversion_used_by_real_tracker_is_available():
    # Guards against a broken OpenCV install on headless deployments.
    frame = np.zeros((8, 8, 3), dtype=np.uint8)
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    assert rgb.shape == (8, 8, 3)
