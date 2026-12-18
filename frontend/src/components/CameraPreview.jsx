import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, CameraOff, Loader2, Pause, Play } from 'lucide-react';
import { GESTURE_MODES } from '../data/mockData';
import { trackingSummary } from '../utils/tracking';
import { useTrackingSnapshot } from '../hooks/useTrackingSnapshot';

const ERROR_TITLES = {
  'permission-denied': 'Camera permission blocked',
  'not-found': 'No camera found',
  'in-use': 'Camera is busy',
  'unsupported-settings': 'Camera settings not supported',
  unsupported: 'Camera not supported',
  disconnected: 'Camera disconnected',
  aborted: 'Camera did not start',
  unknown: 'Camera error',
};

export default function CameraPreview({ camera, backend, gestureMode }) {
  const isOn = camera.isOn;
  const isRequesting = camera.isRequesting;
  const hasError = camera.status === 'error' && Boolean(camera.error);
  const modeName = (GESTURE_MODES.find((m) => m.id === gestureMode) || GESTURE_MODES[0]).name;

  const videoRef = useRef(null);
  const [resolution, setResolution] = useState(null);

  const snapshot = useTrackingSnapshot();
  const telemetry = backend?.isConnected ? snapshot : null;
  const summary = trackingSummary({ cameraOn: isOn, backend, telemetry });
  const canRetryTracking = backend?.status === 'error';

  /* Attach the live MediaStream to the video element. */
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !camera.stream) return undefined;
    video.srcObject = camera.stream;
    const playPromise = video.play();
    if (playPromise?.catch) playPromise.catch(() => {});
    return () => {
      video.srcObject = null;
    };
  }, [camera.stream]);

  useEffect(() => {
    if (!camera.stream) setResolution(null);
  }, [camera.stream]);

  const handleLoadedMetadata = (event) => {
    const video = event.currentTarget;
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      setResolution({ width: video.videoWidth, height: video.videoHeight });
    }
  };

  const statusText = isOn
    ? 'Camera live'
    : isRequesting
      ? 'Waiting for permission'
      : hasError
        ? 'Camera error'
        : 'Camera idle';

  const actionLabel = isOn
    ? 'Stop camera'
    : isRequesting
      ? 'Cancel'
      : hasError
        ? 'Try again'
        : 'Start camera';

  const handleAction = () => {
    if (isOn || isRequesting) camera.stop();
    else camera.start();
  };

  const selectedKnown = camera.devices.some((device) => device.deviceId === camera.selectedDeviceId);

  return (
    <div className="camera-preview">
      <div className={`camera-frame ${isOn ? 'is-live' : ''} ${hasError ? 'is-error' : ''}`}>
        <div className="camera-hud" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>

        {isOn && (
          <video
            ref={videoRef}
            className="camera-video"
            autoPlay
            playsInline
            muted
            aria-label="Live camera preview"
            onLoadedMetadata={handleLoadedMetadata}
          />
        )}

        {isOn && (
          <>
            <div className="camera-overlay-top">
              <span className="camera-tag camera-tag--live">
                <span className="dot dot--success" aria-hidden="true" />
                Live
              </span>
              <span className="camera-tag">{modeName}</span>
            </div>
            <div className="camera-overlay-bottom">
              <span className="camera-readout">
                {resolution ? `${resolution.width} × ${resolution.height}` : 'Starting video…'}
              </span>
              <span
                className={`camera-readout ${
                  summary.key === 'tracking' ? 'camera-readout--gesture' : ''
                }`}
              >
                {summary.short}
              </span>
            </div>
          </>
        )}

        {isRequesting && (
          <div className="camera-off" role="status">
            <span className="camera-off-icon">
              <Loader2 size={20} className="camera-spinner" aria-hidden="true" />
            </span>
            <p className="camera-off-title">Allow camera access</p>
            <p className="camera-off-text">
              If your browser asks, choose Allow to show the live preview here.
            </p>
          </div>
        )}

        {hasError && (
          <div className="camera-off" role="alert">
            <span className="camera-off-icon camera-error-icon">
              <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <p className="camera-off-title">
              {ERROR_TITLES[camera.error.code] || 'Camera error'}
            </p>
            <p className="camera-off-text">{camera.error.message}</p>
          </div>
        )}

        {!isOn && !isRequesting && !hasError && (
          <div className="camera-off">
            <span className="camera-off-icon">
              <CameraOff size={20} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <p className="camera-off-title">Camera is off</p>
            <p className="camera-off-text">
              Start your webcam to see the live preview. Your browser will ask for permission first.
            </p>
          </div>
        )}
      </div>

      <div className={`tracking-bar is-${summary.key}`} role="status" aria-live="polite">
        <div className="tracking-bar-line">
          <span className={`dot ${summary.dot}`} aria-hidden="true" />
          <span className="tracking-bar-label">{summary.label}</span>
          {backend?.isConnected && telemetry?.fps > 0 && (
            <span className="tracking-bar-meta">{telemetry.fps.toFixed(1)} FPS</span>
          )}
        </div>
        <span className="tracking-bar-detail">{summary.detail}</span>
        {canRetryTracking && (
          <button
            type="button"
            className="mini-btn tracking-retry"
            onClick={() => backend.reconnect()}
          >
            Retry connection
          </button>
        )}
      </div>

      {camera.devices.length > 0 && (
        <label className="camera-select-wrap">
          <span className="control-label">Camera device</span>
          <select
            className="camera-select"
            value={selectedKnown ? camera.selectedDeviceId : ''}
            onChange={(event) => camera.selectDevice(event.target.value)}
            disabled={isRequesting}
          >
            {!selectedKnown && <option value="">Default camera</option>}
            {camera.devices.map((device) => (
              <option key={device.deviceId} value={device.deviceId}>
                {device.label}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="camera-controls">
        <span className="camera-status" aria-live="polite">
          {isOn ? (
            <Camera size={13} strokeWidth={1.9} aria-hidden="true" />
          ) : hasError ? (
            <AlertTriangle size={13} strokeWidth={1.9} aria-hidden="true" />
          ) : isRequesting ? (
            <Loader2 size={13} className="camera-spinner" aria-hidden="true" />
          ) : (
            <CameraOff size={13} strokeWidth={1.9} aria-hidden="true" />
          )}
          {statusText}
        </span>
        <button
          type="button"
          className={`mini-btn ${isOn || isRequesting ? 'is-stop' : ''}`}
          onClick={handleAction}
        >
          {isOn || isRequesting ? (
            <Pause size={12} strokeWidth={2.2} aria-hidden="true" />
          ) : (
            <Play size={12} strokeWidth={2.2} aria-hidden="true" />
          )}
          {actionLabel}
        </button>
      </div>

      <p className="panel-note">
        Your browser asks for permission before the camera starts. While the camera is on, JPEG
        frames go to the AirCanvas backend for hand tracking only. Hold the draw gesture to paint
        on the canvas. Frames stay in memory and are never recorded.
      </p>
    </div>
  );
}
