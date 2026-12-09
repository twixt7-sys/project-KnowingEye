/** Small colour helpers for the theme engine (hex in, hex/rgba out). */

type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  let clean = hex.replace("#", "");
  if (clean.length === 3) {
    clean = clean
      .split("")
      .map((c) => c + c)
      .join("");
  }
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: Rgb): string {
  const to = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

/** `rgba(r, g, b, a)` from a hex colour. */
export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Linear mix in sRGB: `t` is the weight of `b` (0 = a, 1 = b). */
export function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex([ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t]);
}

export function relativeLuminance(hex: string): number {
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.1 contrast ratio between two opaque hex colours. */
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [relativeLuminance(a), relativeLuminance(b)];
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Walks `from` toward `to` in 2% steps until it reaches `min` contrast
 * against `against`. Used for derived text colours so every palette lands on
 * an AA pair without hand-tuning each hex.
 */
export function ensureContrast(from: string, to: string, against: string, min: number): string {
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const candidate = mix(from, to, t);
    if (contrastRatio(candidate, against) >= min) return candidate;
  }
  return to;
}

/**
 * Smallest alpha (stepping 5% from `startAlpha`) at which `ink` drawn over
 * every surface reaches `min` contrast; returned as an rgba() string.
 */
export function ensureAlphaContrast(
  ink: string,
  surfaces: string[],
  startAlpha: number,
  min: number,
): string {
  for (let a = startAlpha; a <= 1.0001; a += 0.05) {
    const ok = surfaces.every((surface) => contrastRatio(mix(surface, ink, a), surface) >= min);
    if (ok) return rgba(ink, Math.round(a * 100) / 100);
  }
  return rgba(ink, 1);
}

/** Whichever of the two inks reads better on `bg`. */
export function readableOn(bg: string, lightInk: string, darkInk: string): string {
  return contrastRatio(lightInk, bg) >= contrastRatio(darkInk, bg) ? lightInk : darkInk;
}
