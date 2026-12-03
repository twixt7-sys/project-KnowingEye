/** Shared between the synthetic camera and the fake monitoring socket, so face boxes line up. */

export const SYNTHETIC_CAMERA_SEED = 0;

let activeStreams = 0;

export function isSyntheticCameraActive(): boolean {
  return activeStreams > 0;
}

export function markSyntheticCamera(delta: 1 | -1): void {
  activeStreams = Math.max(0, activeStreams + delta);
}
