/**
 * Camera for devices without one. In demo mode `getUserMedia` tries the real
 * camera first; if it is missing or denied it hands back a synthetic stream of
 * a moving silhouette, so exam setup and the proctoring dock still work.
 */
import { drawSilhouette } from "./art";
import { SYNTHETIC_CAMERA_SEED, markSyntheticCamera } from "./camera-state";

const WIDTH = 640;
const HEIGHT = 480;
const FPS = 15;

export function createSyntheticStream(): MediaStream {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx || typeof canvas.captureStream !== "function") {
    throw new DOMException("No camera is available on this device.", "NotFoundError");
  }
  const paint = () => drawSilhouette(ctx, WIDTH, HEIGHT, Date.now(), SYNTHETIC_CAMERA_SEED);
  paint();
  const stream = canvas.captureStream(FPS);
  // setInterval rather than requestAnimationFrame: frames must keep flowing in a background tab.
  const timer = setInterval(paint, Math.round(1000 / FPS));
  markSyntheticCamera(1);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    clearInterval(timer);
    markSyntheticCamera(-1);
  };
  for (const track of stream.getVideoTracks()) {
    const stop = track.stop.bind(track);
    track.stop = () => {
      release();
      stop();
    };
  }
  return stream;
}

type GetUserMedia = MediaDevices["getUserMedia"];

/** Wrap `navigator.mediaDevices.getUserMedia`; returns a function that restores it. */
export function installCamera(nav: Navigator = navigator): () => void {
  const existing = nav.mediaDevices as MediaDevices | undefined;
  const real: GetUserMedia | null = existing?.getUserMedia
    ? existing.getUserMedia.bind(existing)
    : null;

  const getUserMedia: GetUserMedia = async (constraints) => {
    const wantsVideo = Boolean(constraints?.video);
    if (real) {
      try {
        return await real(constraints);
      } catch (error) {
        if (!wantsVideo) throw error;
        // Denied or no device: fall through to the simulated camera.
      }
    }
    if (!wantsVideo) {
      throw new DOMException("Requested device not found", "NotFoundError");
    }
    return createSyntheticStream();
  };

  if (existing) {
    const previous = existing.getUserMedia;
    existing.getUserMedia = getUserMedia;
    return () => {
      existing.getUserMedia = previous;
    };
  }
  // Insecure contexts (plain http on a LAN) have no mediaDevices at all.
  Object.defineProperty(nav, "mediaDevices", {
    configurable: true,
    value: { getUserMedia, enumerateDevices: async () => [] },
  });
  return () => {
    Reflect.deleteProperty(nav, "mediaDevices");
  };
}
