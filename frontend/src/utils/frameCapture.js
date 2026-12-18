// Captures JPEG frames from a MediaStream for the tracking WebSocket.
// The helper video element is hidden and never part of the visible layout.

export const FRAME_MAX_SIDE = 640;
export const FRAME_JPEG_QUALITY = 0.72;

export function createFrameCapturer({
  maxSide = FRAME_MAX_SIDE,
  quality = FRAME_JPEG_QUALITY,
} = {}) {
  let video = null;
  let canvas = null;
  let ctx = null;
  let attachedStream = null;

  const ensureVideo = () => {
    if (video) return video;
    video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.setAttribute('aria-hidden', 'true');
    video.tabIndex = -1;
    video.style.cssText =
      'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    document.body.appendChild(video);
    return video;
  };

  const play = () => {
    if (!video || !attachedStream) return;
    const promise = video.play();
    if (promise?.catch) promise.catch(() => {});
  };

  const setStream = (stream) => {
    if (stream === attachedStream) {
      play();
      return;
    }
    const element = ensureVideo();
    attachedStream = stream;
    if (!stream) {
      element.pause();
      element.srcObject = null;
      return;
    }
    element.srcObject = stream;
    play();
  };

  const capture = () =>
    new Promise((resolve) => {
      if (
        !video ||
        !attachedStream ||
        video.readyState < 2 ||
        !video.videoWidth ||
        !video.videoHeight
      ) {
        resolve(null);
        return;
      }

      const largestSide = Math.max(video.videoWidth, video.videoHeight);
      const scale = Math.min(1, maxSide / largestSide);
      const width = Math.max(2, Math.round(video.videoWidth * scale));
      const height = Math.max(2, Math.round(video.videoHeight * scale));

      if (!canvas) {
        canvas = document.createElement('canvas');
        ctx = canvas.getContext('2d');
      }
      if (!ctx) {
        resolve(null);
        return;
      }
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      ctx.drawImage(video, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(null);
            return;
          }
          blob.arrayBuffer().then(
            (buffer) => resolve(buffer),
            () => resolve(null)
          );
        },
        'image/jpeg',
        quality
      );
    });

  const dispose = () => {
    if (video) {
      video.pause();
      video.srcObject = null;
      video.remove();
    }
    video = null;
    canvas = null;
    ctx = null;
    attachedStream = null;
  };

  return { setStream, capture, dispose };
}
