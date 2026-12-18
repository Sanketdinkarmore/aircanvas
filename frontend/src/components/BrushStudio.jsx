import { useEffect, useState } from 'react';
import { Brush, Check, Eraser, Palette } from 'lucide-react';
import InspectorSection from './InspectorSection';
import RangeControl from './ui/RangeControl';
import SegmentedControl from './ui/SegmentedControl';
import {
  BRUSH_LIMITS,
  BRUSH_SIZES,
  COLOR_PRESETS,
  ERASER_LIMITS,
} from '../data/mockData';
import { isLightColor, isValidHex } from '../utils/color';

const PREVIEW_PATH = 'M 18 40 C 52 12, 86 54, 124 30 S 186 10, 230 34';

export default function BrushStudio({
  openSections,
  onToggleSection,
  activeTool,
  onToolChange,
  color,
  onColorChange,
  brushSize,
  onBrushSizeChange,
  eraserSize,
  onEraserSizeChange,
}) {
  const [hexDraft, setHexDraft] = useState(color.toUpperCase());

  useEffect(() => {
    setHexDraft(color.toUpperCase());
  }, [color]);

  const toolSize = activeTool === 'eraser' ? eraserSize : brushSize;
  const isEraser = activeTool === 'eraser';
  const activePreset = COLOR_PRESETS.find((p) => p.value.toLowerCase() === color.toLowerCase());

  const commitHex = (value) => {
    const normalized = value.trim().startsWith('#') ? value.trim() : `#${value.trim()}`;
    if (isValidHex(normalized)) {
      onColorChange(normalized.toUpperCase());
    } else {
      setHexDraft(color.toUpperCase());
    }
  };

  const handleHexChange = (value) => {
    setHexDraft(value);
    const normalized = value.startsWith('#') ? value : `#${value}`;
    if (isValidHex(normalized)) onColorChange(normalized.toUpperCase());
  };

  const previewWidth = isEraser ? Math.min(eraserSize, 26) : brushSize;
  const previewStroke = isEraser ? 'rgba(245, 245, 247, 0.3)' : color;

  return (
    <>
      <InspectorSection
        id="brush"
        title="Brush"
        icon={Brush}
        open={openSections.brush}
        onToggle={onToggleSection}
        meta={`${toolSize}px`}
      >
        <SegmentedControl
          ariaLabel="Active drawing tool"
          value={activeTool}
          onChange={onToolChange}
          options={[
            { value: 'brush', label: 'Brush', icon: Brush },
            { value: 'eraser', label: 'Eraser', icon: Eraser },
          ]}
        />

        {isEraser ? (
          <RangeControl
            label="Eraser size"
            value={eraserSize}
            min={ERASER_LIMITS.min}
            max={ERASER_LIMITS.max}
            unit="px"
            onChange={onEraserSizeChange}
            hint="Brush settings stay saved while you erase."
          />
        ) : (
          <>
            <RangeControl
              label="Brush size"
              value={brushSize}
              min={BRUSH_LIMITS.min}
              max={BRUSH_LIMITS.max}
              unit="px"
              onChange={onBrushSizeChange}
            />
            <div className="size-presets" role="group" aria-label="Brush size presets">
              {BRUSH_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  className={`size-preset ${brushSize === size ? 'is-active' : ''}`}
                  aria-label={`${size} pixels`}
                  aria-pressed={brushSize === size}
                  title={`${size}px`}
                  onClick={() => onBrushSizeChange(size)}
                >
                  <span
                    className="size-preset-dot"
                    style={{
                      width: Math.max(4, Math.min(22, size * 0.72)),
                      height: Math.max(4, Math.min(22, size * 0.72)),
                    }}
                  />
                </button>
              ))}
            </div>
          </>
        )}

        <div className={`brush-preview ${isEraser ? 'is-eraser' : ''}`}>
          <svg viewBox="0 0 248 60" className="brush-preview-svg" preserveAspectRatio="none" aria-hidden="true">
            <path
              d={PREVIEW_PATH}
              fill="none"
              stroke={previewStroke}
              strokeWidth={previewWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={isEraser ? '0.5 8' : undefined}
            />
          </svg>
          <span className="brush-preview-tag">
            {isEraser ? 'Eraser' : 'Preview'} · {toolSize}px
          </span>
        </div>
      </InspectorSection>

      <InspectorSection
        id="color"
        title="Color"
        icon={Palette}
        open={openSections.color}
        onToggle={onToggleSection}
        meta={color.toUpperCase()}
      >
        <div className="swatch-grid" role="group" aria-label="Color presets">
          {COLOR_PRESETS.map((preset) => {
            const selected = preset.value.toLowerCase() === color.toLowerCase();
            return (
              <button
                key={preset.value}
                type="button"
                className={`swatch ${selected ? 'is-active' : ''}`}
                style={{ '--swatch': preset.value }}
                title={preset.name}
                aria-label={`${preset.name} color`}
                aria-pressed={selected}
                onClick={() => onColorChange(preset.value.toUpperCase())}
              >
                {selected && (
                  <Check
                    size={13}
                    strokeWidth={3}
                    color={isLightColor(preset.value) ? '#0c0c10' : '#ffffff'}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="custom-color-row">
          <label className="color-picker" title="Custom color">
            <input
              type="color"
              value={color}
              aria-label="Custom color picker"
              onChange={(e) => onColorChange(e.target.value.toUpperCase())}
            />
            <span className="color-picker-visual" style={{ background: color }} />
          </label>
          <input
            className="hex-input"
            value={hexDraft}
            onChange={(e) => handleHexChange(e.target.value)}
            onBlur={(e) => commitHex(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitHex(e.target.value);
                e.currentTarget.blur();
              }
            }}
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            aria-label="Hex color value"
          />
          <span className="color-name">{activePreset ? activePreset.name : 'Custom'}</span>
        </div>
      </InspectorSection>
    </>
  );
}
