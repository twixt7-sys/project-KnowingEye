import {
  motion,
  useReducedMotion as useFramerReducedMotion,
  type HTMLMotionProps,
  type Transition,
} from "motion/react";
import type { ReactNode } from "react";

export function useReducedMotion(): boolean {
  return useFramerReducedMotion() ?? false;
}

type FadeInProps = HTMLMotionProps<"div"> & {
  children: ReactNode;
  delay?: number;
};

export function FadeIn({
  children,
  delay = 0,
  className,
  ...props
}: FadeInProps) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduced ? 0 : 0.25,
        delay: reduced ? 0 : delay,
        ease: [0.4, 0, 0.2, 1],
      }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

type SlideStepProps = HTMLMotionProps<"div"> & {
  children: ReactNode;
  stepKey: string | number;
  direction?: "forward" | "back";
};

export function SlideStep({
  children,
  stepKey,
  direction = "forward",
  className,
  ...props
}: SlideStepProps) {
  const reduced = useReducedMotion();
  const x = direction === "forward" ? 24 : -24;

  return (
    <motion.div
      key={stepKey}
      initial={reduced ? false : { opacity: 0, x }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduced ? undefined : { opacity: 0, x: -x }}
      transition={{
        duration: reduced ? 0 : 0.3,
        ease: [0.4, 0, 0.2, 1],
      }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Shared motion presets (ported from the Theria Finance vocabulary).  */
/* Spread onto a `motion.*` element:  <motion.div {...pageEnter} />    */
/* Wrap with `useMotionSafe().safe(...)` to honor reduced motion.      */
/* ------------------------------------------------------------------ */

const EASE_OUT = "easeOut" as const;

export type MotionPreset = {
  initial?: Record<string, number | string> | false;
  animate?: Record<string, number | string>;
  exit?: Record<string, number | string>;
  transition?: Transition;
};

/** Page-level entrance: fade + 10px rise, 200ms. */
export const pageEnter = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, ease: EASE_OUT },
} satisfies MotionPreset;

/** Per-item stagger delay (seconds) for lists and card grids. */
export const stagger = (index: number): number => Math.max(0, index) * 0.04;

/** Card entrance: fade + 12px rise. Use `cardEnterAt(i)` to stagger. */
export const cardEnter = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.22, ease: EASE_OUT },
} satisfies MotionPreset;

export const cardEnterAt = (index: number) => ({
  ...cardEnter,
  transition: { ...cardEnter.transition, delay: stagger(index) },
});

/** Press feedback for tappable surfaces. */
export const pressable = { whileTap: { scale: 0.96 } } as const;

/** Height collapse/expand for disclosure panels (use inside AnimatePresence). */
export const collapse = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: { duration: 0.18, ease: EASE_OUT },
} satisfies MotionPreset;

/** Spring for sliding `layoutId` pills (capsule selectors, tab indicators). */
export const springPill = {
  type: "spring",
  stiffness: 420,
  damping: 34,
} as const satisfies Transition;

const INSTANT: Transition = { duration: 0 };

/**
 * Reduced-motion aware helpers. When the user prefers reduced motion every
 * transition collapses to instant and entrance presets skip their initial state.
 */
export function useMotionSafe() {
  const reduced = useReducedMotion();

  return {
    reduced,
    /** Returns `transition` unchanged, or an instant one when motion is reduced. */
    transition: (transition: Transition): Transition => (reduced ? INSTANT : transition),
    /** Returns the preset unchanged, or a non-animated copy when motion is reduced. */
    safe: <T extends MotionPreset>(preset: T): T =>
      reduced ? { ...preset, initial: false, transition: INSTANT } : preset,
  };
}
