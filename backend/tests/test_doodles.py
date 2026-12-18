from __future__ import annotations

import pytest

from backend.config import Settings
from backend.doodles import (
    DOODLE_IDS,
    SIGN_DOODLES,
    DoodleConfig,
    DoodleRecognizer,
    classify_doodle_pose,
    thumb_extended,
)
from backend.pipeline import TrackingSession
from backend.tests.helpers import StaticTracker, detection_from, make_hand, make_jpeg, pinch_hand

# Thumb tip far from the index knuckle (0.42, 0.63): about 0.97 palm sizes.
THUMB_OUT = (0.18, 0.66)


def sign_hand(sign: str):
    """Build a synthetic hand for one doodle sign."""
    if sign == "rock":
        return make_hand(index=True, pinky=True)
    if sign == "victory":
        return make_hand(index=True, middle=True)
    if sign == "thumbs_up":
        return make_hand(thumb_tip=THUMB_OUT)
    if sign == "fist":
        return make_hand()
    if sign == "three":
        return make_hand(index=True, middle=True, ring=True)
    if sign == "shaka":
        return make_hand(pinky=True, thumb_tip=THUMB_OUT)
    if sign == "bunny":
        return make_hand(middle=True, ring=True, thumb_tip=THUMB_OUT)
    if sign == "fox":
        return make_hand(middle=True, ring=True, pinky=True)
    if sign == "crown":
        return make_hand(index=True, ring=True, pinky=True)
    if sign == "moon":
        return make_hand(pinky=True)
    if sign == "cone":
        return make_hand(ring=True, pinky=True)
    if sign == "wings":
        return make_hand(middle=True, pinky=True)
    raise AssertionError(f"unknown sign {sign}")


def test_every_sign_maps_to_a_unique_doodle():
    assert set(SIGN_DOODLES) == {
        "rock",
        "victory",
        "thumbs_up",
        "fist",
        "three",
        "shaka",
        "bunny",
        "fox",
        "crown",
        "moon",
        "cone",
        "wings",
    }
    assert sorted(SIGN_DOODLES.values()) == sorted(DOODLE_IDS)
    assert len(set(DOODLE_IDS)) == len(DOODLE_IDS)


@pytest.mark.parametrize(
    ("sign", "doodle"),
    [
        ("rock", "cat"),
        ("victory", "star"),
        ("thumbs_up", "heart"),
        ("fist", "panda"),
        ("three", "flower"),
        ("shaka", "rainbow"),
        ("bunny", "bunny"),
        ("fox", "fox"),
        ("crown", "crown"),
        ("moon", "moon"),
        ("cone", "ice_cream"),
        ("wings", "butterfly"),
    ],
)
def test_classify_doodle_pose_recognizes_each_sign(sign, doodle):
    assert SIGN_DOODLES[sign] == doodle
    assert classify_doodle_pose(sign_hand(sign)) == sign


def test_drawing_and_open_palm_poses_are_not_doodles():
    # Point Mode draw: index only.
    assert classify_doodle_pose(make_hand(index=True)) is None
    # Point Mode lift: open palm with all four fingers.
    assert classify_doodle_pose(make_hand(index=True, middle=True, ring=True, pinky=True)) is None
    # Pinch pose: index extended with the thumb close to its tip.
    assert classify_doodle_pose(pinch_hand(0.10)) is None
    # Two raised fingers with a random extra finger is not a sign.
    assert classify_doodle_pose(make_hand(index=True, ring=True)) is None
    # A single ring finger is not a sign.
    assert classify_doodle_pose(make_hand(ring=True)) is None
    # Middle + ring with a folded thumb is not a sign (bunny needs the thumb out).
    assert classify_doodle_pose(make_hand(middle=True, ring=True)) is None
    # Pinky with the thumb out is a different doodle than pinky with the thumb folded.
    assert SIGN_DOODLES[classify_doodle_pose(make_hand(pinky=True))] == "moon"
    assert SIGN_DOODLES[classify_doodle_pose(sign_hand("shaka"))] == "rainbow"
    # Missing landmarks.
    assert classify_doodle_pose(None) is None
    assert classify_doodle_pose(make_hand(index=True)[:10]) is None


def test_thumb_extension_separates_fist_from_thumbs_up():
    config = DoodleConfig()
    assert thumb_extended(sign_hand("fist"), config) is False
    assert thumb_extended(sign_hand("thumbs_up"), config) is True


def test_hold_frames_trigger_once_and_need_release():
    recognizer = DoodleRecognizer(DoodleConfig(hold_frames=5))
    rock = sign_hand("rock")

    results = [recognizer.update(rock) for _ in range(4)]
    assert all(result.triggered is None for result in results)
    assert results[-1].doodle_sign == "cat"
    assert results[-1].progress == pytest.approx(4 / 5)
    assert results[-1].progress < 1.0

    triggered = recognizer.update(rock)
    assert triggered.triggered == "cat"
    assert triggered.progress == 1.0

    # Still holding the sign: no second trigger.
    for _ in range(4):
        held = recognizer.update(rock)
        assert held.triggered is None
        assert held.doodle_sign == "cat"
        assert held.progress == 1.0

    # Release the sign, then hold again to trigger the same doodle again.
    released = recognizer.update(make_hand(index=True))
    assert released.doodle_sign is None
    assert released.triggered is None
    for _ in range(5):
        result = recognizer.update(rock)
    assert result.triggered == "cat"


def test_short_flicker_keeps_the_hold_within_grace_window():
    recognizer = DoodleRecognizer(DoodleConfig(hold_frames=5, grace_frames=2))
    rock = sign_hand("rock")
    other = make_hand(index=True)

    for _ in range(3):
        recognizer.update(rock)
    # One bad frame: progress pauses but the hold is kept.
    assert recognizer.update(other).progress == 0.0
    assert recognizer.update(rock).progress == pytest.approx(4 / 5)
    assert recognizer.update(rock).triggered == "cat"

    # Three bad frames in a row reset the hold.
    recognizer.update(other)
    for _ in range(5):
        recognizer.update(rock)
    recognizer.update(other)
    recognizer.update(other)
    recognizer.update(other)
    first_again = recognizer.update(rock)
    assert first_again.triggered is None
    assert first_again.progress == pytest.approx(1 / 5)


def test_changing_sign_resets_the_hold_to_the_new_sign():
    recognizer = DoodleRecognizer(DoodleConfig(hold_frames=3))
    for _ in range(2):
        recognizer.update(sign_hand("rock"))
    changed = recognizer.update(sign_hand("victory"))
    assert changed.doodle_sign == "star"
    assert changed.progress == pytest.approx(1 / 3)
    recognizer.update(sign_hand("victory"))
    assert recognizer.update(sign_hand("victory")).triggered == "star"


def test_invalid_doodle_config_is_rejected():
    with pytest.raises(ValueError):
        DoodleConfig(hold_frames=0)
    with pytest.raises(ValueError):
        DoodleConfig(grace_frames=-1)
    with pytest.raises(ValueError):
        DoodleConfig(finger_extended_ratio=1.0)
    with pytest.raises(ValueError):
        DoodleConfig(thumb_extended_distance=0.0)


def test_pipeline_sends_doodle_fields_and_suppresses_drawing_during_sign():
    settings = Settings(min_frame_dimension=32, max_frame_dimension=320)
    tracker = StaticTracker(detection_from(sign_hand("rock")))
    session = TrackingSession(
        tracker=tracker,
        settings=settings,
        mode="point",
        doodle_config=DoodleConfig(hold_frames=3),
    )
    frame = make_jpeg(160, 120)

    first = session.process_frame(frame)
    assert first["hand_detected"] is True
    assert first["gesture"] == "idle"
    assert first["drawing_active"] is False
    assert first["doodle"] is None
    assert first["doodle_sign"] == "cat"
    assert first["doodle_progress"] == pytest.approx(1 / 3)

    assert session.process_frame(frame)["doodle"] is None
    triggered = session.process_frame(frame)
    assert triggered["doodle"] == "cat"
    assert triggered["doodle_sign"] == "cat"
    assert triggered["doodle_progress"] == 1.0
    assert triggered["drawing_active"] is False

    # Still holding the sign: one trigger only.
    assert session.process_frame(frame)["doodle"] is None


def test_pipeline_pinch_mode_fist_suppresses_pinch_drawing():
    settings = Settings(min_frame_dimension=32, max_frame_dimension=320)
    # A tight fist can put the thumb tip near the index tip, which would look
    # like a pinch. The doodle sign must keep the pen up.
    fist = make_hand(thumb_tip=(0.42, 0.68))
    assert classify_doodle_pose(fist) == "fist"
    assert session_pinch_pose(fist) is True
    tracker = StaticTracker(detection_from(fist))
    session = TrackingSession(
        tracker=tracker,
        settings=settings,
        mode="pinch",
        doodle_config=DoodleConfig(hold_frames=2),
    )
    frame = make_jpeg(160, 120)

    results = [session.process_frame(frame) for _ in range(4)]
    assert [result["doodle"] for result in results] == [None, "panda", None, None]
    assert all(result["drawing_active"] is False for result in results)
    assert all(result["doodle_sign"] == "panda" for result in results)


def session_pinch_pose(hand) -> bool:
    from backend.gestures import GestureConfig, GestureRecognizer

    recognizer = GestureRecognizer("pinch", GestureConfig(stability_frames=1))
    return recognizer.update(hand).drawing_active


def test_pipeline_restores_drawing_after_doodle_sign_is_released():
    settings = Settings(min_frame_dimension=32, max_frame_dimension=320)
    tracker = StaticTracker(detection_from(sign_hand("victory")))
    session = TrackingSession(
        tracker=tracker,
        settings=settings,
        mode="point",
        doodle_config=DoodleConfig(hold_frames=2),
    )
    frame = make_jpeg(160, 120)
    session.process_frame(frame)
    assert session.process_frame(frame)["doodle"] == "star"

    # Lower the sign to the Point Mode draw pose.
    tracker.detection = detection_from(make_hand(index=True))
    assert session.process_frame(frame)["gesture"] == "none"
    resumed = session.process_frame(frame)
    assert resumed["gesture"] == "draw"
    assert resumed["drawing_active"] is True
    assert resumed["doodle"] is None
    assert resumed["doodle_sign"] is None


def test_mode_switch_resets_doodle_hold():
    settings = Settings(min_frame_dimension=32, max_frame_dimension=320)
    tracker = StaticTracker(detection_from(sign_hand("rock")))
    session = TrackingSession(
        tracker=tracker,
        settings=settings,
        mode="point",
        doodle_config=DoodleConfig(hold_frames=2),
    )
    frame = make_jpeg(160, 120)
    session.process_frame(frame)
    assert session.process_frame(frame)["doodle"] == "cat"

    session.set_mode("pinch")
    after = session.process_frame(frame)
    assert after["doodle"] is None
    assert after["doodle_progress"] == pytest.approx(0.5)
    assert session.process_frame(frame)["doodle"] == "cat"


def test_websocket_delivers_doodle_trigger():
    from fastapi.testclient import TestClient

    from backend.main import create_app

    settings = Settings(
        environment="test",
        min_frame_dimension=32,
        max_frame_dimension=320,
        max_frame_bytes=10_000,
        cors_origins=("http://localhost:5173",),
    )
    tracker = StaticTracker(detection_from(sign_hand("thumbs_up")))
    with TestClient(create_app(settings=settings, tracker=tracker)) as client:
        with client.websocket_connect("/ws/tracking?mode=point") as ws:
            ws.receive_json()  # ready
            frame = make_jpeg(160, 120)
            last = None
            for _ in range(10):
                ws.send_bytes(frame)
                last = ws.receive_json()
            assert last["doodle"] == "heart"
            assert last["doodle_sign"] == "heart"
            assert last["doodle_progress"] == 1.0
            assert last["drawing_active"] is False
