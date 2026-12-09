import { motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/shared/components/ui/utils";

/* ------------------------------------------------------------------ */
/* Geometry (viewBox 0 20 100 60, the eye is centred on 50,50). Mirrors  */
/* the product mark in `layout/logo.tsx`: almond eye, green iris, pupil. */
/* ------------------------------------------------------------------ */

const ALMOND = "M14 50C26 33 38 29 50 29C62 29 74 33 86 50C74 67 62 71 50 71C38 71 26 67 14 50Z";
/** Eyelid seam: a soft downward curve shared by both lids so they meet exactly. */
const SEAM = "Q50 62 -10 50";
const UPPER_LID = `M-10 -20H110V50${SEAM}Z`;
const SEAM_LINE = `M110 50${SEAM}`;
const LOWER_LID = "M-10 50Q50 62 110 50V130H-10Z";
const LID_FILL = "color-mix(in srgb, var(--primary) 18%, var(--card))";

/** How far (SVG units) each lid travels between open and closed. */
const UPPER_TRAVEL = 30;
const LOWER_TRAVEL = 18;
/** Maximum iris offset (SVG units) toward the gaze direction. */
const IRIS_MAX_X = 17;
const IRIS_MAX_Y = 8;
/** Whole-eye parallax toward the pointer (about 3% of the width). */
const SHIFT_X = 3;
const SHIFT_Y = 2.5;
const TILT_DEG = 3;

const LERP = 0.15;
const SETTLE_EPSILON = 0.0015;
const IDLE_MS = 4000;

const rand = (min: number, max: number) => min + Math.random() * (max - min);

type BlinkPhase = "closing" | "hold" | "opening" | "gap";

interface Blink {
  phase: BlinkPhase;
  start: number;
  closeMs: number;
  openMs: number;
  holdMs: number;
  /** Blinks still to play after this one (1 for a double blink). */
  remaining: number;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(query.matches);
    onChange();
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    }
    return undefined;
  }, []);

  return reduced;
}

export interface AnimatedEyeProps {
  className?: string;
  /** Accessible name. Defaults to "Knowing Eye". */
  label?: string;
}

/**
 * The Knowing Eye product mark as an inline SVG that looks at the pointer,
 * blinks, and wanders when idle. Animation is transform-only and driven from
 * refs, so React never re-renders per frame. Colours are design tokens and
 * flat (no gradients); the only filter is the static glow layer, which lives in a
 * separate SVG so it never repaints with the animation.
 */
export function AnimatedEye({ className, label = "Knowing Eye" }: AnimatedEyeProps) {
  const reduced = usePrefersReducedMotion();
  const clipId = useId();
  const glowId = useId();

  const svgRef = useRef<SVGSVGElement>(null);
  const eyeRef = useRef<SVGGElement>(null);
  const irisRef = useRef<SVGGElement>(null);
  const pupilRef = useRef<SVGGElement>(null);
  const upperRef = useRef<SVGGElement>(null);
  const lowerRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    if (reduced) {
      // Reduced motion switched on mid-animation: the previous effect's cleanup stopped the
      // loops but left its imperative transforms behind, so settle into the static open pose.
      const open = svgRef.current;
      if (open) open.dataset.blink = "open";
      for (const ref of [eyeRef, irisRef, pupilRef]) {
        if (ref.current) ref.current.style.transform = "";
      }
      if (upperRef.current) upperRef.current.style.transform = `translateY(${-UPPER_TRAVEL}px)`;
      if (lowerRef.current) lowerRef.current.style.transform = `translateY(${LOWER_TRAVEL}px)`;
      return;
    }
    const svg = svgRef.current;
    if (!svg) return;

    /* Gaze and eyelid state live in plain variables, never in React state. */
    let gx = 0;
    let gy = 0;
    let tx = 0;
    let ty = 0;
    let closure = 0; // 0 = open, 1 = closed
    let blink: Blink | null = null;
    let raf = 0;
    let pointerDirty = false;
    let pointerX = 0;
    let pointerY = 0;
    let blinkTimer: ReturnType<typeof setTimeout> | undefined;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let driftTimer: ReturnType<typeof setTimeout> | undefined;
    let driftLeft = 0;

    const setBlinkState = (value: string) => {
      svg.dataset.blink = value;
    };

    const applyGaze = () => {
      const iris = irisRef.current;
      if (iris) iris.style.transform = `translate(${gx * IRIS_MAX_X}px, ${gy * IRIS_MAX_Y}px)`;
      const pupil = pupilRef.current;
      if (pupil) pupil.style.transform = `translate(${gx * 1.6}px, ${gy * 1.1}px)`;
      const eye = eyeRef.current;
      if (eye) {
        eye.style.transform = `translate(${gx * SHIFT_X}px, ${gy * SHIFT_Y}px) rotate(${gx * TILT_DEG}deg)`;
      }
    };

    const applyLids = () => {
      const open = 1 - closure;
      const upper = upperRef.current;
      if (upper) upper.style.transform = `translateY(${-open * UPPER_TRAVEL}px)`;
      const lower = lowerRef.current;
      if (lower) lower.style.transform = `translateY(${open * LOWER_TRAVEL}px)`;
    };

    const retarget = () => {
      pointerDirty = false;
      const rect = svg.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const reach = Math.max(rect.width * 0.7, 80);
      let nx = (pointerX - cx) / reach;
      let ny = (pointerY - cy) / reach;
      const len = Math.hypot(nx, ny);
      if (len > 1) {
        nx /= len;
        ny /= len;
      }
      tx = nx;
      ty = ny;
    };

    /** Advances the blink one frame. Returns true while a blink is still playing. */
    const stepBlink = (ts: number): boolean => {
      const b = blink;
      if (!b) return false;
      if (b.start < 0) b.start = ts;
      const elapsed = ts - b.start;
      switch (b.phase) {
        case "closing": {
          const p = Math.min(1, elapsed / b.closeMs);
          closure = p * p;
          if (p >= 1) {
            b.phase = "hold";
            b.start = ts;
            setBlinkState("closed");
          }
          break;
        }
        case "hold":
          closure = 1;
          if (elapsed >= b.holdMs) {
            b.phase = "opening";
            b.start = ts;
            setBlinkState("opening");
          }
          break;
        case "opening": {
          const p = Math.min(1, elapsed / b.openMs);
          closure = (1 - p) * (1 - p);
          if (p >= 1) {
            closure = 0;
            if (b.remaining > 0) {
              b.phase = "gap";
              b.start = ts;
              b.remaining -= 1;
            } else {
              blink = null;
              setBlinkState("open");
              return false;
            }
          }
          break;
        }
        case "gap":
          closure = 0;
          if (elapsed >= 70) {
            b.phase = "closing";
            b.closeMs = rand(110, 140);
            b.start = ts;
            setBlinkState("closing");
          }
          break;
      }
      return true;
    };

    const tick = (ts: number) => {
      raf = 0;
      if (pointerDirty) retarget();

      const dx = tx - gx;
      const dy = ty - gy;
      if (dx !== 0 || dy !== 0) {
        if (Math.abs(dx) > SETTLE_EPSILON || Math.abs(dy) > SETTLE_EPSILON) {
          gx += dx * LERP;
          gy += dy * LERP;
        } else {
          gx = tx;
          gy = ty;
        }
        applyGaze();
      }

      const hadBlink = blink !== null;
      const blinking = stepBlink(ts);
      if (hadBlink) applyLids();

      if (gx !== tx || gy !== ty || blinking) raf = requestAnimationFrame(tick);
    };

    const kick = () => {
      if (!raf && !document.hidden) raf = requestAnimationFrame(tick);
    };

    const startBlink = (allowDouble: boolean) => {
      if (blink) return;
      blink = {
        phase: "closing",
        start: -1,
        closeMs: rand(120, 180),
        openMs: rand(160, 220),
        holdMs: rand(30, 70),
        remaining: allowDouble && Math.random() < 0.18 ? 1 : 0,
      };
      setBlinkState("closing");
      kick();
    };

    const scheduleBlink = () => {
      clearTimeout(blinkTimer);
      blinkTimer = setTimeout(
        () => {
          startBlink(true);
          scheduleBlink();
        },
        rand(2500, 6000),
      );
    };

    const driftStep = () => {
      if (driftLeft <= 0) {
        tx = 0;
        ty = 0;
        kick();
        idleTimer = setTimeout(startDrift, rand(5000, 9000));
        return;
      }
      driftLeft -= 1;
      const angle = rand(0, Math.PI * 2);
      const r = rand(0.35, 0.85);
      tx = Math.cos(angle) * r;
      ty = Math.sin(angle) * r;
      kick();
      driftTimer = setTimeout(driftStep, rand(1200, 2600));
    };

    function startDrift() {
      driftLeft = Math.floor(rand(2, 5));
      driftStep();
    }

    const scheduleIdle = () => {
      clearTimeout(idleTimer);
      clearTimeout(driftTimer);
      idleTimer = setTimeout(startDrift, IDLE_MS);
    };

    const onPointerMove = (event: MouseEvent) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
      pointerDirty = true;
      scheduleIdle();
      kick();
    };

    const onPointerDown = (event: MouseEvent) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
      pointerDirty = true;
      scheduleIdle();
      startBlink(false);
      kick();
    };

    const stopAll = () => {
      clearTimeout(blinkTimer);
      clearTimeout(idleTimer);
      clearTimeout(driftTimer);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    const onVisibility = () => {
      if (document.hidden) {
        stopAll();
        return;
      }
      scheduleBlink();
      scheduleIdle();
      kick();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    svg.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("visibilitychange", onVisibility);
    setBlinkState("open");
    if (!document.hidden) {
      scheduleBlink();
      scheduleIdle();
    }

    return () => {
      stopAll();
      window.removeEventListener("pointermove", onPointerMove);
      svg.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reduced]);

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: reduced ? 0 : 0.5, ease: "easeOut" }}
      className={cn("relative aspect-[5/3] select-none", className)}
    >
      {/* Soft glow: one blurred copy of the eye outline, in its own SVG so the filter is
          rasterised once. If it lived in the animated SVG, the browser would re-run the
          blur on every gaze/blink frame. */}
      <svg
        aria-hidden
        focusable="false"
        viewBox="0 20 100 60"
        className="pointer-events-none absolute inset-0 block h-full w-full overflow-visible"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <filter id={glowId} x="-25%" y="-90%" width="150%" height="280%">
            <feGaussianBlur stdDeviation="3.4" />
          </filter>
        </defs>
        <path
          data-part="glow"
          d={ALMOND}
          fill="var(--primary)"
          fillOpacity="0.16"
          stroke="var(--primary)"
          strokeOpacity="0.5"
          strokeWidth="2.4"
          strokeLinejoin="round"
          filter={`url(#${glowId})`}
        />
      </svg>

      <svg
        ref={svgRef}
        viewBox="0 20 100 60"
        role="img"
        aria-label={label}
        data-blink="open"
        data-reduced-motion={reduced ? "true" : undefined}
        className="relative block h-full w-full overflow-visible"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <clipPath id={clipId}>
            <path d={ALMOND} />
          </clipPath>
        </defs>

        <g ref={eyeRef} aria-hidden style={{ transformOrigin: "50px 50px" }}>
          <g clipPath={`url(#${clipId})`}>
            <path d={ALMOND} fill="var(--card)" />

            <g ref={irisRef} data-part="iris">
              <circle
                cx="50"
                cy="50"
                r="15.5"
                fill="var(--lcc-green-vibrant)"
                stroke="var(--lcc-green)"
                strokeWidth="1.0"
              />
              <g ref={pupilRef} data-part="pupil">
                <circle cx="50" cy="50" r="7.6" fill="var(--lcc-blue)" />
                <circle cx="54" cy="46" r="3" fill="var(--lcc-white)" />
                <circle cx="46.6" cy="53.4" r="1.3" fill="var(--lcc-white)" fillOpacity="0.7" />
              </g>
            </g>

            {/* Eyelids slide in from above and below, meeting on a shared curve. */}
            <g
              ref={upperRef}
              data-part="lid-upper"
              style={{ transform: `translateY(${-UPPER_TRAVEL}px)` }}
            >
              <path d={UPPER_LID} fill={LID_FILL} />
              <path
                d={SEAM_LINE}
                fill="none"
                stroke="var(--primary)"
                strokeWidth="1.0"
                strokeLinecap="round"
              />
            </g>
            <path
              ref={lowerRef}
              data-part="lid-lower"
              d={LOWER_LID}
              fill={LID_FILL}
              style={{ transform: `translateY(${LOWER_TRAVEL}px)` }}
            />
          </g>
          <path
            d={ALMOND}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="1.0"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </motion.div>
  );
}
