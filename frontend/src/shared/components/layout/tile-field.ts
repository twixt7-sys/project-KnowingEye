/**
 * Pure logic for the hover-lit tile backdrop (see `tile-backdrop.tsx`).
 *
 * Every tile carries an `energy` in 0..1. The pointer raises the energy of
 * nearby tiles to a smooth distance falloff; time lowers it linearly, so a tile
 * fades out over `FADE_MS` after the pointer leaves it. The drawn alpha is an
 * eased function of the energy. Nothing here touches the DOM, so it is easy to
 * test with fake timers.
 */

export const TILE_SIZE = 56;
export const TILE_GAP = 8;
export const TILE_RADIUS = 12;
/** Pointer influence radius in CSS px. */
export const LIGHT_RADIUS = 170;
/** Time for a fully lit tile to fade to rest once the pointer has left. */
export const FADE_MS = 600;
/** Peak alpha of a fully lit tile (flat fill). */
export const LIT_ALPHA = 0.25;
/** Resting fill alpha (very faint). */
export const REST_ALPHA = 0.03;
/** Energy given to an ambient (touch) twinkle. */
export const TWINKLE_ENERGY = 0.55;
export const TWINKLE_INTERVAL_MS = 1500;

export type TileLayout = {
  cols: number;
  rows: number;
  /** Distance between tile origins. */
  pitch: number;
  /** Left/top offset so the grid is centred and bleeds evenly off both edges. */
  offsetX: number;
  offsetY: number;
  size: number;
};

/** Grid that covers `width` x `height` completely, centred on the viewport. */
export function computeLayout(
  width: number,
  height: number,
  size = TILE_SIZE,
  gap = TILE_GAP,
): TileLayout {
  const pitch = size + gap;
  const cols = Math.max(1, Math.ceil((width + gap) / pitch) + 1);
  const rows = Math.max(1, Math.ceil((height + gap) / pitch) + 1);
  return {
    cols,
    rows,
    pitch,
    size,
    offsetX: (width - (cols * pitch - gap)) / 2,
    offsetY: (height - (rows * pitch - gap)) / 2,
  };
}

export function tileOrigin(layout: TileLayout, index: number): { x: number; y: number } {
  const col = index % layout.cols;
  const row = Math.floor(index / layout.cols);
  return { x: layout.offsetX + col * layout.pitch, y: layout.offsetY + row * layout.pitch };
}

/** Smoothstep falloff: 1 at the pointer, 0 at `radius`, no gradient inside a tile. */
export function falloff(distance: number, radius = LIGHT_RADIUS): number {
  if (distance >= radius) return 0;
  const x = 1 - distance / radius;
  return x * x * (3 - 2 * x);
}

/** Eased alpha multiplier for a given energy (0..1). */
export function easeEnergy(energy: number): number {
  const e = Math.min(1, Math.max(0, energy));
  return e * e * (3 - 2 * e);
}

export function createEnergy(layout: TileLayout): Float32Array {
  return new Float32Array(layout.cols * layout.rows);
}

/**
 * Raise tile energy around the pointer. Returns the indexes that changed so a
 * caller can redraw only those. With `instant` (reduced motion) tiles are set
 * exactly to the falloff and tiles that left the radius drop to 0 at once.
 */
export function applyPointer(
  energy: Float32Array,
  layout: TileLayout,
  x: number,
  y: number,
  options: { radius?: number; instant?: boolean } = {},
): number[] {
  const radius = options.radius ?? LIGHT_RADIUS;
  const changed: number[] = [];
  const half = layout.size / 2;

  // Only scan the tiles whose centre can fall inside the radius.
  const minCol = Math.max(0, Math.floor((x - radius - layout.offsetX) / layout.pitch));
  const maxCol = Math.min(layout.cols - 1, Math.ceil((x + radius - layout.offsetX) / layout.pitch));
  const minRow = Math.max(0, Math.floor((y - radius - layout.offsetY) / layout.pitch));
  const maxRow = Math.min(layout.rows - 1, Math.ceil((y + radius - layout.offsetY) / layout.pitch));

  if (options.instant) {
    for (let i = 0; i < energy.length; i++) {
      if (energy[i] > 0) {
        energy[i] = 0;
        changed.push(i);
      }
    }
  }

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      const cx = layout.offsetX + col * layout.pitch + half;
      const cy = layout.offsetY + row * layout.pitch + half;
      const target = falloff(Math.hypot(cx - x, cy - y), radius);
      const i = row * layout.cols + col;
      if (options.instant) {
        if (target > 0) {
          if (energy[i] === 0) changed.push(i);
          energy[i] = target;
        }
      } else if (target > energy[i]) {
        energy[i] = target;
        changed.push(i);
      }
    }
  }
  return changed;
}

/** Linear decay. Returns the indexes whose energy changed (including to 0). */
export function decayEnergy(energy: Float32Array, dtMs: number, fadeMs = FADE_MS): number[] {
  const step = dtMs / fadeMs;
  const changed: number[] = [];
  for (let i = 0; i < energy.length; i++) {
    if (energy[i] <= 0) continue;
    energy[i] = Math.max(0, energy[i] - step);
    changed.push(i);
  }
  return changed;
}

export function hasEnergy(energy: Float32Array): boolean {
  for (let i = 0; i < energy.length; i++) if (energy[i] > 0) return true;
  return false;
}
