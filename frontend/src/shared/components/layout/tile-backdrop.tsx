import { useEffect, useRef } from "react";
import {
  FADE_MS,
  LIGHT_RADIUS,
  LIT_ALPHA,
  REST_ALPHA,
  TILE_RADIUS,
  TWINKLE_ENERGY,
  TWINKLE_INTERVAL_MS,
  type TileLayout,
  applyPointer,
  computeLayout,
  createEnergy,
  decayEnergy,
  easeEnergy,
  hasEnergy,
  tileOrigin,
} from "./tile-field";

type TileBackdropProps = {
  className?: string;
};

function readColor(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  radius: number,
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, size, size, radius);
  } else {
    const r = Math.min(radius, size / 2);
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + size, y, x + size, y + size, r);
    ctx.arcTo(x + size, y + size, x, y + size, r);
    ctx.arcTo(x, y + size, x, y, r);
    ctx.arcTo(x, y, x + size, y, r);
    ctx.closePath();
  }
}

/**
 * Grid of rounded tiles that light up around the pointer.
 *
 * A `<canvas>` under the page content (so it cannot receive the pointer
 * itself; listeners live on `window`). Tiles rest at a very faint flat fill and
 * pick up a flat brand-coloured fill with a smooth per-tile falloff near the
 * cursor, then fade out. The rAF loop runs only while some tile still holds
 * energy, then stops completely; it also stops while the tab is hidden. With
 * `prefers-reduced-motion: reduce` the grid is static and tiles light and
 * unlight instantly (no loop, no easing, no ambient twinkle). Touch devices
 * (no hover) get lit tiles under touch-move plus a very faint ambient twinkle.
 */
export function TileBackdrop({ className }: TileBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const noHoverQuery = window.matchMedia("(hover: none)");

    let layout: TileLayout = computeLayout(1, 1);
    let energy = createEnergy(layout);
    const dirty = new Set<number>();
    let rest = "#000000";
    let lit = "#2456a6";
    let raf = 0;
    let last = 0;
    let resizeTimer = 0;
    let twinkleTimer = 0;
    let width = 0;
    let height = 0;

    const readColors = () => {
      rest = readColor("--backdrop-tile-rest", readColor("--foreground", "#000000"));
      lit = readColor("--backdrop-tile-lit", readColor("--primary", "#2456a6"));
    };

    const drawTile = (index: number) => {
      const { x, y } = tileOrigin(layout, index);
      const size = layout.size;
      ctx.clearRect(x - 1, y - 1, size + 2, size + 2);
      roundedRect(ctx, x, y, size, TILE_RADIUS);
      ctx.fillStyle = rest;
      ctx.globalAlpha = REST_ALPHA;
      ctx.fill();
      ctx.strokeStyle = rest;
      ctx.lineWidth = 1;
      ctx.globalAlpha = REST_ALPHA * 1.6;
      ctx.stroke();

      const e = energy[index];
      if (e > 0) {
        const a = LIT_ALPHA * easeEnergy(e);
        ctx.fillStyle = lit;
        ctx.globalAlpha = a;
        ctx.fill();
        ctx.strokeStyle = lit;
        ctx.globalAlpha = Math.min(1, a * 1.8);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const drawAll = () => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < layout.cols * layout.rows; i++) drawTile(i);
      dirty.clear();
    };

    const flush = () => {
      for (const i of dirty) drawTile(i);
      dirty.clear();
    };

    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(64, Math.max(0, now - last));
      last = now;
      for (const i of decayEnergy(energy, dt, FADE_MS)) dirty.add(i);
      flush();
      if (hasEnergy(energy) && !document.hidden) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    const kick = () => {
      if (raf || document.hidden) return;
      last = performance.now();
      raf = window.requestAnimationFrame(tick);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layout = computeLayout(width, height);
      energy = createEnergy(layout);
      readColors();
      drawAll();
    };

    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 150);
    };

    const lightAt = (x: number, y: number) => {
      if (reducedQuery.matches) {
        for (const i of applyPointer(energy, layout, x, y, {
          radius: LIGHT_RADIUS,
          instant: true,
        })) {
          dirty.add(i);
        }
        flush();
        return;
      }
      for (const i of applyPointer(energy, layout, x, y)) dirty.add(i);
      kick();
    };

    const onPointer = (event: PointerEvent) => lightAt(event.clientX, event.clientY);
    const onTouch = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch) lightAt(touch.clientX, touch.clientY);
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (raf) window.cancelAnimationFrame(raf);
        raf = 0;
      } else if (hasEnergy(energy)) {
        kick();
      }
    };

    const twinkle = () => {
      if (document.hidden || reducedQuery.matches || !noHoverQuery.matches) return;
      const index = Math.floor(Math.random() * layout.cols * layout.rows);
      if (energy[index] < TWINKLE_ENERGY) {
        energy[index] = TWINKLE_ENERGY;
        dirty.add(index);
        kick();
      }
    };

    // Re-read the palette colours when the theme engine flips mode/palette.
    const observer = new MutationObserver(() => {
      readColors();
      drawAll();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-color-theme"],
    });

    resize();
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    twinkleTimer = window.setInterval(twinkle, TWINKLE_INTERVAL_MS);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("touchmove", onTouch);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearTimeout(resizeTimer);
      window.clearInterval(twinkleTimer);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-backdrop-layer="tiles"
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full print:hidden ${className ?? ""}`}
    />
  );
}
