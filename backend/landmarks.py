"""Shared landmark value type and geometry helpers."""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Landmark:
    """One normalized hand landmark. x and y are in image space (0..1)."""

    x: float
    y: float
    z: float = 0.0


def distance(a: Landmark, b: Landmark) -> float:
    return math.hypot(a.x - b.x, a.y - b.y)


def clamp01(value: float) -> float:
    return min(1.0, max(0.0, float(value)))
