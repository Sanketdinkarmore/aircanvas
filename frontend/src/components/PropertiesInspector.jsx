import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Hand,
  LayoutGrid,
  Monitor,
  SlidersHorizontal,
  Sparkles,
  Waves,
  X,
} from 'lucide-react';
import GestureSelector from './GestureSelector';
import DoodlePicker from './DoodlePicker';
import BrushStudio from './BrushStudio';
import CameraPreview from './CameraPreview';
import DebugPanel from './DebugPanel';
import InspectorSection from './InspectorSection';
import RangeControl from './ui/RangeControl';
import SegmentedControl from './ui/SegmentedControl';
import Switch from './ui/Switch';
import {
  CANVAS_BACKGROUNDS,
  CANVAS_META,
  SMOOTHING_ALGORITHMS,
  SMOOTHING_HINTS,
} from '../data/mockData';
import { isLightColor } from '../utils/color';

const DEFAULT_OPEN = {
  gesture: true,
  doodles: true,
  brush: true,
  color: true,
  smoothing: false,
  canvas: true,
  camera: true,
  debug: true,
};

export default function PropertiesInspector({
  open,
  onClose,
  focusRequest,
  gestureMode,
  onGestureModeChange,
  activeTool,
  onToolChange,
  color,
  onColorChange,
  brushSize,
  onBrushSizeChange,
  eraserSize,
  onEraserSizeChange,
  smoothing,
  onSmoothingChange,
  canvasBg,
  onCanvasBgChange,
  showGrid,
  onShowGridChange,
  camera,
  debugMode,
  onToggleDebug,
  backend,
  doodlesEnabled,
  onDoodlesEnabledChange,
}) {
  const [openSections, setOpenSections] = useState(DEFAULT_OPEN);
  const bodyRef = useRef(null);

  const toggleSection = (id) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  useEffect(() => {
    if (!focusRequest || !focusRequest.section) return undefined;
    const { section, tick } = focusRequest;
    setOpenSections((prev) => ({ ...prev, [section]: true }));
    const timer = setTimeout(() => {
      const el = bodyRef.current?.querySelector(`[data-section="${section}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.tick]);

  useEffect(() => {
    if (debugMode) {
      setOpenSections((prev) => (prev.debug ? prev : { ...prev, debug: true }));
    }
  }, [debugMode]);

  return (
    <aside
      className={`inspector ${open ? 'is-open' : ''}`}
      aria-label="Properties inspector"
    >
      <div className="inspector-head">
        <div className="inspector-title">
          <SlidersHorizontal size={15} strokeWidth={1.9} aria-hidden="true" />
          <span>Inspector</span>
        </div>
        <button
          type="button"
          className="icon-btn inspector-close"
          aria-label="Close inspector"
          onClick={onClose}
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <div className="inspector-body" ref={bodyRef}>
        <InspectorSection
          id="gesture"
          title="Gesture"
          icon={Hand}
          open={openSections.gesture}
          onToggle={toggleSection}
          meta={gestureMode === 'point' ? 'Point' : 'Pinch'}
        >
          <GestureSelector mode={gestureMode} onChange={onGestureModeChange} />
        </InspectorSection>

        <InspectorSection
          id="doodles"
          title="Doodles"
          icon={Sparkles}
          open={openSections.doodles}
          onToggle={toggleSection}
          meta={doodlesEnabled ? 'On' : 'Off'}
        >
          <DoodlePicker
            enabled={doodlesEnabled}
            onEnabledChange={onDoodlesEnabledChange}
            color={color}
          />
        </InspectorSection>

        <BrushStudio
          openSections={openSections}
          onToggleSection={toggleSection}
          activeTool={activeTool}
          onToolChange={onToolChange}
          color={color}
          onColorChange={onColorChange}
          brushSize={brushSize}
          onBrushSizeChange={onBrushSizeChange}
          eraserSize={eraserSize}
          onEraserSizeChange={onEraserSizeChange}
        />

        <InspectorSection
          id="smoothing"
          title="Stroke smoothing"
          icon={Waves}
          open={openSections.smoothing}
          onToggle={toggleSection}
          meta={`${smoothing.strength}%`}
        >
          <SegmentedControl
            ariaLabel="Smoothing algorithm"
            value={smoothing.algorithm}
            onChange={(algorithm) => onSmoothingChange({ ...smoothing, algorithm })}
            options={SMOOTHING_ALGORITHMS}
          />
          <RangeControl
            label="Strength"
            value={smoothing.strength}
            min={0}
            max={100}
            unit="%"
            onChange={(strength) => onSmoothingChange({ ...smoothing, strength })}
            hint={SMOOTHING_HINTS[smoothing.algorithm]}
          />
        </InspectorSection>

        <InspectorSection
          id="canvas"
          title="Canvas"
          icon={LayoutGrid}
          open={openSections.canvas}
          onToggle={toggleSection}
        >
          <div className="control-head">
            <span className="control-label">Background</span>
            <span className="control-value">{canvasBg.toUpperCase()}</span>
          </div>
          <div className="bg-swatches" role="group" aria-label="Canvas background">
            {CANVAS_BACKGROUNDS.map((bg) => {
              const selected = bg.value.toLowerCase() === canvasBg.toLowerCase();
              return (
                <button
                  key={bg.value}
                  type="button"
                  className={`bg-swatch ${selected ? 'is-active' : ''}`}
                  style={{ '--swatch': bg.value }}
                  title={bg.name}
                  aria-label={`${bg.name} canvas background`}
                  aria-pressed={selected}
                  onClick={() => onCanvasBgChange(bg.value)}
                >
                  {selected && (
                    <Check
                      size={12}
                      strokeWidth={3}
                      color={isLightColor(bg.value) ? '#0c0c10' : '#ffffff'}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="switch-row">
            <span className="switch-row-label">
              <span>Canvas guides</span>
              <span className="switch-row-hint">Fine grid for alignment</span>
            </span>
            <Switch checked={showGrid} onChange={onShowGridChange} label="Show canvas grid" />
          </div>

          <div className="kv-list">
            <div className="kv-row">
              <span className="kv-key">Size</span>
              <span className="kv-val">
                {CANVAS_META.width} × {CANVAS_META.height} px
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Ratio</span>
              <span className="kv-val">{CANVAS_META.aspect}</span>
            </div>
          </div>
        </InspectorSection>

        <InspectorSection
          id="camera"
          title="Camera & tracking"
          icon={Monitor}
          open={openSections.camera}
          onToggle={toggleSection}
          meta={
            camera.isOn
              ? 'Live'
              : camera.isRequesting
                ? 'Requesting'
                : camera.status === 'error'
                  ? 'Error'
                  : 'Off'
          }
        >
          <CameraPreview camera={camera} backend={backend} gestureMode={gestureMode} />
        </InspectorSection>

        <DebugPanel
          open={openSections.debug}
          onToggle={toggleSection}
          debugMode={debugMode}
          onToggleDebug={onToggleDebug}
          camera={camera}
          backend={backend}
          gestureMode={gestureMode}
        />
      </div>
    </aside>
  );
}
