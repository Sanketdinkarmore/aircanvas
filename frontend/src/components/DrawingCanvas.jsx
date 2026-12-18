import { useCallback, useEffect, useRef, useState } from 'react';
import { Brush, Eraser, Undo2 } from 'lucide-react';
import { CANVAS_META, GESTURE_MODES } from '../data/mockData';
import { createHandStabilizer, createSmoother } from '../utils/smoothing';
import {
  DOC_WIDTH,
  DOC_HEIGHT,
  drawBackground,
  renderArtwork,
  drawDot,
  drawSegment,
  drawStroke,
} from '../utils/drawing';
import { handCursorPoint, mapTrackingPointToCanvas } from '../utils/tracking';
import { buildDoodleStrokes, getDoodleName } from '../utils/doodles';
import { subscribeTracking } from '../services/trackingFeed';

let strokeCounter = 0;

function nextStrokeId() {
  strokeCounter += 1;
  return `stroke-${Date.now().toString(36)}-${strokeCounter}`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Live latency compensation. A frame result arrives some time after the hand
// moved (network round trip + backend work). The cursor and ink use a short
// forward prediction from the recent hand velocity, so they stay near the
// present hand position. With a local backend the round trip is short and the
// prediction is almost zero.
const MAX_HAND_SPEED = 2.6; // document pixels per millisecond
const MAX_PREDICT_MS = 400;
const PREDICT_FACTOR = 0.85;

function predictHandPoint(previous, point, now, latencyMs) {
  const latency = Number(latencyMs);
  const horizon = clamp(
    Number.isFinite(latency) ? latency * PREDICT_FACTOR : 0,
    0,
    MAX_PREDICT_MS
  );
  if (!previous) {
    return {
      x: point.x,
      y: point.y,
      state: { x: point.x, y: point.y, t: now, vx: 0, vy: 0 },
    };
  }

  const dt = Math.max(8, now - previous.t);
  let vx = previous.vx * 0.55 + ((point.x - previous.x) / dt) * 0.45;
  let vy = previous.vy * 0.55 + ((point.y - previous.y) / dt) * 0.45;
  const speed = Math.hypot(vx, vy);
  if (speed > MAX_HAND_SPEED) {
    vx = (vx / speed) * MAX_HAND_SPEED;
    vy = (vy / speed) * MAX_HAND_SPEED;
  }

  return {
    x: clamp(point.x + vx * horizon, 0, DOC_WIDTH),
    y: clamp(point.y + vy * horizon, 0, DOC_HEIGHT),
    state: { x: point.x, y: point.y, t: now, vx, vy },
  };
}

export default function DrawingCanvas({
  activeTool,
  color,
  brushSize,
  eraserSize,
  smoothing,
  canvasBg,
  showGrid,
  zoom,
  strokes,
  isEmpty,
  canUndo,
  cameraOn,
  gestureMode,
  doodlesEnabled,
  onStrokeComplete,
  onDoodle,
}) {
  const sheetRef = useRef(null);
  const backgroundCanvasRef = useRef(null);
  const artworkCanvasRef = useRef(null);
  const cursorRef = useRef(null);
  const handCursorRef = useRef(null);
  const holdRef = useRef(null);
  const holdLabelRef = useRef(null);
  const strokeRef = useRef(null);
  const handStrokeRef = useRef(null);
  const handStabilizerRef = useRef(null);
  const handPredictRef = useRef(null);
  const handModeRef = useRef(null);
  const pointerInsideRef = useRef(false);
  const settingsRef = useRef(null);

  const [drawing, setDrawing] = useState(false);
  const [handDrawing, setHandDrawing] = useState(false);
  const [sheetWidth, setSheetWidth] = useState(0);

  const modeMeta = GESTURE_MODES.find((m) => m.id === gestureMode) || GESTURE_MODES[0];
  const toolSize = activeTool === 'eraser' ? eraserSize : brushSize;
  const zoomScale = zoom / 100;
  const cursorSize = Math.max(4, toolSize * ((sheetWidth || DOC_WIDTH) / DOC_WIDTH));

  // Latest settings for the tracking subscription, which is registered once.
  settingsRef.current = {
    activeTool,
    color,
    brushSize,
    eraserSize,
    smoothing,
    doodlesEnabled,
    onStrokeComplete,
    onDoodle,
  };

  /* Background and guides live on their own layer. */
  useEffect(() => {
    const canvas = backgroundCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    drawBackground(ctx, DOC_WIDTH, DOC_HEIGHT, canvasBg, showGrid);
  }, [canvasBg, showGrid]);

  /* Finished artwork is rebuilt from structured strokes after every action.
     In-progress mouse and hand strokes are redrawn on top so a history change
     never removes the stroke that is still being drawn. */
  useEffect(() => {
    const canvas = artworkCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    renderArtwork(ctx, strokes, DOC_WIDTH, DOC_HEIGHT);
    if (strokeRef.current) drawStroke(ctx, strokeRef.current.stroke);
    if (handStrokeRef.current) drawStroke(ctx, handStrokeRef.current.stroke);
  }, [strokes]);

  /* Keep the brush cursor at the true on-screen brush size. */
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return undefined;
    const update = () => setSheetWidth(sheet.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(sheet);
    return () => observer.disconnect();
  }, []);

  const positionCursor = useCallback((layoutX, layoutY) => {
    const cursor = cursorRef.current;
    if (!cursor) return;
    cursor.style.transform = `translate3d(${layoutX}px, ${layoutY}px, 0) translate(-50%, -50%)`;
    cursor.classList.add('is-visible');
  }, []);

  const hideCursor = useCallback(() => {
    cursorRef.current?.classList.remove('is-visible');
  }, []);

  const hideHandCursor = useCallback(() => {
    handCursorRef.current?.classList.remove('is-visible', 'is-pen-down');
  }, []);

  const hideHold = useCallback(() => {
    holdRef.current?.classList.remove('is-visible', 'is-ready');
  }, []);

  const finishHandStroke = useCallback(() => {
    const active = handStrokeRef.current;
    if (!active) return;
    handStrokeRef.current = null;
    setHandDrawing(false);
    if (active.stroke.points.length > 0) {
      settingsRef.current?.onStrokeComplete?.(active.stroke);
    }
  }, []);

  /* Hand tracking subscription.
     Drawing is done directly on the canvas and cursor position is updated by
     ref, so 15 FPS tracking updates never re-render the editor. */
  useEffect(() => {
    const unsubscribe = subscribeTracking((snapshot) => {
      const cursor = handCursorRef.current;

      if (!snapshot || !snapshot.hand_detected) {
        handStabilizerRef.current = null;
        handPredictRef.current = null;
        handModeRef.current = null;
        finishHandStroke();
        hideHandCursor();
        hideHold();
        return;
      }

      const rawPoint = handCursorPoint(snapshot);
      const sheet = sheetRef.current;
      const ctx = artworkCanvasRef.current?.getContext('2d');
      if (!rawPoint || !sheet) {
        handStabilizerRef.current = null;
        handPredictRef.current = null;
        handModeRef.current = null;
        finishHandStroke();
        hideHandCursor();
        hideHold();
        return;
      }

      const mapped = mapTrackingPointToCanvas(rawPoint, {
        width: DOC_WIDTH,
        height: DOC_HEIGHT,
      });
      const now = performance.now();
      if (!handStabilizerRef.current || handModeRef.current !== snapshot.mode) {
        handStabilizerRef.current = createHandStabilizer();
        handPredictRef.current = null;
        handModeRef.current = snapshot.mode;
      }
      // Move the old sample forward to the present time, then stabilize it
      // before it moves the cursor or draws ink.
      const predicted = predictHandPoint(
        handPredictRef.current,
        mapped,
        now,
        snapshot.client_latency_ms
      );
      handPredictRef.current = predicted.state;
      const point = handStabilizerRef.current.push({ x: predicted.x, y: predicted.y, t: now });
      const layoutX = (point.x / DOC_WIDTH) * sheet.clientWidth;
      const layoutY = (point.y / DOC_HEIGHT) * sheet.clientHeight;

      const settings = settingsRef.current;
      const holdActive = Boolean(settings.doodlesEnabled && snapshot.doodle_sign);
      const holdEl = holdRef.current;
      if (holdEl) {
        if (holdActive) {
          const progress = clamp(Number(snapshot.doodle_progress) || 0, 0, 1);
          holdEl.style.setProperty('--hold', progress.toFixed(3));
          holdEl.classList.add('is-visible');
          holdEl.classList.toggle('is-ready', progress >= 1);
          if (holdLabelRef.current) {
            const name = getDoodleName(snapshot.doodle_sign) || 'Doodle';
            holdLabelRef.current.textContent =
              progress >= 1 ? `${name} added` : `Hold: ${name} ${Math.round(progress * 100)}%`;
          }
        } else {
          holdEl.classList.remove('is-visible', 'is-ready');
        }
      }

      if (cursor) {
        if (!pointerInsideRef.current || snapshot.drawing_active || holdActive) {
          cursor.style.transform = `translate3d(${layoutX}px, ${layoutY}px, 0) translate(-50%, -50%)`;
          cursor.classList.add('is-visible');
          cursor.classList.toggle('is-pen-down', Boolean(snapshot.drawing_active));
        } else {
          cursor.classList.remove('is-visible', 'is-pen-down');
        }
      }

      // A doodle trigger stamps a batch of strokes at the hand point.
      if (snapshot.doodle && settings.doodlesEnabled && !strokeRef.current) {
        const batch = buildDoodleStrokes(snapshot.doodle, {
          x: point.x,
          y: point.y,
          color: settings.color,
          brushSize: settings.brushSize,
        });
        if (batch.length > 0) {
          finishHandStroke();
          settings.onDoodle?.(snapshot.doodle, batch);
        }
      }

      if (!snapshot.drawing_active) {
        finishHandStroke();
        return;
      }

      // A mouse stroke in progress has priority. Hand drawing resumes after it.
      if (strokeRef.current || !ctx) return;

      const raw = { x: point.x, y: point.y, t: now };

      if (!handStrokeRef.current) {
        const handStroke = {
          id: nextStrokeId(),
          tool: settings.activeTool,
          color: settings.color,
          size: settings.activeTool === 'eraser' ? settings.eraserSize : settings.brushSize,
          points: [],
        };
        const smoother = createSmoother(
          settings.smoothing.algorithm,
          settings.smoothing.strength
        );
        const start = smoother.push(raw);
        handStroke.points.push(start);
        handStrokeRef.current = { stroke: handStroke, smoother, lastDrawn: start };
        drawDot(ctx, handStroke, start);
        setHandDrawing(true);
        return;
      }

      const active = handStrokeRef.current;
      const filtered = active.smoother.push(raw);
      const previous = active.lastDrawn;
      // Do not draw tiny residual shake as a new segment.
      if (Math.hypot(filtered.x - previous.x, filtered.y - previous.y) < 1.6) return;
      drawSegment(ctx, active.stroke, previous, filtered);
      active.stroke.points.push(filtered);
      active.lastDrawn = filtered;
    });

    return () => {
      unsubscribe();
      handStabilizerRef.current = null;
      handPredictRef.current = null;
      handModeRef.current = null;
      finishHandStroke();
      hideHandCursor();
      hideHold();
    };
  }, [finishHandStroke, hideHandCursor, hideHold]);

  const clientToSheetPoint = useCallback((clientX, clientY) => {
    const sheet = sheetRef.current;
    if (!sheet) return null;
    const rect = sheet.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    const clampedX = clamp(nx, 0, 1);
    const clampedY = clamp(ny, 0, 1);
    return {
      nx,
      ny,
      x: clampedX * DOC_WIDTH,
      y: clampedY * DOC_HEIGHT,
      layoutX: clampedX * sheet.clientWidth,
      layoutY: clampedY * sheet.clientHeight,
    };
  }, []);

  const handlePointerDown = (event) => {
    if (strokeRef.current) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.pointerType !== 'mouse' && event.isPrimary === false) return;

    const sheet = sheetRef.current;
    const ctx = artworkCanvasRef.current?.getContext('2d');
    const pos = clientToSheetPoint(event.clientX, event.clientY);
    if (!sheet || !ctx || !pos) return;

    event.preventDefault();
    pointerInsideRef.current = true;
    if (handStrokeRef.current) finishHandStroke();
    try {
      sheet.setPointerCapture(event.pointerId);
    } catch {
      /* Pointer capture is a convenience. Drawing still works without it. */
    }

    const stroke = {
      id: nextStrokeId(),
      tool: activeTool,
      color,
      size: activeTool === 'eraser' ? eraserSize : brushSize,
      points: [],
    };
    const smoother = createSmoother(smoothing.algorithm, smoothing.strength);
    const start = smoother.push({ x: pos.x, y: pos.y, t: event.timeStamp || performance.now() });
    stroke.points.push(start);
    strokeRef.current = { pointerId: event.pointerId, stroke, smoother, lastDrawn: start };

    drawDot(ctx, stroke, start);
    setDrawing(true);
    positionCursor(pos.layoutX, pos.layoutY);
  };

  const handlePointerMove = (event) => {
    const pos = clientToSheetPoint(event.clientX, event.clientY);
    const active = strokeRef.current;

    if (!active) {
      if (!pos || pos.nx < 0 || pos.nx > 1 || pos.ny < 0 || pos.ny > 1) {
        hideCursor();
        return;
      }
      positionCursor(pos.layoutX, pos.layoutY);
      return;
    }

    if (active.pointerId !== event.pointerId || !pos) return;

    const ctx = artworkCanvasRef.current?.getContext('2d');
    const native = event.nativeEvent;
    const coalesced =
      typeof native?.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const samples = coalesced.length > 0 ? coalesced : [native || event];

    for (const sample of samples) {
      const samplePos = clientToSheetPoint(sample.clientX, sample.clientY);
      if (!samplePos) continue;
      const raw = {
        x: samplePos.x,
        y: samplePos.y,
        t: sample.timeStamp || performance.now(),
      };
      const filtered = active.smoother.push(raw);
      const previous = active.lastDrawn;
      if (!ctx || Math.hypot(filtered.x - previous.x, filtered.y - previous.y) < 0.01) continue;
      drawSegment(ctx, active.stroke, previous, filtered);
      active.stroke.points.push(filtered);
      active.lastDrawn = filtered;
    }

    positionCursor(pos.layoutX, pos.layoutY);
  };

  const finishStroke = (event) => {
    const active = strokeRef.current;
    if (!active) return;
    if (event?.pointerId !== undefined && event.pointerId !== active.pointerId) return;

    strokeRef.current = null;
    const sheet = sheetRef.current;
    if (sheet?.hasPointerCapture?.(active.pointerId)) {
      try {
        sheet.releasePointerCapture(active.pointerId);
      } catch {
        /* Already released. */
      }
    }

    setDrawing(false);

    const hasPosition = event && typeof event.clientX === 'number';
    const pos = hasPosition ? clientToSheetPoint(event.clientX, event.clientY) : null;
    if (pos && pos.nx >= 0 && pos.nx <= 1 && pos.ny >= 0 && pos.ny <= 1) {
      positionCursor(pos.layoutX, pos.layoutY);
    } else {
      hideCursor();
    }

    onStrokeComplete(active.stroke);
  };

  const handlePointerEnter = () => {
    pointerInsideRef.current = true;
    hideHandCursor();
  };

  const handlePointerLeave = () => {
    pointerInsideRef.current = false;
    hideCursor();
  };

  const cursorClass = `brush-cursor ${
    activeTool === 'eraser' ? 'brush-cursor--eraser' : 'brush-cursor--brush'
  }`;
  const handCursorClass = `brush-cursor hand-cursor ${
    activeTool === 'eraser' ? 'brush-cursor--eraser' : 'brush-cursor--brush'
  }`;
  const isDrawingAny = drawing || handDrawing;

  return (
    <div className="stage">
      <div className="stage-meta">
        <div className="stage-pill">
          <span className="stage-pill-label">Canvas</span>
          <span className="stage-pill-value">
            {CANVAS_META.width} × {CANVAS_META.height}
          </span>
        </div>
        <div className="stage-pill stage-pill--mode">
          <span className={`dot ${cameraOn ? 'dot--success' : 'dot--accent'}`} aria-hidden="true" />
          <span className="stage-pill-value">{modeMeta.name}</span>
          <span className="stage-pill-label">{cameraOn ? '· Camera live' : '· Ready'}</span>
        </div>
      </div>

      <div className="stage-canvas-area">
        <div className="canvas-holder" style={{ '--zoom': zoomScale }}>
          <div
            ref={sheetRef}
            className={`canvas-sheet ${isDrawingAny ? 'is-drawing' : ''}`}
            style={{ backgroundColor: canvasBg }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerEnter={handlePointerEnter}
            onPointerLeave={handlePointerLeave}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            onLostPointerCapture={finishStroke}
          >
            <canvas
              ref={backgroundCanvasRef}
              className="canvas-layer canvas-layer--background"
              width={DOC_WIDTH}
              height={DOC_HEIGHT}
              aria-hidden="true"
            />
            <canvas
              ref={artworkCanvasRef}
              className="canvas-layer canvas-layer--artwork"
              width={DOC_WIDTH}
              height={DOC_HEIGHT}
              aria-label={`Drawing canvas, ${CANVAS_META.width} by ${CANVAS_META.height} pixels`}
            />

            {isEmpty && !isDrawingAny && (
              <div className="canvas-empty" role="status">
                <span className="canvas-empty-icon">
                  {canUndo ? (
                    <Eraser size={20} strokeWidth={1.7} aria-hidden="true" />
                  ) : (
                    <Brush size={20} strokeWidth={1.7} aria-hidden="true" />
                  )}
                </span>
                <p className="canvas-empty-title">{canUndo ? 'Canvas is clear' : 'Start drawing'}</p>
                {canUndo ? (
                  <p className="canvas-empty-text">
                    Use <Undo2 size={12} strokeWidth={2} aria-hidden="true" /> Undo to bring your
                    artwork back.
                  </p>
                ) : (
                  <p className="canvas-empty-text">
                    {cameraOn
                      ? 'Draw with your mouse, pen, touch, or your hand. Hold the draw gesture to paint.'
                      : 'Draw here with your mouse, pen or touch. Start the camera in the inspector to draw with your hand.'}
                  </p>
                )}
              </div>
            )}

            <div
              ref={cursorRef}
              className={cursorClass}
              style={{
                width: cursorSize,
                height: cursorSize,
                '--cursor-color': color,
              }}
              aria-hidden="true"
            />
            <div
              ref={handCursorRef}
              className={handCursorClass}
              style={{
                width: cursorSize,
                height: cursorSize,
                '--cursor-color': color,
              }}
              aria-hidden="true"
            >
              <span ref={holdRef} className="hand-hold">
                <span className="hand-hold-ring" />
                <span ref={holdLabelRef} className="hand-hold-label" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
