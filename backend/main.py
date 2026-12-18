"""AirCanvas FastAPI application.

Endpoints:
- GET  /health          Service and model status.
- WS   /ws/tracking     Send binary image frames, receive tracking JSON.

Run locally from the project root:
    .venv/Scripts/python -m uvicorn backend.main:app --reload
"""

from __future__ import annotations

import asyncio
import json
import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware

from .config import Settings
from .gestures import VALID_MODES
from .pipeline import TrackingSession
from .schemas import HealthResponse
from .vision import FrameDecodeError, HandLandmarkerTracker

logger = logging.getLogger("aircanvas")

MAX_CONTROL_MESSAGE_BYTES = 4096


async def _send_error(websocket: WebSocket, code: str, message: str) -> None:
    await websocket.send_json({"type": "error", "code": code, "message": message})


def create_app(settings: Settings | None = None, tracker: Any | None = None) -> FastAPI:
    """Build the FastAPI application.

    `tracker` is an optional dependency injection point for tests. When it is
    omitted, the MediaPipe Hand Landmarker is created at startup.
    """
    app_settings = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.settings = app_settings
        app.state.tracker = tracker
        app.state.model_ready = False

        if tracker is None:
            try:
                # Model loading is CPU and disk work. Do it once, off the event loop.
                app.state.tracker = await run_in_threadpool(
                    HandLandmarkerTracker, app_settings.model_path
                )
                logger.info("Hand landmark model loaded from %s", app_settings.model_path)
            except Exception:
                app.state.tracker = None
                logger.exception(
                    "Hand landmark model could not be loaded. "
                    "The API is running in degraded mode."
                )
        else:
            logger.info("Using injected hand tracker: %s", type(tracker).__name__)

        app.state.model_ready = app.state.tracker is not None
        app.state.inference_lock = asyncio.Lock()

        if not app.state.model_ready:
            logger.warning("Tracking endpoint will report model_unavailable.")

        try:
            yield
        finally:
            active_tracker = app.state.tracker
            app.state.tracker = None
            app.state.model_ready = False
            if active_tracker is not None:
                try:
                    active_tracker.close()
                except Exception:  # pragma: no cover - defensive cleanup
                    logger.exception("Error while closing the hand tracker.")

    app = FastAPI(
        title="AirCanvas API",
        description=(
            "Hand tracking backend for AirCanvas. Frames are processed in memory "
            "and are never stored or recorded."
        ),
        version=app_settings.version,
        lifespan=lifespan,
        docs_url="/docs",
        redoc_url=None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(app_settings.cors_origins),
        allow_credentials=False,
        allow_methods=["GET"],
        allow_headers=["*"],
    )

    @app.get("/", include_in_schema=False)
    async def root() -> dict[str, str]:
        return {
            "service": "aircanvas-backend",
            "version": app_settings.version,
            "health": "/health",
            "websocket": "/ws/tracking",
            "docs": "/docs",
        }

    @app.get("/health", response_model=HealthResponse, tags=["system"])
    async def health(request: Request) -> HealthResponse:
        ready = bool(getattr(request.app.state, "model_ready", False))
        return HealthResponse(
            status="ok" if ready else "degraded",
            version=app_settings.version,
            environment=app_settings.environment,
            model_loaded=ready,
        )

    @app.websocket("/ws/tracking")
    async def tracking_socket(
        websocket: WebSocket,
        mode: str = Query(default=app_settings.default_mode),
    ) -> None:
        """Persistent tracking connection.

        Client -> server:
        - Binary frame: JPEG, PNG or WebP. Maximum size and dimensions come from Settings.
        - Text JSON: {"type": "config", "mode": "point" | "pinch"} or {"type": "ping"}.

        Server -> client:
        - {"type": "ready", ...} once after connect.
        - TrackingMessage for each valid frame.
        - {"type": "error", "code": ..., "message": ...} for bad input. The connection stays open.
        - {"type": "config", "mode": ...} after a mode change.
        - {"type": "pong"} after a ping.

        Frames are handled one at a time. Processing waits for the current frame
        before reading the next one, so stale frames cannot pile up.
        """
        await websocket.accept()

        if mode not in VALID_MODES:
            await _send_error(
                websocket, "invalid_mode", "Mode must be 'point' or 'pinch'."
            )
            await websocket.close(code=1008)
            return

        state = websocket.app.state
        tracker = getattr(state, "tracker", None)
        if tracker is None:
            await _send_error(
                websocket,
                "model_unavailable",
                "Hand tracking is unavailable because the model is not loaded.",
            )
            await websocket.close(code=1011)
            return

        session = TrackingSession(
            tracker=tracker,
            settings=state.settings,
            mode=mode,
        )
        await websocket.send_json(
            {
                "type": "ready",
                "mode": session.mode,
                "model": "hand_landmarker",
                "version": app_settings.version,
            }
        )

        try:
            while True:
                message = await websocket.receive()
                if message["type"] == "websocket.disconnect":
                    break

                frame_bytes = message.get("bytes")
                if frame_bytes is not None:
                    try:
                        async with state.inference_lock:
                            result = await run_in_threadpool(
                                session.process_frame, frame_bytes
                            )
                    except FrameDecodeError as exc:
                        await _send_error(websocket, "invalid_frame", str(exc))
                        continue
                    except Exception:
                        logger.exception("Frame processing failed.")
                        await _send_error(
                            websocket,
                            "processing_error",
                            "The frame could not be processed. Please try again.",
                        )
                        continue
                    await websocket.send_json(result)
                    continue

                text = message.get("text")
                if text is None:
                    await _send_error(
                        websocket,
                        "unsupported_message",
                        "Send a binary image frame or a JSON control message.",
                    )
                    continue

                if len(text.encode("utf-8")) > MAX_CONTROL_MESSAGE_BYTES:
                    await _send_error(
                        websocket,
                        "message_too_large",
                        f"Control messages must be at most {MAX_CONTROL_MESSAGE_BYTES} bytes.",
                    )
                    continue

                try:
                    control = json.loads(text)
                except json.JSONDecodeError:
                    await _send_error(
                        websocket, "invalid_json", "Control message must be valid JSON."
                    )
                    continue

                if not isinstance(control, dict):
                    await _send_error(
                        websocket,
                        "invalid_message",
                        "Control message must be a JSON object.",
                    )
                    continue

                kind = control.get("type")
                if kind == "ping":
                    await websocket.send_json({"type": "pong"})
                elif kind == "config":
                    new_mode = control.get("mode")
                    if new_mode not in VALID_MODES:
                        await _send_error(
                            websocket,
                            "invalid_mode",
                            "Mode must be 'point' or 'pinch'.",
                        )
                        continue
                    session.set_mode(new_mode)
                    await websocket.send_json({"type": "config", "mode": session.mode})
                else:
                    await _send_error(
                        websocket,
                        "unsupported_message",
                        "Supported control types are 'config' and 'ping'.",
                    )
        except WebSocketDisconnect:
            pass
        except Exception:  # pragma: no cover - last-resort connection cleanup
            logger.exception("Tracking WebSocket closed with an unexpected error.")
            try:
                await websocket.close(code=1011)
            except Exception:
                pass

    return app


app = create_app()
