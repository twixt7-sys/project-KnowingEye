import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FADE_MS,
  LIGHT_RADIUS,
  applyPointer,
  computeLayout,
  createEnergy,
  decayEnergy,
  easeEnergy,
  falloff,
  hasEnergy,
  tileOrigin,
} from "./tile-field";

describe("tile layout", () => {
  it("covers the viewport edge to edge with a 56px tile + 8px gap pitch", () => {
    const layout = computeLayout(1440, 900);
    expect(layout.pitch).toBe(64);
    expect(layout.size).toBe(56);
    const first = tileOrigin(layout, 0);
    const last = tileOrigin(layout, layout.cols * layout.rows - 1);
    expect(first.x).toBeLessThanOrEqual(0);
    expect(first.y).toBeLessThanOrEqual(0);
    expect(last.x + layout.size).toBeGreaterThanOrEqual(1440);
    expect(last.y + layout.size).toBeGreaterThanOrEqual(900);
  });

  it("never returns an empty grid", () => {
    const layout = computeLayout(0, 0);
    expect(layout.cols).toBeGreaterThanOrEqual(1);
    expect(layout.rows).toBeGreaterThanOrEqual(1);
  });
});

describe("falloff", () => {
  it("is 1 at the pointer, 0 at and beyond the radius, and monotonic in between", () => {
    expect(falloff(0)).toBe(1);
    expect(falloff(LIGHT_RADIUS)).toBe(0);
    expect(falloff(LIGHT_RADIUS * 2)).toBe(0);
    let previous = 1;
    for (let d = 10; d < LIGHT_RADIUS; d += 10) {
      const v = falloff(d);
      expect(v).toBeLessThan(previous);
      expect(v).toBeGreaterThan(0);
      previous = v;
    }
  });

  it("eases energy into 0..1", () => {
    expect(easeEnergy(0)).toBe(0);
    expect(easeEnergy(1)).toBe(1);
    expect(easeEnergy(-3)).toBe(0);
    expect(easeEnergy(7)).toBe(1);
    expect(easeEnergy(0.5)).toBeCloseTo(0.5);
    expect(easeEnergy(0.25)).toBeLessThan(0.25);
  });
});

describe("applyPointer", () => {
  const layout = computeLayout(800, 600);

  it("lights only tiles inside the radius, brightest nearest the cursor", () => {
    const energy = createEnergy(layout);
    const changed = applyPointer(energy, layout, 400, 300);
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.length).toBeLessThan(energy.length);

    let nearest = -1;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const i of changed) {
      const { x, y } = tileOrigin(layout, i);
      const d = Math.hypot(x + layout.size / 2 - 400, y + layout.size / 2 - 300);
      expect(d).toBeLessThan(LIGHT_RADIUS);
      if (d < nearestDistance) {
        nearestDistance = d;
        nearest = i;
      }
    }
    const max = Math.max(...changed.map((i) => energy[i]));
    expect(energy[nearest]).toBeCloseTo(max, 5);
    expect(hasEnergy(energy)).toBe(true);
  });

  it("only raises energy (a later, farther move never dims a lit tile)", () => {
    const energy = createEnergy(layout);
    applyPointer(energy, layout, 400, 300);
    const before = Float32Array.from(energy);
    applyPointer(energy, layout, 700, 500);
    for (let i = 0; i < energy.length; i++) expect(energy[i]).toBeGreaterThanOrEqual(before[i]);
  });

  it("in instant mode sets tiles exactly and clears tiles that left the radius", () => {
    const energy = createEnergy(layout);
    applyPointer(energy, layout, 100, 100, { instant: true });
    const litNearOrigin = energy.filter((v) => v > 0).length;
    expect(litNearOrigin).toBeGreaterThan(0);

    applyPointer(energy, layout, 700, 500, { instant: true });
    // Every tile still lit now lies within the radius of the new position.
    for (let i = 0; i < energy.length; i++) {
      if (energy[i] === 0) continue;
      const { x, y } = tileOrigin(layout, i);
      expect(Math.hypot(x + layout.size / 2 - 700, y + layout.size / 2 - 500)).toBeLessThan(
        LIGHT_RADIUS,
      );
    }
  });
});

describe("decay over time (fake timers)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function run(energy: Float32Array, ms: number) {
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      decayEnergy(energy, now - last);
      last = now;
    }, 16);
    vi.advanceTimersByTime(ms);
    clearInterval(id);
  }

  it("a fully lit tile fades to rest in about FADE_MS and stays there", () => {
    const layout = computeLayout(400, 300);
    const energy = createEnergy(layout);
    energy[0] = 1;

    run(energy, FADE_MS / 2);
    expect(energy[0]).toBeGreaterThan(0.2);
    expect(energy[0]).toBeLessThan(0.8);

    run(energy, FADE_MS);
    expect(energy[0]).toBe(0);
    expect(hasEnergy(energy)).toBe(false);
  });

  it("reports changed tiles, including the one that reaches zero, then goes quiet", () => {
    const layout = computeLayout(400, 300);
    const energy = createEnergy(layout);
    energy[3] = 0.05;
    expect(decayEnergy(energy, 100)).toEqual([3]);
    expect(energy[3]).toBe(0);
    expect(decayEnergy(energy, 100)).toEqual([]);
  });

  it("fades within the 500-700ms window", () => {
    const layout = computeLayout(400, 300);
    const energy = createEnergy(layout);
    energy[0] = 1;
    run(energy, 500);
    expect(energy[0]).toBeGreaterThan(0);
    run(energy, 200);
    expect(energy[0]).toBe(0);
  });
});
