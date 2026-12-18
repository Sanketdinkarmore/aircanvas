import { useCallback, useEffect, useRef, useState } from 'react';
import { createFrameCapturer } from '../utils/frameCapture';
import { clearTracking, publishTracking } from '../services/trackingFeed';

// Targeted send rate. A frame is only sent after the previous response arrives
// (or times out), so slow processing never builds a frame queue.
export const FRAME_RATE = 15;
const FRAME_INTERVAL_MS = Math.round(1000 / FRAME_RATE);
const RESPONSE_TIMEOUT_MS = 2500;
const WAKING_DELAY_MS = 2500;
const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 6000;

function isLocalHost(hostname) {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]'
  );
}

/**
 * Build the tracking WebSocket URL.
 * Set VITE_WS_URL for production, for example wss://service.onrender.com/ws/tracking.
 * Local development defaults to the backend on 127.0.0.1:8000.
 */
export function buildTrackingUrl(mode) {
  if (typeof window === 'undefined') return '';
  const configured = (import.meta.env?.VITE_WS_URL || '').trim();
  const base =
    configured ||
    (isLocalHost(window.location.hostname) ? 'ws://127.0.0.1:8000/ws/tracking' : '');
  if (!base) return '';

  try {
    const url = new URL(base, window.location.href);
    if (url.protocol === 'http:') url.protocol = 'ws:';
    else if (url.protocol === 'https:') url.protocol = 'wss:';
    if (!url.pathname || url.pathname === '/') url.pathname = '/ws/tracking';
    else if (url.pathname.endsWith('/ws')) url.pathname = `${url.pathname}/tracking`;
    url.searchParams.set('mode', mode);
    return url.toString();
  } catch {
    return '';
  }
}

function reconnectDelay(attempt) {
  return Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 1.6 ** Math.max(0, attempt - 1));
}

/**
 * Real tracking connection.
 *
 * While `enabled` is true (the camera is live) the hook:
 * 1. opens /ws/tracking with the current gesture mode,
 * 2. captures a JPEG frame from the camera stream at a steady rate,
 * 3. sends one frame at a time and reads the tracking result,
 * 4. reconnects with backoff when the backend is offline,
 * 5. closes the socket and stops all capture work when the camera stops.
 */
export function useWebSocket({ stream = null, enabled = false, mode = 'point' } = {}) {
  // 'offline' | 'connecting' | 'waking' | 'connected' | 'reconnecting' | 'error'
  const [status, setStatus] = useState('offline');
  const [error, setError] = useState(null); // { code, message }

  const enabledRef = useRef(enabled);
  const modeRef = useRef(mode);
  const sentModeRef = useRef(null);
  const socketRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const wakingTimerRef = useRef(null);
  const attemptRef = useRef(0);
  const noRetryRef = useRef(false);
  const awaitingRef = useRef(false);
  const awaitingSinceRef = useRef(0);
  const roundTripRef = useRef(0);
  const capturerRef = useRef(null);

  const clearTimers = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wakingTimerRef.current !== null) {
      clearTimeout(wakingTimerRef.current);
      wakingTimerRef.current = null;
    }
  }, []);

  const detachSocket = useCallback(() => {
    const socket = socketRef.current;
    socketRef.current = null;
    awaitingRef.current = false;
    roundTripRef.current = 0;
    sentModeRef.current = null;
    clearTracking();
    if (!socket) return;
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    try {
      socket.close(1000, 'Tracking stopped');
    } catch {
      /* The socket is already closed. */
    }
  }, []);

  const connect = useCallback(
    function connectSocket() {
      if (!enabledRef.current) return;
      clearTimers();

      const requestedMode = modeRef.current;
      const url = buildTrackingUrl(requestedMode);
      if (!url) {
        socketRef.current = null;
        setStatus('error');
        setError({
          code: 'config',
          message: 'Backend URL is not set. Add VITE_WS_URL to the frontend environment.',
        });
        return;
      }

      let socket;
      try {
        socket = new WebSocket(url);
      } catch {
        const attempt = attemptRef.current + 1;
        attemptRef.current = attempt;
        setStatus('reconnecting');
        setError({
          code: 'connection',
          message: 'The backend connection could not be opened. Trying again…',
        });
        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;
          if (enabledRef.current) connectSocket();
        }, reconnectDelay(attempt));
        return;
      }

      socket.binaryType = 'arraybuffer';
      socketRef.current = socket;
      awaitingRef.current = false;
      sentModeRef.current = null;
      setStatus(attemptRef.current > 0 ? 'reconnecting' : 'connecting');

      wakingTimerRef.current = setTimeout(() => {
        wakingTimerRef.current = null;
        if (socketRef.current === socket && socket.readyState === WebSocket.CONNECTING) {
          setStatus('waking');
        }
      }, WAKING_DELAY_MS);

      socket.onopen = () => {
        if (socketRef.current !== socket) return;
        if (wakingTimerRef.current !== null) {
          clearTimeout(wakingTimerRef.current);
          wakingTimerRef.current = null;
        }
        attemptRef.current = 0;
        sentModeRef.current = requestedMode;
        setStatus('connected');
        setError(null);

        // Mode changed while the socket was still connecting.
        if (modeRef.current !== requestedMode) {
          sentModeRef.current = modeRef.current;
          try {
            socket.send(JSON.stringify({ type: 'config', mode: modeRef.current }));
          } catch {
            /* The close handler reconnects with the latest mode. */
          }
        }
      };

      socket.onmessage = (event) => {
        if (socketRef.current !== socket) return;
        if (typeof event.data !== 'string') return;

        let message;
        try {
          message = JSON.parse(event.data);
        } catch {
          return;
        }
        if (!message || typeof message !== 'object') return;

        // A response arrived, so the next frame may be sent. Measure how long
        // the full round trip took: capture, encode, network and backend.
        let roundTrip = 0;
        if (awaitingRef.current && awaitingSinceRef.current > 0) {
          roundTrip = Math.max(0, Math.round(performance.now() - awaitingSinceRef.current));
          roundTripRef.current = roundTripRef.current
            ? Math.round(roundTripRef.current * 0.6 + roundTrip * 0.4)
            : roundTrip;
        }
        awaitingRef.current = false;

        if (message.type === 'tracking') {
          // The sample is already this old when it arrives. The canvas uses
          // this value to move the hand point forward to the present time.
          publishTracking({
            ...message,
            client_latency_ms: roundTripRef.current || roundTrip,
          });
          setError((prev) => (prev ? null : prev));
          return;
        }
        if (message.type === 'error') {
          clearTracking();
          const info = {
            code: message.code || 'backend_error',
            message: message.message || 'The backend reported an error.',
          };
          setError(info);
          if (message.code === 'model_unavailable') {
            noRetryRef.current = true;
            setStatus('error');
          }
        }
        // 'ready', 'config' and 'pong' need no UI state beyond the open socket.
      };

      socket.onerror = () => {
        // The close event always follows. It sets the error state and retries.
      };

      socket.onclose = (event) => {
        if (socketRef.current !== socket) return;
        if (wakingTimerRef.current !== null) {
          clearTimeout(wakingTimerRef.current);
          wakingTimerRef.current = null;
        }
        socketRef.current = null;
        awaitingRef.current = false;
        roundTripRef.current = 0;
        sentModeRef.current = null;
        clearTracking();

        if (!enabledRef.current) return;
        if (noRetryRef.current) {
          setStatus('error');
          return;
        }

        const attempt = attemptRef.current + 1;
        attemptRef.current = attempt;
        setError(
          (prev) =>
            prev || {
              code: 'connection',
              message:
                event.code === 1000
                  ? 'The backend closed the connection. Trying again…'
                  : 'Cannot reach the backend. Make sure it is running, then wait for the retry.',
            }
        );
        setStatus('reconnecting');
        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;
          if (enabledRef.current) connectSocket();
        }, reconnectDelay(attempt));
      };
    },
    [clearTimers]
  );

  const reconnect = useCallback(() => {
    if (!enabledRef.current) return;
    clearTimers();
    detachSocket();
    attemptRef.current = 0;
    noRetryRef.current = false;
    setError(null);
    setStatus('connecting');
    connect();
  }, [clearTimers, connect, detachSocket]);

  /* Open a new socket when tracking starts, and clean up when it stops. */
  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) {
      clearTimers();
      detachSocket();
      attemptRef.current = 0;
      noRetryRef.current = false;
      setStatus('offline');
      setError(null);
      clearTracking();
      return undefined;
    }

    attemptRef.current = 0;
    noRetryRef.current = false;
    setError(null);
    clearTracking();
    connect();
    return () => {
      enabledRef.current = false;
      clearTimers();
      detachSocket();
    };
  }, [enabled, connect, clearTimers, detachSocket]);

  /* Switch the backend mode without reconnecting. */
  useEffect(() => {
    modeRef.current = mode;
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    if (sentModeRef.current === mode) return;
    sentModeRef.current = mode;
    try {
      socket.send(JSON.stringify({ type: 'config', mode }));
    } catch {
      /* The close handler reconnects with the latest mode. */
    }
  }, [mode]);

  /* Attach the camera stream to the hidden capture video. */
  useEffect(() => {
    if (!stream) {
      capturerRef.current?.dispose();
      capturerRef.current = null;
      return undefined;
    }
    const capturer = createFrameCapturer();
    capturerRef.current = capturer;
    capturer.setStream(stream);
    return () => {
      capturer.dispose();
      if (capturerRef.current === capturer) capturerRef.current = null;
    };
  }, [stream]);

  const isConnected = status === 'connected';

  /* Steady frame sender. Sends one frame at a time. */
  useEffect(() => {
    if (!enabled || !isConnected || !stream) return undefined;

    let cancelled = false;
    let timerId = null;

    const tick = async () => {
      if (cancelled) return;
      const started = performance.now();
      const socket = socketRef.current;
      const capturer = capturerRef.current;

      if (socket && socket.readyState === WebSocket.OPEN && capturer) {
        if (awaitingRef.current && started - awaitingSinceRef.current > RESPONSE_TIMEOUT_MS) {
          awaitingRef.current = false;
        }
        if (!awaitingRef.current) {
          try {
            const frame = await capturer.capture();
            if (
              !cancelled &&
              frame &&
              socketRef.current === socket &&
              socket.readyState === WebSocket.OPEN &&
              !awaitingRef.current
            ) {
              awaitingRef.current = true;
              awaitingSinceRef.current = performance.now();
              socket.send(frame);
            }
          } catch {
            /* Skip this frame. The next tick tries again. */
          }
        }
      }

      if (cancelled) return;
      const elapsed = performance.now() - started;
      timerId = window.setTimeout(tick, Math.max(4, FRAME_INTERVAL_MS - elapsed));
    };

    timerId = window.setTimeout(tick, 0);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [enabled, isConnected, stream]);

  return {
    status,
    isConnected,
    error,
    reconnect,
    frameRate: FRAME_RATE,
  };
}
