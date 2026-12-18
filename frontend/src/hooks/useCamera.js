import { useCallback, useEffect, useRef, useState } from 'react';

const BASE_VIDEO = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 30 },
};

function stopTracks(stream) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      /* The track may already be stopped. */
    }
  }
}

export function describeCameraError(error) {
  const name = error?.name || '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return {
      code: 'permission-denied',
      message:
        'Camera permission was denied. Allow camera access in your browser settings, then try again.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'not-found',
      message: 'No camera was found on this device. Connect a camera and try again.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'in-use',
      message:
        'The camera is busy or could not start. Close other apps that use it and try again.',
    };
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      code: 'unsupported-settings',
      message: 'The selected camera cannot use these video settings. Try another camera.',
    };
  }
  if (name === 'AbortError') {
    return {
      code: 'aborted',
      message: 'The camera did not start. Please try again.',
    };
  }
  return {
    code: 'unknown',
    message: 'The camera could not start. Check the camera and try again.',
  };
}

/**
 * Real webcam hook.
 * Requests the camera only when start() is called. The stream is kept in memory
 * and all tracks are stopped on stop() and on unmount.
 */
export function useCamera() {
  const [status, setStatus] = useState('idle'); // 'idle' | 'requesting' | 'live' | 'error'
  const [error, setError] = useState(null); // { code, message }
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [stream, setStream] = useState(null);

  const streamRef = useRef(null);
  const requestRef = useRef(0);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cameras = list
        .filter((device) => device.kind === 'videoinput')
        .map((device, index) => ({
          deviceId: device.deviceId,
          label: device.label || `Camera ${index + 1}`,
        }));
      setDevices(cameras);
      setSelectedDeviceId((current) => {
        if (!current || cameras.length === 0) return current;
        return cameras.some((camera) => camera.deviceId === current) ? current : '';
      });
    } catch {
      /* Keep the current list when device lookup is not allowed. */
    }
  }, []);

  const releaseStream = useCallback(() => {
    stopTracks(streamRef.current);
    streamRef.current = null;
    setStream(null);
  }, []);

  const stop = useCallback(() => {
    requestRef.current += 1;
    releaseStream();
    setStatus('idle');
    setError(null);
  }, [releaseStream]);

  const start = useCallback(
    async (deviceIdOverride) => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setError({
          code: 'unsupported',
          message:
            'This browser cannot open the camera. Use a recent browser and open AirCanvas on HTTPS or localhost.',
        });
        return;
      }

      const requestId = requestRef.current + 1;
      requestRef.current = requestId;
      releaseStream();
      setStatus('requesting');
      setError(null);

      const targetId = deviceIdOverride !== undefined ? deviceIdOverride : selectedDeviceId;
      const videoConstraints = targetId
        ? { ...BASE_VIDEO, deviceId: { exact: targetId } }
        : { ...BASE_VIDEO, facingMode: { ideal: 'user' } };

      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: videoConstraints,
        });

        // The user pressed Stop while the browser was still asking for permission.
        if (requestRef.current !== requestId) {
          stopTracks(media);
          return;
        }

        streamRef.current = media;
        setStream(media);
        setStatus('live');

        const track = media.getVideoTracks()[0];
        if (track) {
          const settings = typeof track.getSettings === 'function' ? track.getSettings() : {};
          if (settings.deviceId) setSelectedDeviceId(settings.deviceId);

          track.addEventListener(
            'ended',
            () => {
              if (streamRef.current !== media) return;
              stopTracks(media);
              streamRef.current = null;
              setStream(null);
              setStatus('error');
              setError({
                code: 'disconnected',
                message: 'The camera stopped. Check that it is still connected, then try again.',
              });
            },
            { once: true }
          );
        }

        void refreshDevices();
      } catch (err) {
        if (requestRef.current !== requestId) return;
        streamRef.current = null;
        setStream(null);
        setStatus('error');
        setError(describeCameraError(err));
        void refreshDevices();
      }
    },
    [refreshDevices, releaseStream, selectedDeviceId]
  );

  const selectDevice = useCallback(
    (deviceId) => {
      setSelectedDeviceId(deviceId);
      if (status === 'live') void start(deviceId);
    },
    [start, status]
  );

  useEffect(() => {
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices) return undefined;
    void refreshDevices();
    const onChange = () => {
      void refreshDevices();
    };
    mediaDevices.addEventListener?.('devicechange', onChange);
    return () => mediaDevices.removeEventListener?.('devicechange', onChange);
  }, [refreshDevices]);

  useEffect(
    () => () => {
      requestRef.current += 1;
      stopTracks(streamRef.current);
      streamRef.current = null;
    },
    []
  );

  return {
    status,
    isOn: status === 'live',
    isRequesting: status === 'requesting',
    error,
    devices,
    selectedDeviceId,
    stream,
    start,
    stop,
    selectDevice,
  };
}
