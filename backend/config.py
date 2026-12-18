"""Runtime configuration. Values come from environment variables so the same
code runs locally and on a host such as Render.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
DEFAULT_MODEL_PATH = BACKEND_DIR / "hand_landmarker.task"
VERSION = "0.2.0"

DEFAULT_CORS_ORIGINS: tuple[str, ...] = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
)


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw)
    except ValueError as exc:
        raise ValueError(f"{name} must be an integer, got {raw!r}.") from exc


def _parse_origins(raw: str | None) -> tuple[str, ...]:
    if raw is None or not raw.strip():
        return DEFAULT_CORS_ORIGINS
    origins = tuple(
        origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()
    )
    return origins or DEFAULT_CORS_ORIGINS


@dataclass(frozen=True, slots=True)
class Settings:
    """Immutable service settings."""

    environment: str = "development"
    version: str = VERSION
    model_path: Path = DEFAULT_MODEL_PATH
    cors_origins: tuple[str, ...] = DEFAULT_CORS_ORIGINS
    max_frame_bytes: int = 2_000_000
    min_frame_dimension: int = 64
    max_frame_dimension: int = 1280
    default_mode: str = "point"

    def __post_init__(self) -> None:
        if self.max_frame_bytes < 1024:
            raise ValueError("max_frame_bytes must be at least 1024.")
        if self.min_frame_dimension < 16:
            raise ValueError("min_frame_dimension must be at least 16.")
        if self.max_frame_dimension < self.min_frame_dimension:
            raise ValueError("max_frame_dimension must be >= min_frame_dimension.")
        if self.default_mode not in ("point", "pinch"):
            raise ValueError("default_mode must be 'point' or 'pinch'.")

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            environment=os.getenv("APP_ENV", "development").strip() or "development",
            model_path=Path(os.getenv("HAND_LANDMARKER_MODEL", str(DEFAULT_MODEL_PATH))),
            cors_origins=_parse_origins(os.getenv("CORS_ORIGINS")),
            max_frame_bytes=_env_int("MAX_FRAME_BYTES", 2_000_000),
            min_frame_dimension=_env_int("MIN_FRAME_DIMENSION", 64),
            max_frame_dimension=_env_int("MAX_FRAME_DIMENSION", 1280),
            default_mode=(os.getenv("DEFAULT_GESTURE_MODE", "point").strip().lower() or "point"),
        )
