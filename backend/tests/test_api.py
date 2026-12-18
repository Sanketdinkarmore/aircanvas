from __future__ import annotations

import json

from fastapi.testclient import TestClient

from backend.config import Settings
from backend.main import create_app
from backend.tests.helpers import (
    StaticTracker,
    detection_from,
    make_hand,
    make_jpeg,
)

TEST_SETTINGS = Settings(
    environment="test",
    min_frame_dimension=32,
    max_frame_dimension=320,
    max_frame_bytes=10_000,
    cors_origins=("http://localhost:5173",),
)


def make_app(tracker=None, settings=TEST_SETTINGS):
    return create_app(settings=settings, tracker=tracker or StaticTracker(None))


def test_health_and_root_report_service_status():
    with TestClient(make_app()) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json() == {
            "status": "ok",
            "service": "aircanvas-backend",
            "version": "0.2.0",
            "environment": "test",
            "model_loaded": True,
            "websocket": "/ws/tracking",
        }

        root = client.get("/")
        assert root.status_code == 200
        assert root.json()["health"] == "/health"
        assert root.json()["websocket"] == "/ws/tracking"


def test_cors_allows_configured_origin_only():
    with TestClient(make_app()) as client:
        allowed = client.get("/health", headers={"Origin": "http://localhost:5173"})
        assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"

        blocked = client.get("/health", headers={"Origin": "https://example.com"})
        assert "access-control-allow-origin" not in blocked.headers


def test_health_is_degraded_and_ws_refuses_when_model_fails(monkeypatch):
    def fail_to_load(*args, **kwargs):
        raise FileNotFoundError("hand_landmarker.task is missing")

    monkeypatch.setattr("backend.main.HandLandmarkerTracker", fail_to_load)
    app = create_app(settings=TEST_SETTINGS, tracker=None)

    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "degraded"
        assert health.json()["model_loaded"] is False

        with client.websocket_connect("/ws/tracking") as ws:
            message = ws.receive_json()
        assert message["type"] == "error"
        assert message["code"] == "model_unavailable"


def test_websocket_ready_ping_and_blank_frame():
    with TestClient(make_app()) as client:
        with client.websocket_connect("/ws/tracking?mode=point") as ws:
            ready = ws.receive_json()
            assert ready == {
                "type": "ready",
                "mode": "point",
                "model": "hand_landmarker",
                "version": "0.2.0",
            }

            ws.send_text(json.dumps({"type": "ping"}))
            assert ws.receive_json() == {"type": "pong"}

            ws.send_bytes(make_jpeg(160, 120))
            result = ws.receive_json()
            assert result["type"] == "tracking"
            assert result["hand_detected"] is False
            assert result["gesture"] == "none"
            assert result["mode"] == "point"
            assert result["drawing_active"] is False
            assert result["index_tip"] is None
            assert result["thumb_tip"] is None
            assert result["landmarks"] == []
            assert result["tracking_confidence"] is None
            assert result["frame_size"] == {"width": 160, "height": 120}
            assert result["fps"] == 0.0
            assert result["processing_ms"] >= 0
            assert isinstance(result["timestamp_ms"], int)


def test_websocket_bad_input_returns_errors_and_keeps_connection_open():
    with TestClient(make_app()) as client:
        with client.websocket_connect("/ws/tracking") as ws:
            ws.receive_json()  # ready

            ws.send_bytes(b"this is not an image")
            error = ws.receive_json()
            assert error["type"] == "error"
            assert error["code"] == "invalid_frame"

            ws.send_bytes(b"\xff\xd8" + b"0" * 20_000)
            error = ws.receive_json()
            assert error["code"] == "invalid_frame"
            assert "larger than" in error["message"]

            ws.send_text("{not json")
            assert ws.receive_json()["code"] == "invalid_json"

            ws.send_text("[]")
            assert ws.receive_json()["code"] == "invalid_message"

            ws.send_text(json.dumps({"type": "wave"}))
            assert ws.receive_json()["code"] == "unsupported_message"

            ws.send_text(json.dumps({"type": "config", "mode": "wave"}))
            assert ws.receive_json()["code"] == "invalid_mode"

            ws.send_text("x" * 5000)
            assert ws.receive_json()["code"] == "message_too_large"

            # The connection still works after every bad message.
            ws.send_text(json.dumps({"type": "config", "mode": "pinch"}))
            assert ws.receive_json() == {"type": "config", "mode": "pinch"}

            ws.send_bytes(make_jpeg())
            result = ws.receive_json()
            assert result["type"] == "tracking"
            assert result["mode"] == "pinch"
            assert result["hand_detected"] is False


def test_websocket_reports_processing_errors_without_closing():
    tracker = StaticTracker(error=RuntimeError("simulated detection failure"))
    with TestClient(make_app(tracker)) as client:
        with client.websocket_connect("/ws/tracking") as ws:
            ws.receive_json()  # ready
            ws.send_bytes(make_jpeg())
            error = ws.receive_json()
            assert error["type"] == "error"
            assert error["code"] == "processing_error"
            assert tracker.calls == 1

            ws.send_text(json.dumps({"type": "ping"}))
            assert ws.receive_json() == {"type": "pong"}


def test_websocket_tracks_point_drawing_and_switches_mode():
    tracker = StaticTracker(detection_from(make_hand(index=True), confidence=0.95))
    with TestClient(make_app(tracker)) as client:
        with client.websocket_connect("/ws/tracking?mode=point") as ws:
            assert ws.receive_json()["mode"] == "point"

            ws.send_bytes(make_jpeg())
            pending = ws.receive_json()
            assert pending["hand_detected"] is True
            assert pending["gesture"] == "none"
            assert pending["drawing_active"] is False

            ws.send_bytes(make_jpeg())
            active = ws.receive_json()
            assert active["hand_detected"] is True
            assert active["gesture"] == "draw"
            assert active["drawing_active"] is True
            assert active["index_tip"] == {"x": 0.42, "y": 0.36}
            assert active["thumb_tip"] == {"x": 0.3, "y": 0.68}
            assert active["tracking_confidence"] == 0.95
            assert len(active["landmarks"]) == 21

            ws.send_text(json.dumps({"type": "config", "mode": "pinch"}))
            assert ws.receive_json() == {"type": "config", "mode": "pinch"}

            # Mode switches reset stability, so the first frame cannot draw.
            ws.send_bytes(make_jpeg())
            after_switch = ws.receive_json()
            assert after_switch["mode"] == "pinch"
            assert after_switch["gesture"] == "none"
            assert after_switch["drawing_active"] is False

            # Thumb and index are far apart in this pose: pinch mode lifts the pen.
            ws.send_bytes(make_jpeg())
            lifted = ws.receive_json()
            assert lifted["mode"] == "pinch"
            assert lifted["gesture"] == "lift"
            assert lifted["drawing_active"] is False


def test_websocket_rejects_invalid_query_mode():
    with TestClient(make_app()) as client:
        with client.websocket_connect("/ws/tracking?mode=wave") as ws:
            error = ws.receive_json()
        assert error["type"] == "error"
        assert error["code"] == "invalid_mode"


def test_websocket_accepts_png_frames():
    with TestClient(make_app()) as client:
        with client.websocket_connect("/ws/tracking") as ws:
            ws.receive_json()
            from backend.tests.helpers import make_png

            ws.send_bytes(make_png(96, 80))
            result = ws.receive_json()
            assert result["type"] == "tracking"
            assert result["frame_size"] == {"width": 96, "height": 80}
