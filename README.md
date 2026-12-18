# AirCanvas — Draw Beyond the Screen

AirCanvas is a browser-based virtual drawing studio. You draw on a canvas with a mouse, pen, touch, or with hand gestures tracked by a webcam. The frontend owns the artwork. A small Python backend turns camera frames into hand-tracking data.

- Dark editor with a fixed **1280 × 800** document, color palette, brush size control, eraser, undo/redo, clear and PNG export.
- Save artworks in the browser with IndexedDB. Name, rename, open and delete them from the Gallery.
- Live webcam preview with permission handling, camera selection and clear error messages.
- Real hand tracking through the Python backend. Hand landmarks draw on the canvas in Point Mode and Pinch Mode with a smooth hand cursor.
- Hand-sign doodles: hold a hand sign for about 0.7 s to stamp a cute drawing at the hand point.

---

## Project structure

```text
aircanvas/
├── .venv/                       Project Python environment (local only, not deployed)
├── frontend/                    React + Vite editor
│   └── src/
│       ├── components/          Sidebar, Topbar, DrawingCanvas, Inspector panels, Gallery, ...
│       ├── hooks/               useCamera, useWebSocket, useDrawingEngine
│       ├── services/            trackingFeed.js (live tracking store)
│       ├── utils/               drawing.js, smoothing.js, doodles.js, frameCapture.js, ...
│       ├── data/mockData.js     Palette, limits, mock tracking data
│       ├── App.jsx
│       ├── App.css
│       └── index.css
├── backend/
│   ├── main.py                  FastAPI app, CORS, /health, /ws/tracking
│   ├── config.py                Environment settings
│   ├── schemas.py               Response models
│   ├── landmarks.py             Landmark type and geometry
│   ├── vision.py                OpenCV decoding + MediaPipe Hand Landmarker
│   ├── gestures.py              Point/Pinch recognition, hysteresis, stability
│   ├── doodles.py               Hand-sign doodle recognition and hold logic
│   ├── pipeline.py              Per-connection decode -> detect -> gesture -> JSON
│   ├── requirements.txt         Runtime dependencies
│   ├── requirements-dev.txt     Runtime + pytest + httpx
│   ├── hand_landmarker.task     MediaPipe Hand Landmarker model
│   ├── Dockerfile               Render/production image
│   └── tests/                   Backend test suite
├── render.yaml                  Render Blueprint (Docker web service)
├── .dockerignore
├── .gitignore
└── README.md
```

---

## Quick start (local)

You need Python 3.12+, Node.js 18+ and a webcam for hand tracking.

### 1. Backend

Run these commands from the project root.

**Windows PowerShell**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements-dev.txt
python -m uvicorn backend.main:app --reload
```

**macOS / Linux**

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements-dev.txt
python -m uvicorn backend.main:app --reload
```

- API base: `http://127.0.0.1:8000`
- Health: `http://127.0.0.1:8000/health`
- Interactive docs: `http://127.0.0.1:8000/docs`
- WebSocket: `ws://127.0.0.1:8000/ws/tracking?mode=point`

`requirements-dev.txt` adds `pytest` and `httpx` for tests. Production installs only `backend/requirements.txt`.

The model file `backend/hand_landmarker.task` is loaded once at startup. If it is missing, the API still starts and `/health` returns `status: "degraded"` with `model_loaded: false`. The WebSocket then replies with a `model_unavailable` error.

> MediaPipe's wheel depends on `opencv-contrib-python`, which needs system OpenGL libraries on Linux. The included `backend/Dockerfile` installs `libgl1`, `libglib2.0-0` and `libgomp1`. On a plain Linux host, install those packages before running the backend outside Docker.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`. Keep the backend running on port `8000`.

To build for production:

```bash
cd frontend
npm run build
```

The built files are written to `frontend/dist/`.

### Environment variables

**Frontend**

| Variable | Default | Purpose |
|---|---|---|
| `VITE_WS_URL` | `ws://127.0.0.1:8000/ws/tracking` on localhost | Tracking WebSocket URL. Use `wss://.../ws/tracking` in production. A URL ending in `/ws` gets `/tracking` added. |

Copy `frontend/.env.example` to `frontend/.env` to change the URL. Restart `npm run dev` after changing it. A production build without `VITE_WS_URL` shows a backend URL error because it cannot guess the backend host.

**Backend**

| Variable | Default | Purpose |
|---|---|---|
| `APP_ENV` | `development` | Environment label in `/health`. |
| `CORS_ORIGINS` | local Vite origins | Comma-separated allowed HTTP origins. Set this to the deployed frontend origin. |
| `HAND_LANDMARKER_MODEL` | `backend/hand_landmarker.task` | Path to the MediaPipe model. |
| `MAX_FRAME_BYTES` | `2000000` | Largest accepted frame payload. |
| `MIN_FRAME_DIMENSION` | `64` | Smallest accepted frame side in pixels. |
| `MAX_FRAME_DIMENSION` | `1280` | Largest accepted frame side in pixels. |
| `DEFAULT_GESTURE_MODE` | `point` | Mode used when `?mode=` is omitted. |
| `PORT` | `8000` | Port used by the Docker start command. Render sets this. |

### Tests

```bash
# Windows
.venv/Scripts/python.exe -m pytest backend/tests -q

# macOS / Linux
.venv/bin/python -m pytest backend/tests -q
```

The suite covers gesture thresholds and stability, doodle sign recognition and hold logic, OpenCV frame validation, the tracking pipeline, the WebSocket protocol and errors, and loading the real MediaPipe model for a blank frame.

---

## How to use AirCanvas

### Draw with a mouse, pen or touch

1. Pick a color in the left sidebar and set the brush size in the Inspector.
2. Choose **Brush** (`B`) or **Eraser** (`E`) and drag on the canvas.
3. Use **Undo** (`Ctrl+Z`) and **Redo** (`Ctrl+Shift+Z` or `Ctrl+Y`) to step through history.
4. **Clear** asks for confirmation before it removes the drawing. Clear is also an undo step.
5. **Export PNG** downloads `aircanvas-YYYYMMDD-HHMMSS.png` at full 1280 × 800 size, without guides, webcam preview or UI.

Shortcuts: `B` brush, `E` eraser, `D` debug, `Ctrl+S` save, `Ctrl+Shift+S` save a copy, `Ctrl+Z` undo, `Ctrl+Shift+Z` / `Ctrl+Y` redo, `Esc` closes dialogs and the inspector.

The on-screen canvas scales to fit the window. The document is always 1280 × 800, and PNG export always uses full resolution.

### Save, Gallery and workspace

- **Save** (topbar button, workspace menu or `Ctrl+S`) stores the artwork in the browser with IndexedDB: name, strokes, canvas background, grid setting and a preview thumbnail. No file download is needed. On the first save, a dialog asks for a name; later saves update the same artwork.
- **Workspace menu** (click the artwork name in the topbar): rename the artwork, save, save a copy, or open the Gallery.
- **Gallery** (folder icon in the sidebar): shows saved artworks on this device. Open an artwork to load it, rename it, delete it, or start a new canvas. Deleting the open artwork keeps the drawing on the canvas as an unsaved artwork.
- The topbar shows `New canvas`, `Unsaved changes` or `Saved`. Works stay in the same browser profile; clearing site data removes them.

### Use the camera and draw with your hand

1. Press **Start camera** in the camera panel and allow camera access in the browser. Browsers allow the camera only on `https://` or `http://localhost` / `http://127.0.0.1`.
2. Choose a camera from the list if you have more than one.
3. Pick **Point Mode** or **Pinch Mode** in the camera panel:
   - **Point Mode:** point with your index finger to draw. Open palm lifts the pen. Other hand poses are idle.
   - **Pinch Mode:** touch your thumb and index tip to draw. Separate them to lift the pen.
4. Move your hand in front of the camera. The hand cursor follows your fingertip, and the pen draws with the active color, brush size and tool (brush or eraser).
5. Press **Stop camera** to close the camera and the tracking connection. Mouse drawing keeps working at any time.

Camera tips:

- Keep your hand inside the camera view and in good light.
- The camera preview is mirrored, so a hand on the left of the preview draws on the left of the canvas.
- Hold your hand steady at first to see the cursor and the gesture state in the camera panel.
- Use the debug panel (`D`) to see FPS, confidence, gesture, drawing state and fingertip coordinates.

Details of the hand drawing:

- **Coordinate mapping:** camera x is flipped for the mirror view: `canvasX = (1 - point.x) × 1280`, `canvasY = point.y × 800`.
- **Drawing point:** Point Mode uses the index fingertip. Pinch Mode uses the midpoint of the thumb tip and index tip. The backend `drawing_active` flag drives pen down and pen up. `hand_detected = false`, a cleared feed, an error or a mode switch ends the stroke.
- **Strokes:** hand strokes use the same `{ id, tool, color, size, points }` format as mouse strokes. They use the active brush or eraser, color and size, pass through the selected smoothing algorithm, and commit through `onStrokeComplete`, so undo, redo, clear and export work.
- **Hand stabilizer:** tracked points pass through a One Euro stabilizer (`createHandStabilizer` in `src/utils/smoothing.js`) tuned for 15 FPS, with a 0.8 document-pixel deadband. Hand stroke segments smaller than 1.6 document pixels are not drawn.
- **Cursor feedback:** the hand cursor has a minimum size, shows the active color, and glows solid when the pen is down. The mouse cursor hides while the mouse is over the canvas and the hand pen is up. A mouse stroke in progress has priority.
- **Performance:** tracking messages do not use React state in the editor. `src/services/trackingFeed.js` holds the latest sample in a small store. `DrawingCanvas` subscribes and draws hand ink and moves the hand cursor directly, so 15 FPS updates do not re-render the editor. Only `CameraPreview` and the open debug telemetry panel subscribe to live values.
- **Gesture thresholds:** `pinch_on = 0.30`, `pinch_off = 0.42`, `finger_extended_ratio = 1.15`, `stability_frames = 2`. Open palm = lift; index only = draw in Point Mode; thumb and index touch = draw in Pinch Mode.
- **Connection states:** `offline`, `connecting`, `waking` (still connecting after 2.5 s), `connected`, `reconnecting` (backs off from 1 s to 6 s) and `error`. The backend `model_unavailable` error stops automatic retries and shows a retry button. Changing Point/Pinch mode while connected sends `{"type":"config","mode":...}` on the same socket.
- **Frames:** `src/utils/frameCapture.js` resizes camera frames so the largest side is 640 px and encodes JPEG at quality 0.72. `src/hooks/useWebSocket.js` targets 15 frames per second and sends one frame at a time, waiting for the result before sending the next.

### Hand-sign doodles

Turn on **Inspector → Doodles → Hand-sign doodles** (off by default). With the camera live, hold a sign for about 0.7 s (10 frames at 15 FPS). A ring and a label on the hand cursor show the hold progress. When the hold completes, the doodle is stamped at the hand point with the current brush color. The Inspector cards show each sign and a preview.

| Sign | Hand pose | Doodle |
| --- | --- | --- |
| Rock sign | index + pinky up | Cat |
| Fist | closed hand | Panda |
| Victory sign | index + middle up | Star |
| Thumbs up | thumb out, fingers closed | Heart |
| Three fingers | index, middle + ring up | Flower |
| Shaka sign | thumb + pinky out | Rainbow |
| Bunny ears | thumb + middle + ring up | Bunny |
| Fox ears | middle, ring + pinky up | Fox |
| Crown sign | index, ring + pinky up | Crown |
| Pinky sign | pinky up, thumb folded | Moon |
| Cone sign | ring + pinky up | Ice cream |
| Wing sign | middle + pinky up | Butterfly |

- **No drawing conflict:** the signs never match a draw pose (index only, pinch) or the open-palm lift. While a sign is held, `drawing_active` is false and the draw pose is not evaluated, so a tight fist in Pinch Mode cannot paint by accident.
- **Hold rules:** `hold_frames = 10`, `grace_frames = 2`, so a one- or two-frame landmark flicker does not cancel the hold. A sign triggers once per hold; release the sign or change it to trigger again. A hand loss or mode switch resets the hold.
- **Backend:** `backend/doodles.py` classifies the sign from the same landmark geometry as `gestures.py`. The thumb is extended when the thumb tip to index knuckle distance is at least `0.8` palm sizes. `backend/pipeline.py` adds `doodle` (set only on the trigger frame), `doodle_sign` (current held sign) and `doodle_progress` (0..1) to each tracking message.
- **Frontend:** `src/utils/doodles.js` holds the library. Each doodle is a set of strokes in a unit box; the same points draw the Inspector preview and the canvas strokes. `buildDoodleStrokes` places the doodle at the hand point, keeps it inside the canvas, uses the current brush color and a line size from the brush size (3–8 px).
- **Edit behavior:** a doodle is committed as one stroke batch, so Undo removes the whole doodle in one step. Doodles are normal canvas strokes, so Save, Gallery and PNG export include them.
- **Scope:** signs use one hand only. Two-hand signs would need two-hand tracking and are not part of this version.

### Drawing engine details

- Background and guides are drawn on a separate canvas layer. Artwork is drawn on a transparent layer, so eraser strokes use `destination-out` and only remove ink.
- Each finished stroke stores `{ id, tool, color, size, points }`. History is a list of actions (`stroke`, `batch` or `clear`) with a cursor. Undo/redo only move the cursor, so clearing is recoverable and redo is dropped after a new action.
- Smoothing is modular in `src/utils/smoothing.js`: EMA, One Euro and Adaptive. Strength `0` means raw input.
- PNG export redraws the background (without guides), composites the artwork layer, and downloads the PNG. Webcam preview and UI are never included.

### Webcam details

- `src/hooks/useCamera.js` requests `getUserMedia` only when you press **Start camera**. The stream is kept in memory and all tracks stop on **Stop camera**, on unmount, and when a track ends.
- Permission denial, missing camera, busy camera, unsupported settings, insecure context and camera disconnect each show a clear error message with a retry action.
- The camera panel lists video input devices from `enumerateDevices`. Choosing another camera while live switches the stream. The device list refreshes when cameras are connected or removed.
- Starting the camera opens the backend WebSocket with the selected gesture mode. Stopping the camera closes the socket and stops all capture work.

---

## Backend protocol

Connect to `/ws/tracking?mode=point` or `/ws/tracking?mode=pinch`.

After connecting, the server sends:

```json
{ "type": "ready", "mode": "point", "model": "hand_landmarker", "version": "0.2.0" }
```

**Client to server**

- **Binary message:** one camera frame, JPEG, PNG or WebP. Frames stay in memory and are never written to disk.
- **Text message:** JSON control message.
  - `{"type":"config","mode":"pinch"}` switches mode without reconnecting. Switching mode resets gesture stability, pinch state and the doodle hold.
  - `{"type":"ping"}` returns `{"type":"pong"}`.

Text control messages are limited to 4096 bytes.

**Server to client: tracking result**

One result is returned for each valid frame:

```json
{
  "type": "tracking",
  "hand_detected": true,
  "gesture": "draw",
  "mode": "pinch",
  "drawing_active": true,
  "index_tip": { "x": 0.52, "y": 0.38 },
  "thumb_tip": { "x": 0.5, "y": 0.39 },
  "landmarks": [{ "x": 0.51, "y": 0.72, "z": -0.02 }],
  "doodle": null,
  "doodle_sign": null,
  "doodle_progress": 0.0,
  "fps": 28.0,
  "tracking_confidence": 0.94,
  "frame_size": { "width": 640, "height": 480 },
  "timestamp_ms": 1797520000000,
  "processing_ms": 18.4
}
```

- `landmarks` has 21 entries when a hand is detected, otherwise `[]`. `x` and `y` are normalized to `0..1`.
- `gesture` is one of `draw`, `lift`, `idle` or `none`. `drawing_active` is true only for a stable `draw` gesture, and is always false while a doodle sign is held.
- `doodle` is `cat`, `star`, `heart`, `panda`, `flower`, `rainbow`, `bunny`, `fox`, `crown`, `moon`, `ice_cream` or `butterfly` on the one frame where a doodle sign hold completes, otherwise `null`. `doodle_sign` is the doodle for the currently held sign or `null`. `doodle_progress` runs from 0 to 1 during the hold.
- `tracking_confidence` is the handedness score from MediaPipe, or `null` when no hand is found.
- `fps` is measured over the last 30 processed frames of that connection.

**Errors**

Bad input does not close the connection (except an invalid mode at connect time or an unavailable model):

```json
{ "type": "error", "code": "invalid_frame", "message": "The frame is larger than 2000000 bytes." }
```

Codes: `invalid_frame`, `invalid_json`, `invalid_message`, `invalid_mode`, `message_too_large`, `unsupported_message`, `processing_error`, `model_unavailable`.

### Processing flow and reliability

1. `main.py` accepts one message at a time per connection. A frame is decoded and detected before the next message is read, so stale frames cannot queue up.
2. Inference runs in a worker thread behind an app-wide lock, so the event loop stays responsive and MediaPipe is never called concurrently.
3. `vision.py` validates frame size, file signature and decoded dimensions with OpenCV, then calls MediaPipe Hand Landmarker using the **Tasks API** in `IMAGE` mode.
4. `gestures.py` classifies the stable gesture:
   - **Point Mode:** index extended and other three fingers folded = `draw`; open palm = `lift`; other poses = `idle`.
   - **Pinch Mode:** thumb-tip to index-tip distance divided by palm size. Engage at `<= 0.30`, release at `> 0.42` (hysteresis). Pinched = `draw`; separated = `lift`.
   - A gesture must repeat for 2 frames before it becomes active. A missing hand lifts the pen immediately and resets state.
5. `doodles.py` checks doodle signs first. A held sign suppresses the gesture recognizer and sets `gesture = "idle"` and `drawing_active = false`.
6. `pipeline.py` builds the JSON response and the 30-frame FPS value.

Tunable gesture values live in `GestureConfig` in `backend/gestures.py`. Doodle hold values live in `DoodleConfig` in `backend/doodles.py`.

---

## Deployment — Render

The repository includes `render.yaml` and `backend/Dockerfile`. The Docker image installs the OpenCV system libraries MediaPipe needs, which avoids the common `libGL.so.1` error on slim Linux hosts.

1. Push the project to GitHub.
2. In Render, choose **New → Blueprint** and select this repository. Render reads `render.yaml` and creates the `aircanvas-api` Docker web service.
3. Set `CORS_ORIGINS` to the public frontend origin, for example `https://aircanvas.vercel.app`. Separate multiple origins with commas.
4. After deploy, open `https://<service>.onrender.com/health`. A healthy service returns `"status":"ok"` and `"model_loaded":true`.
5. Set `VITE_WS_URL=wss://<service>.onrender.com/ws/tracking` for the frontend build and host `frontend/dist` on any static host (Vercel, Netlify, Render Static Site).

Manual Render settings if you do not use the Blueprint:

- Runtime: **Docker**
- Dockerfile path: `backend/Dockerfile`
- Docker context: `.`
- Health check path: `/health`
- Environment: `APP_ENV=production`, `CORS_ORIGINS=https://<frontend-origin>`

The free Render plan sleeps after idle time. The first request can take several seconds while the service and model start. The frontend shows a waking-up state and retries until the connection is ready.

The local `.venv` is not copied into the image (see `.dockerignore`) and never goes to GitHub (see `.gitignore`). `prd.md` is also excluded from git.

---

## Privacy

- Webcam access requires explicit browser permission. The camera starts only after you press **Start camera**.
- While the camera is on, JPEG frames are sent to the AirCanvas backend for hand tracking only. Frames are decoded and processed in memory and are never recorded or stored.
- Artwork stays in the browser. Saved works live in local IndexedDB on this device. PNG export is created locally with a temporary object URL.
- No secrets belong in frontend code. Backend settings come from environment variables.
