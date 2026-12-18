"""AirCanvas backend package.

FastAPI service that receives camera frames over WebSocket, decodes them with
OpenCV and runs MediaPipe Hand Landmarker to return tracking data.
"""

__version__ = "0.2.0"
