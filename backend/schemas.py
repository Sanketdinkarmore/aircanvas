"""API response schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class Point2D(BaseModel):
    x: float
    y: float


class LandmarkOut(BaseModel):
    x: float
    y: float
    z: float = 0.0


class FrameSize(BaseModel):
    width: int
    height: int


DoodleId = Literal[
    "cat",
    "star",
    "heart",
    "panda",
    "flower",
    "rainbow",
    "bunny",
    "fox",
    "crown",
    "moon",
    "ice_cream",
    "butterfly",
]


class TrackingMessage(BaseModel):
    """One tracking result. Normalized coordinates are always between 0 and 1."""

    type: Literal["tracking"] = "tracking"
    hand_detected: bool
    gesture: Literal["draw", "lift", "idle", "none"]
    mode: Literal["point", "pinch"]
    drawing_active: bool
    index_tip: Point2D | None = None
    thumb_tip: Point2D | None = None
    landmarks: list[LandmarkOut] = Field(default_factory=list)
    # Doodle sign telemetry. `doodle` is set only on the trigger frame.
    doodle: DoodleId | None = None
    doodle_sign: DoodleId | None = None
    doodle_progress: float = 0.0
    fps: float = 0.0
    tracking_confidence: float | None = None
    frame_size: FrameSize | None = None
    timestamp_ms: int
    processing_ms: float = 0.0


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    service: str = "aircanvas-backend"
    version: str
    environment: str
    model_loaded: bool
    websocket: str = "/ws/tracking"
