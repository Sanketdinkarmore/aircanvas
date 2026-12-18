// Shared drawing routines. The canvas view, undo/redo redraws and PNG export
// all use these functions, so exported artwork matches what the user sees.
import { CANVAS_META } from '../data/mockData';
import { isLightColor } from './color';

export const DOC_WIDTH = CANVAS_META.width;
export const DOC_HEIGHT = CANVAS_META.height;

function isEraser(stroke) {
  return stroke.tool === 'eraser';
}

function makeStrokeStyle(ctx, stroke, scale = 1) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(0.5, stroke.size * scale);
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.globalCompositeOperation = isEraser(stroke) ? 'destination-out' : 'source-over';
}

function traceSmoothPath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  if (points.length === 2) {
    ctx.lineTo(points[1].x, points[1].y);
    return;
  }
  for (let i = 1; i < points.length - 1; i += 1) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

export function drawDot(ctx, stroke, point, scale = 1) {
  ctx.save();
  makeStrokeStyle(ctx, stroke, scale);
  ctx.beginPath();
  ctx.arc(point.x, point.y, Math.max(0.25, (stroke.size * scale) / 2), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawSegment(ctx, stroke, from, to, scale = 1) {
  ctx.save();
  makeStrokeStyle(ctx, stroke, scale);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.restore();
}

export function drawStroke(ctx, stroke, scale = 1) {
  const points = stroke.points;
  if (!points || points.length === 0) return;

  ctx.save();
  makeStrokeStyle(ctx, stroke, scale);
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, Math.max(0.25, (stroke.size * scale) / 2), 0, Math.PI * 2);
    ctx.fill();
  } else {
    traceSmoothPath(ctx, points);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBackground(ctx, width, height, background, showGrid = false) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  if (showGrid) {
    const light = isLightColor(background);
    const minor = light ? 'rgba(20, 20, 28, 0.055)' : 'rgba(255, 255, 255, 0.04)';
    const major = light ? 'rgba(20, 20, 28, 0.09)' : 'rgba(255, 255, 255, 0.07)';
    const step = 40;

    ctx.lineWidth = 1;
    for (let x = step; x < width; x += step) {
      ctx.strokeStyle = x % 200 === 0 ? major : minor;
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.strokeStyle = y % 200 === 0 ? major : minor;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(width, Math.round(y) + 0.5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function renderArtwork(ctx, strokes, width = DOC_WIDTH, height = DOC_HEIGHT) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, width, height);
  const scale = width / DOC_WIDTH;
  for (const stroke of strokes) drawStroke(ctx, stroke, scale);
  ctx.restore();
}

export function buildExportFilename(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  const stamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('');
  return `aircanvas-${stamp}.png`;
}

export function renderArtworkThumbnail({ background, strokes, width = 320, height = 200 }) {
  const backgroundCanvas = document.createElement('canvas');
  backgroundCanvas.width = DOC_WIDTH;
  backgroundCanvas.height = DOC_HEIGHT;
  const backgroundCtx = backgroundCanvas.getContext('2d');
  if (!backgroundCtx) return '';
  drawBackground(backgroundCtx, DOC_WIDTH, DOC_HEIGHT, background, false);

  const artworkCanvas = document.createElement('canvas');
  artworkCanvas.width = DOC_WIDTH;
  artworkCanvas.height = DOC_HEIGHT;
  const artworkCtx = artworkCanvas.getContext('2d');
  if (!artworkCtx) return '';
  renderArtwork(artworkCtx, strokes, DOC_WIDTH, DOC_HEIGHT);

  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = width;
  thumbCanvas.height = height;
  const thumbCtx = thumbCanvas.getContext('2d');
  if (!thumbCtx) return '';
  thumbCtx.drawImage(backgroundCanvas, 0, 0, width, height);
  thumbCtx.drawImage(artworkCanvas, 0, 0, width, height);
  return thumbCanvas.toDataURL('image/jpeg', 0.82);
}

export async function exportArtworkPng({ background, strokes, filename }) {
  const backgroundCanvas = document.createElement('canvas');
  backgroundCanvas.width = DOC_WIDTH;
  backgroundCanvas.height = DOC_HEIGHT;
  const backgroundCtx = backgroundCanvas.getContext('2d');
  if (!backgroundCtx) throw new Error('Canvas is not available in this browser.');
  drawBackground(backgroundCtx, DOC_WIDTH, DOC_HEIGHT, background, false);

  // Eraser strokes use destination-out, so artwork is rendered on its own
  // transparent layer first. This keeps the background intact.
  const artworkCanvas = document.createElement('canvas');
  artworkCanvas.width = DOC_WIDTH;
  artworkCanvas.height = DOC_HEIGHT;
  const artworkCtx = artworkCanvas.getContext('2d');
  if (!artworkCtx) throw new Error('Canvas is not available in this browser.');
  renderArtwork(artworkCtx, strokes, DOC_WIDTH, DOC_HEIGHT);

  const outputCanvas = document.createElement('canvas');
  outputCanvas.width = DOC_WIDTH;
  outputCanvas.height = DOC_HEIGHT;
  const outputCtx = outputCanvas.getContext('2d');
  if (!outputCtx) throw new Error('Canvas is not available in this browser.');
  outputCtx.drawImage(backgroundCanvas, 0, 0);
  outputCtx.drawImage(artworkCanvas, 0, 0);

  const blob = await new Promise((resolve) => outputCanvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The browser could not create the PNG file.');

  const name = filename || buildExportFilename();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { filename: name, width: DOC_WIDTH, height: DOC_HEIGHT, bytes: blob.size };
}
