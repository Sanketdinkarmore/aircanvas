import { Brush, Eraser, Minus, Plus, Redo2, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { ZOOM_LIMITS } from '../data/mockData';

export default function FloatingToolbar({
  activeTool,
  onToolChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSmooth,
  canSmooth,
  onClear,
  zoom,
  onZoomIn,
  onZoomOut,
  onResetZoom,
}) {
  const atMin = zoom <= ZOOM_LIMITS.min;
  const atMax = zoom >= ZOOM_LIMITS.max;

  return (
    <div className="floating-toolbar" role="toolbar" aria-label="Canvas tools">
      <button
        type="button"
        className={`tool-btn tip-top ${activeTool === 'brush' ? 'is-active' : ''}`}
        data-tip="Brush · B"
        aria-label="Brush tool"
        aria-pressed={activeTool === 'brush'}
        onClick={() => onToolChange('brush')}
      >
        <Brush size={17} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={`tool-btn tip-top ${activeTool === 'eraser' ? 'is-active' : ''}`}
        data-tip="Eraser · E"
        aria-label="Eraser tool"
        aria-pressed={activeTool === 'eraser'}
        onClick={() => onToolChange('eraser')}
      >
        <Eraser size={17} strokeWidth={1.9} aria-hidden="true" />
      </button>

      <span className="toolbar-sep" aria-hidden="true" />

      <button
        type="button"
        className="tool-btn tip-top"
        data-tip={canUndo ? 'Undo · Ctrl+Z' : 'Nothing to undo'}
        aria-label="Undo"
        disabled={!canUndo}
        onClick={onUndo}
      >
        <Undo2 size={17} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="tool-btn tip-top"
        data-tip={canRedo ? 'Redo · Ctrl+Shift+Z' : 'Nothing to redo'}
        aria-label="Redo"
        disabled={!canRedo}
        onClick={onRedo}
      >
        <Redo2 size={17} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="tool-btn tip-top"
        data-tip={canSmooth ? 'Smooth strokes' : 'Nothing to smooth'}
        aria-label="Smooth drawn strokes"
        disabled={!canSmooth}
        onClick={onSmooth}
      >
        <Sparkles size={17} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="tool-btn tool-btn--danger tip-top"
        data-tip="Clear canvas"
        aria-label="Clear canvas"
        onClick={onClear}
      >
        <Trash2 size={17} strokeWidth={1.9} aria-hidden="true" />
      </button>

      <span className="toolbar-sep" aria-hidden="true" />

      <div className="zoom-group" role="group" aria-label="Canvas zoom">
        <button
          type="button"
          className="tool-btn tool-btn--sm tip-top"
          data-tip="Zoom out"
          aria-label="Zoom out"
          disabled={atMin}
          onClick={onZoomOut}
        >
          <Minus size={15} strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="zoom-value tip-top"
          data-tip="Reset zoom"
          aria-label={`Zoom ${zoom} percent. Click to reset.`}
          onClick={onResetZoom}
        >
          {zoom}%
        </button>
        <button
          type="button"
          className="tool-btn tool-btn--sm tip-top"
          data-tip="Zoom in"
          aria-label="Zoom in"
          disabled={atMax}
          onClick={onZoomIn}
        >
          <Plus size={15} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
