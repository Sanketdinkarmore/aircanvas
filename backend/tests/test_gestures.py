from __future__ import annotations

import pytest

from backend.gestures import (
    GESTURE_DRAW,
    GESTURE_IDLE,
    GESTURE_LIFT,
    GESTURE_NONE,
    GestureConfig,
    GestureRecognizer,
    GestureResult,
    classify_point_pose,
    pinch_distance,
)
from backend.landmarks import Landmark
from backend.tests.helpers import make_hand, pinch_hand


def settle(recognizer: GestureRecognizer, landmarks, frames: int = 2) -> GestureResult:
    result = GestureResult(GESTURE_NONE, False)
    for _ in range(frames):
        result = recognizer.update(landmarks)
    return result


def test_point_pose_classification():
    config = GestureConfig()
    point = make_hand(index=True)
    palm = make_hand(index=True, middle=True, ring=True, pinky=True)
    fist = make_hand()

    assert classify_point_pose(point, config) == GESTURE_DRAW
    assert classify_point_pose(palm, config) == GESTURE_LIFT
    assert classify_point_pose(fist, config) == GESTURE_IDLE
    # Two raised fingers are not a drawing gesture.
    assert classify_point_pose(make_hand(index=True, middle=True), config) == GESTURE_IDLE


def test_point_mode_needs_stable_frames_before_drawing():
    recognizer = GestureRecognizer("point", GestureConfig(stability_frames=2))
    point = make_hand(index=True)

    assert recognizer.update(point) == GestureResult(GESTURE_NONE, False)
    assert recognizer.update(point) == GestureResult(GESTURE_DRAW, True)
    assert recognizer.update(point) == GestureResult(GESTURE_DRAW, True)


def test_open_palm_lifts_pen_after_stability_delay():
    recognizer = GestureRecognizer("point", GestureConfig(stability_frames=2))
    point = make_hand(index=True)
    palm = make_hand(index=True, middle=True, ring=True, pinky=True)
    assert settle(recognizer, point).drawing_active is True

    # One palm frame is not enough, so a brief flicker does not stop the stroke.
    assert recognizer.update(palm) == GestureResult(GESTURE_DRAW, True)
    assert recognizer.update(palm) == GestureResult(GESTURE_LIFT, False)
    assert recognizer.update(palm).drawing_active is False


def test_hand_disappearing_lifts_pen_immediately_and_resets_history():
    recognizer = GestureRecognizer("point", GestureConfig(stability_frames=2))
    point = make_hand(index=True)
    assert settle(recognizer, point).drawing_active is True

    assert recognizer.update(None) == GestureResult(GESTURE_NONE, False)
    # Returning to the pose starts a new stable gesture; no instant stroke.
    assert recognizer.update(point) == GestureResult(GESTURE_NONE, False)
    assert recognizer.update(point) == GestureResult(GESTURE_DRAW, True)


def test_too_few_landmarks_are_treated_as_no_hand():
    recognizer = GestureRecognizer("point")
    partial = make_hand(index=True)[:10]
    result = settle(recognizer, partial, frames=3)
    assert result == GestureResult(GESTURE_NONE, False)


def test_noisy_single_frame_does_not_switch_gesture():
    recognizer = GestureRecognizer("point", GestureConfig(stability_frames=2))
    point = make_hand(index=True)
    palm = make_hand(index=True, middle=True, ring=True, pinky=True)
    assert settle(recognizer, point).drawing_active is True

    assert recognizer.update(palm).drawing_active is True
    assert recognizer.update(point).drawing_active is True
    assert recognizer.update(palm).drawing_active is True


def test_pinch_uses_hysteresis_thresholds():
    config = GestureConfig()
    recognizer = GestureRecognizer("pinch", GestureConfig(stability_frames=1))

    assert pinch_distance(pinch_hand(0.10)) == pytest.approx(0.10, abs=1e-3)
    assert recognizer.update(pinch_hand(0.10)) == GestureResult(GESTURE_DRAW, True)
    # Between pinch_on (0.30) and pinch_off (0.42): stay engaged.
    assert config.pinch_on < 0.36 < config.pinch_off
    assert recognizer.update(pinch_hand(0.36)) == GestureResult(GESTURE_DRAW, True)
    # Above pinch_off: release.
    assert recognizer.update(pinch_hand(0.46)) == GestureResult(GESTURE_LIFT, False)
    # In the hysteresis band again: stay released until pinch_on is crossed.
    assert recognizer.update(pinch_hand(0.36)) == GestureResult(GESTURE_LIFT, False)
    assert recognizer.update(pinch_hand(0.28)) == GestureResult(GESTURE_DRAW, True)


def test_pinch_mode_ignores_index_pointing_pose():
    recognizer = GestureRecognizer("pinch", GestureConfig(stability_frames=1))
    point_pose_with_thumb_far = make_hand(index=True)
    assert pinch_distance(point_pose_with_thumb_far) > GestureConfig().pinch_off
    assert recognizer.update(point_pose_with_thumb_far) == GestureResult(GESTURE_LIFT, False)


def test_hand_disappearing_resets_pinch_engagement():
    recognizer = GestureRecognizer("pinch", GestureConfig(stability_frames=1))
    assert recognizer.update(pinch_hand(0.10)).drawing_active is True
    assert recognizer.update(None) == GestureResult(GESTURE_NONE, False)
    # 0.36 was enough to keep a pinch engaged before. After reset it must not draw.
    assert recognizer.update(pinch_hand(0.36)) == GestureResult(GESTURE_LIFT, False)
    assert recognizer.update(pinch_hand(0.28)) == GestureResult(GESTURE_DRAW, True)


def test_point_mode_requires_clearly_extended_index():
    config = GestureConfig()
    # This index tip sits just above its PIP joint (ratio about 1.12), so it is
    # not clearly extended and must not start a drawing stroke.
    barely_raised = make_hand(index=True, index_tip=(0.42, 0.50))
    assert classify_point_pose(barely_raised, config) == GESTURE_IDLE
    assert classify_point_pose(make_hand(index=True), config) == GESTURE_DRAW


def test_mode_switch_resets_stability_and_pinch_state():
    recognizer = GestureRecognizer("pinch", GestureConfig(stability_frames=2))
    pinch = pinch_hand(0.10)
    assert recognizer.update(pinch) == GestureResult(GESTURE_NONE, False)
    assert recognizer.update(pinch) == GestureResult(GESTURE_DRAW, True)

    assert recognizer.set_mode("point") == "point"
    assert recognizer.stable_gesture == GESTURE_NONE
    # Point pose needs two new stable frames after the switch.
    point = make_hand(index=True)
    assert recognizer.update(point) == GestureResult(GESTURE_NONE, False)
    assert recognizer.update(point) == GestureResult(GESTURE_DRAW, True)

    # Switching to the same mode does not reset an active gesture.
    assert recognizer.set_mode("point") == "point"
    assert recognizer.update(point) == GestureResult(GESTURE_DRAW, True)


def test_invalid_mode_is_rejected():
    with pytest.raises(ValueError):
        GestureRecognizer("wave")
    recognizer = GestureRecognizer("point")
    with pytest.raises(ValueError):
        recognizer.set_mode("wave")


def test_invalid_config_is_rejected():
    with pytest.raises(ValueError):
        GestureConfig(stability_frames=0)
    with pytest.raises(ValueError):
        GestureConfig(pinch_on=0.6, pinch_off=0.5)
    with pytest.raises(ValueError):
        GestureConfig(finger_extended_ratio=1.0)


def test_gesture_geometry_is_translation_invariant():
    point = make_hand(index=True)
    shifted = [Landmark(p.x + 0.07, p.y - 0.04, p.z) for p in point]
    config = GestureConfig()
    assert classify_point_pose(shifted, config) == classify_point_pose(point, config) == GESTURE_DRAW

    palm = make_hand(index=True, middle=True, ring=True, pinky=True)
    shifted_palm = [Landmark(p.x - 0.05, p.y + 0.03, p.z) for p in palm]
    assert classify_point_pose(shifted_palm, config) == GESTURE_LIFT
