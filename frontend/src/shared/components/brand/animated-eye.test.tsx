import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AnimatedEye } from "./animated-eye";

function mockMatchMedia(reduced: boolean) {
  const listeners = new Set<() => void>();
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduced && query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: (_: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
    })),
  );
  return listeners;
}

/** Eye box 100x100 centred at (500, 500) so gaze maths is easy to reason about. */
function mockRect() {
  return vi.spyOn(SVGElement.prototype, "getBoundingClientRect").mockReturnValue({
    left: 450,
    top: 450,
    right: 550,
    bottom: 550,
    width: 100,
    height: 100,
    x: 450,
    y: 450,
    toJSON: () => ({}),
  });
}

function move(x: number, y: number) {
  window.dispatchEvent(new MouseEvent("pointermove", { clientX: x, clientY: y }));
}

function irisOffset(container: HTMLElement) {
  const iris = container.querySelector<SVGGElement>('[data-part="iris"]');
  const match = /translate\((-?[\d.e-]+)px,\s*(-?[\d.e-]+)px\)/.exec(iris?.style.transform ?? "");
  return match ? { x: Number(match[1]), y: Number(match[2]) } : { x: 0, y: 0 };
}

function upperLidY(container: HTMLElement) {
  const lid = container.querySelector<SVGGElement>('[data-part="lid-upper"]');
  const match = /translateY\((-?[\d.e-]+)px\)/.exec(lid?.style.transform ?? "");
  return match ? Number(match[1]) : Number.NaN;
}

const frames = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("AnimatedEye", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "performance",
      ],
    });
    mockMatchMedia(false);
    mockRect();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is an accessible image with decorative parts hidden", () => {
    const { container } = render(<AnimatedEye />);
    expect(screen.getByRole("img", { name: "Knowing Eye" })).toBeInTheDocument();
    expect(container.querySelector('[data-part="iris"]')?.closest("[aria-hidden]")).not.toBeNull();
    expect(container.innerHTML).not.toMatch(/Gradient/i);
  });

  it("follows the pointer and clamps the iris to the eye bounds", () => {
    const { container } = render(<AnimatedEye />);
    move(5000, 500);
    frames(1500);
    const right = irisOffset(container);
    expect(right.x).toBeGreaterThan(10);
    expect(right.x).toBeLessThanOrEqual(17.0001);
    expect(Math.abs(right.y)).toBeLessThan(0.5);

    move(-5000, 500);
    frames(1500);
    const left = irisOffset(container);
    expect(left.x).toBeLessThan(-10);
    expect(left.x).toBeGreaterThanOrEqual(-17.0001);

    move(500, 5000);
    frames(1500);
    const down = irisOffset(container);
    expect(down.y).toBeGreaterThan(5);
    expect(down.y).toBeLessThanOrEqual(8.0001);
    expect(Math.abs(down.x)).toBeLessThan(0.5);
  });

  it("smooths movement instead of jumping and stops its frame loop when settled", () => {
    // Pin the randomness so the next blink (2.5-6 s) is scheduled after this test's
    // 3.5 s window; a blink in flight would legitimately keep using animation frames.
    vi.spyOn(Math, "random").mockReturnValue(0.999);
    const raf = vi.spyOn(window, "requestAnimationFrame");
    const { container } = render(<AnimatedEye />);
    move(5000, 500);
    frames(16);
    const first = irisOffset(container).x;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(17);
    frames(3000);
    expect(irisOffset(container).x).toBeCloseTo(17, 1);
    const calls = raf.mock.calls.length;
    frames(500);
    expect(raf.mock.calls.length).toBe(calls);
  });

  it("blinks on a timer and reopens", () => {
    const { container } = render(<AnimatedEye />);
    const svg = screen.getByRole("img", { name: "Knowing Eye" });
    expect(svg.dataset.blink).toBe("open");
    const seen = new Set<string>();
    let minLid = 0;
    for (let i = 0; i < 700; i++) {
      frames(16);
      seen.add(svg.dataset.blink ?? "");
      minLid = Math.max(minLid, -upperLidY(container) === 0 ? 1 : 0);
    }
    expect(seen.has("closing")).toBe(true);
    expect(seen.has("opening")).toBe(true);
    expect(minLid).toBe(1); // lid reached translateY(0) = fully closed at least once
    // Let any in-flight blink finish; it must end open with lids parked away.
    for (let i = 0; i < 60 && svg.dataset.blink !== "open"; i++) frames(16);
    expect(svg.dataset.blink).toBe("open");
    expect(upperLidY(container)).toBeCloseTo(-30, 5);
  });

  it("blinks when the eye is clicked, and survives a double blink", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.01); // forces the double-blink branch
    const { container } = render(<AnimatedEye />);
    const svg = screen.getByRole("img", { name: "Knowing Eye" });
    act(() => {
      svg.dispatchEvent(new MouseEvent("pointerdown", { clientX: 500, clientY: 500 }));
    });
    expect(svg.dataset.blink).toBe("closing");
    frames(600);
    expect(svg.dataset.blink).toBe("open");

    // Timer-driven blink with random=0.01 schedules a double blink.
    const states: string[] = [];
    for (let i = 0; i < 400; i++) {
      frames(16);
      const s = svg.dataset.blink ?? "";
      if (states[states.length - 1] !== s) states.push(s);
    }
    expect(states.filter((s) => s === "closing").length).toBeGreaterThanOrEqual(2);
    expect(Number.isNaN(upperLidY(container))).toBe(false);
  });

  it("drifts after idling, then follows the pointer again", () => {
    const { container } = render(<AnimatedEye />);
    move(5000, 500);
    frames(1500);
    expect(irisOffset(container).x).toBeCloseTo(17, 1);
    frames(4000 + 1500);
    const drifted = irisOffset(container);
    expect(drifted.x).not.toBeCloseTo(17, 0);
    move(-5000, 500);
    frames(1500);
    expect(irisOffset(container).x).toBeLessThan(-10);
  });

  it("settles into the open, centred pose when reduced motion is switched on mid-animation", () => {
    // A query whose result can change after mount, like the OS setting does.
    const query = {
      matches: false,
      media: "(prefers-reduced-motion: reduce)",
      listeners: new Set<() => void>(),
      addEventListener(_: string, cb: () => void) {
        this.listeners.add(cb);
      },
      removeEventListener(_: string, cb: () => void) {
        this.listeners.delete(cb);
      },
    };
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => query),
    );
    // Keep the next blink (2.5-6 s) out of the way, then force one by clicking the eye.
    vi.spyOn(Math, "random").mockReturnValue(0.999);
    const { container } = render(<AnimatedEye />);
    const svg = screen.getByRole("img", { name: "Knowing Eye" });

    move(5000, 500);
    frames(300);
    expect(irisOffset(container).x).toBeGreaterThan(0);
    act(() => {
      svg.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    });
    frames(100); // part-way through the blink
    expect(upperLidY(container)).toBeGreaterThan(-30);

    query.matches = true;
    act(() => {
      for (const cb of query.listeners) cb();
    });

    expect(svg.dataset.blink).toBe("open");
    expect(irisOffset(container)).toEqual({ x: 0, y: 0 });
    expect(upperLidY(container)).toBe(-30); // fully open again
  });

  it("renders a static eye when reduced motion is preferred", () => {
    mockMatchMedia(true);
    const add = vi.spyOn(window, "addEventListener");
    const { container } = render(<AnimatedEye />);
    expect(add.mock.calls.some(([type]) => type === "pointermove")).toBe(false);
    const svg = screen.getByRole("img", { name: "Knowing Eye" });
    move(5000, 500);
    frames(15000);
    expect(irisOffset(container)).toEqual({ x: 0, y: 0 });
    expect(svg.dataset.blink).toBe("open");
    expect(svg.dataset.reducedMotion).toBe("true");
  });

  it("pauses while the document is hidden", () => {
    const { container } = render(<AnimatedEye />);
    const svg = screen.getByRole("img", { name: "Knowing Eye" });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    for (let i = 0; i < 700; i++) frames(16);
    expect(svg.dataset.blink).toBe("open");
    expect(upperLidY(container)).toBeCloseTo(-30, 5);
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
  });

  it("removes listeners and timers on unmount", () => {
    const removeWindow = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(<AnimatedEye />);
    move(5000, 500);
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    unmount();
    expect(removeWindow.mock.calls.some(([type]) => type === "pointermove")).toBe(true);
    expect(cancel).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    expect(() => {
      move(0, 0);
      vi.advanceTimersByTime(10000);
    }).not.toThrow();
  });
});
