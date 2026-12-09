import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TileBackdrop } from "./tile-backdrop";

type Ctx = {
  clearRect: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
  stroke: ReturnType<typeof vi.fn>;
  beginPath: ReturnType<typeof vi.fn>;
  roundRect: ReturnType<typeof vi.fn>;
  setTransform: ReturnType<typeof vi.fn>;
  fillStyle: string;
  strokeStyle: string;
  globalAlpha: number;
  lineWidth: number;
};

/** Records the alpha used for every fill so lit tiles can be told from resting ones. */
function makeContext() {
  const fillAlphas: number[] = [];
  const ctx: Ctx = {
    clearRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    setTransform: vi.fn(),
    fillStyle: "",
    strokeStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
  };
  ctx.fill.mockImplementation(() => {
    fillAlphas.push(ctx.globalAlpha);
  });
  return { ctx, fillAlphas };
}

function mockMatchMedia(matches: (query: string) => boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: matches(query),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    })),
  );
}

describe("TileBackdrop", () => {
  let rafSpy: ReturnType<typeof vi.fn>;
  let ctxBundle: ReturnType<typeof makeContext>;

  beforeEach(() => {
    ctxBundle = makeContext();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      ctxBundle.ctx as unknown as CanvasRenderingContext2D,
    );
    rafSpy = vi.fn(() => 1);
    vi.stubGlobal("requestAnimationFrame", rafSpy);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    Object.defineProperty(window, "innerWidth", { value: 640, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 480, configurable: true });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders a hidden, non-interactive, print-hidden canvas", () => {
    mockMatchMedia(() => false);
    const { container } = render(<TileBackdrop />);
    const canvas = container.querySelector("canvas");
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute("aria-hidden")).toBe("true");
    expect(canvas?.className).toContain("pointer-events-none");
    expect(canvas?.className).toContain("fixed");
    expect(canvas?.className).toContain("print:hidden");
  });

  it("draws the static resting grid up front, and no loop runs while nothing is lit", () => {
    mockMatchMedia(() => false);
    render(<TileBackdrop />);
    expect(ctxBundle.ctx.fill.mock.calls.length).toBeGreaterThan(50);
    expect(rafSpy).not.toHaveBeenCalled();
  });

  it("animates with a rAF loop on pointermove when motion is allowed", () => {
    mockMatchMedia(() => false);
    render(<TileBackdrop />);
    window.dispatchEvent(new PointerEvent("pointermove", { clientX: 300, clientY: 200 }));
    expect(rafSpy).toHaveBeenCalledTimes(1);
  });

  it("reduced motion: lights tiles instantly, with no rAF loop and no easing", () => {
    mockMatchMedia((q) => q.includes("prefers-reduced-motion: reduce"));
    render(<TileBackdrop />);
    ctxBundle.ctx.fill.mockClear();
    ctxBundle.fillAlphas.length = 0;

    window.dispatchEvent(new PointerEvent("pointermove", { clientX: 300, clientY: 200 }));

    expect(rafSpy).not.toHaveBeenCalled();
    // The tiles under the cursor were redrawn synchronously with a lit alpha
    // (well above the 3% resting alpha).
    expect(ctxBundle.fillAlphas.some((a) => a > 0.1)).toBe(true);

    // Moving far away unlights them at once, also without a loop.
    ctxBundle.fillAlphas.length = 0;
    window.dispatchEvent(new PointerEvent("pointermove", { clientX: 5000, clientY: 5000 }));
    expect(rafSpy).not.toHaveBeenCalled();
    expect(ctxBundle.ctx.fill).toHaveBeenCalled();
    expect(ctxBundle.fillAlphas.every((a) => a < 0.1)).toBe(true);
  });

  it("reduced motion: the ambient twinkle never fires, even on touch devices", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "setTimeout", "clearInterval", "clearTimeout"] });
    mockMatchMedia(
      (q) => q.includes("prefers-reduced-motion: reduce") || q.includes("hover: none"),
    );
    render(<TileBackdrop />);
    vi.advanceTimersByTime(10_000);
    expect(rafSpy).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("touch devices twinkle a random tile about every 1.5s", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "setTimeout", "clearInterval", "clearTimeout"] });
    mockMatchMedia((q) => q.includes("hover: none"));
    render(<TileBackdrop />);
    vi.advanceTimersByTime(1500);
    expect(rafSpy).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("hover devices never twinkle on their own", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "setTimeout", "clearInterval", "clearTimeout"] });
    mockMatchMedia(() => false);
    render(<TileBackdrop />);
    vi.advanceTimersByTime(10_000);
    expect(rafSpy).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("removes its window listeners on unmount", () => {
    mockMatchMedia(() => false);
    const { unmount } = render(<TileBackdrop />);
    unmount();
    window.dispatchEvent(new PointerEvent("pointermove", { clientX: 300, clientY: 200 }));
    expect(rafSpy).not.toHaveBeenCalled();
  });
});
