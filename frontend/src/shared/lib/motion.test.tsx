import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const reducedMotion = vi.hoisted(() => ({ value: false }));

vi.mock("motion/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("motion/react")>()),
  useReducedMotion: () => reducedMotion.value,
}));

import {
  cardEnter,
  cardEnterAt,
  collapse,
  pageEnter,
  pressable,
  springPill,
  stagger,
  useMotionSafe,
} from "./motion";

describe("motion presets", () => {
  beforeEach(() => {
    reducedMotion.value = false;
  });

  it("exposes the shared preset values", () => {
    expect(pageEnter.initial).toEqual({ opacity: 0, y: 10 });
    expect(pageEnter.transition.duration).toBe(0.2);
    expect(cardEnter.initial.y).toBe(12);
    expect(stagger(3)).toBeCloseTo(0.12);
    expect(cardEnterAt(2).transition.delay).toBeCloseTo(0.08);
    expect(pressable.whileTap.scale).toBe(0.96);
    expect(collapse.initial.height).toBe(0);
    expect(collapse.animate.height).toBe("auto");
    expect(springPill).toMatchObject({ type: "spring", stiffness: 420, damping: 34 });
  });

  it("leaves presets untouched when motion is allowed", () => {
    const { result } = renderHook(() => useMotionSafe());

    expect(result.current.reduced).toBe(false);
    expect(result.current.safe(pageEnter)).toBe(pageEnter);
    expect(result.current.transition(springPill)).toBe(springPill);
  });

  it("returns instant transitions when the user prefers reduced motion", () => {
    reducedMotion.value = true;
    const { result } = renderHook(() => useMotionSafe());

    expect(result.current.reduced).toBe(true);
    expect(result.current.safe(pageEnter)).toMatchObject({
      initial: false,
      transition: { duration: 0 },
    });
    expect(result.current.transition(springPill)).toEqual({ duration: 0 });
  });
});
