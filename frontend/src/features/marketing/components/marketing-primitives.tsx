import { motion } from "motion/react";
import type { ReactNode } from "react";

import { AnimatedEye } from "@/shared/components/brand/animated-eye";
import { DepartmentLogo, InstitutionLogo } from "@/shared/components/layout/logo";
import { cn } from "@/shared/components/ui/utils";
import type { AppIcon } from "@/shared/icons";
import { type AccentKey, accentStyle } from "@/shared/lib/accent-style";
import { cardEnterAt, useMotionSafe } from "@/shared/lib/motion";

/** Rotation of module accents used to colour cards that have no module of their own. */
const ACCENT_CYCLE: readonly AccentKey[] = [
  "exams",
  "monitoring",
  "reports",
  "users",
  "settings",
  "profile",
];

export function accentAt(index: number): AccentKey {
  return ACCENT_CYCLE[index % ACCENT_CYCLE.length];
}

/**
 * Static soft colour pools behind a hero card (Theria hero card). Purely decorative and
 * never animated. Flat radial fills rather than `blur-3xl` divs: a 64px blur filter on
 * three large boxes is real paint cost on every card that uses this.
 */
export function HeroBlobs({ className }: { className?: string }) {
  // Full literal class strings: Tailwind only generates classes it can see in the source.
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0", className)}>
      <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--primary)_16%,transparent),transparent)]" />
      <div className="absolute -bottom-28 -right-20 h-80 w-80 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--secondary)_16%,transparent),transparent)]" />
      <div className="absolute left-1/2 top-1/3 h-56 w-56 -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--accent)_28%,transparent),transparent)]" />
    </div>
  );
}

/** Shared coin treatment: both institution seals use exactly the same box and ring. */
const SEAL_COIN =
  "shrink-0 rounded-full border border-border/70 bg-card object-contain shadow-lg ring-4 ring-background/70";
const SEAL_SIZE = {
  sm: "h-12 w-12 p-1.5",
  md: "h-20 w-20 p-2 sm:h-24 sm:w-24 sm:p-2.5",
  /** Side logos of the home hero lockup: 48px on phones, 88px from `sm`. */
  hero: "h-12 w-12 p-1.5 sm:h-[5.5rem] sm:w-[5.5rem] sm:p-2.5",
} as const;

export type SealSize = keyof typeof SEAL_SIZE;

/** Class string for one seal; the LCC and WCC seals always receive the identical value. */
export const sealClass = (size: SealSize = "md") => cn(SEAL_COIN, SEAL_SIZE[size]);

/**
 * Institution + department seals as two floating coins of the same size. They
 * bob gently unless the user prefers reduced motion.
 */
export function FloatingSeals({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md";
}) {
  const { reduced } = useMotionSafe();
  const bob = (delay: number) =>
    reduced
      ? {}
      : {
          animate: { y: [0, -5, 0] },
          transition: {
            duration: 5,
            repeat: Number.POSITIVE_INFINITY,
            ease: "easeInOut" as const,
            delay,
          },
        };

  return (
    <div className={cn("flex items-center justify-center", className)}>
      <motion.div {...bob(0)} className="relative z-10">
        <InstitutionLogo className={sealClass(size)} />
      </motion.div>
      <motion.div {...bob(1.4)} className={size === "sm" ? "-ml-3" : "-ml-4"}>
        <DepartmentLogo className={sealClass(size)} />
      </motion.div>
    </div>
  );
}

/**
 * Home hero lockup: LCC seal | big animated Knowing Eye | WCC seal, in one
 * vertically centred row. The two seals are rendered with an identical box.
 */
export function HeroLockup({ className }: { className?: string }) {
  return (
    <div
      data-testid="hero-lockup"
      className={cn("flex items-center justify-center gap-3 sm:gap-8", className)}
    >
      <InstitutionLogo className={sealClass("hero")} />
      <AnimatedEye className="w-[7.5rem] shrink-0 sm:w-[14rem]" />
      <DepartmentLogo className={sealClass("hero")} />
    </div>
  );
}

/** Rounded accent icon chip used on every Theria module card. */
export function AccentChip({
  icon: Icon,
  accent,
  className,
}: {
  icon: AppIcon;
  accent: AccentKey;
  className?: string;
}) {
  return (
    <span
      style={accentStyle(accent)}
      className={cn(
        "module-accent-soft module-accent-text flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
        className,
      )}
    >
      <Icon className="h-5 w-5" weight="duotone" aria-hidden />
    </span>
  );
}

/**
 * Centered section heading: a small mono kicker, a display title and an
 * optional centered description.
 */
export function SectionHeading({
  kicker,
  title,
  description,
  className,
}: {
  kicker: string;
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <header className={cn("mx-auto mb-8 max-w-2xl text-center sm:mb-10", className)}>
      <p className="inline-flex items-center rounded-full bg-primary/10 px-3 py-1 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-primary">
        {kicker}
      </p>
      <h2 className="mt-3 font-serif text-2xl font-semibold tracking-tight sm:text-[2rem]">
        {title}
      </h2>
      {description && (
        <p className="mx-auto mt-3 max-w-xl text-[0.9375rem] leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
    </header>
  );
}

/** Theria module card: accent icon chip + title + free-form body, lifts on hover. */
export function IndexCard({
  index,
  icon,
  title,
  children,
  className,
  accent,
  order = 0,
}: {
  index: string;
  icon: AppIcon;
  title: string;
  children: ReactNode;
  className?: string;
  accent?: AccentKey;
  /** Position in the grid, drives the staggered entrance and default accent. */
  order?: number;
}) {
  const { safe, reduced } = useMotionSafe();
  const key = accent ?? accentAt(order);

  return (
    <motion.article
      {...safe(cardEnterAt(order))}
      whileHover={reduced ? undefined : { y: -4 }}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-3xl border border-border/60 bg-card/90 p-5 shadow-sm transition-shadow hover:shadow-lg sm:p-6",
        className,
      )}
    >
      <div className="flex items-center justify-between">
        <AccentChip icon={icon} accent={key} />
        <span className="font-mono text-xs tracking-[0.14em] text-muted-foreground">{index}</span>
      </div>
      <h3 className="mt-4 font-serif text-lg font-semibold tracking-tight sm:text-xl">{title}</h3>
      <div className="mt-3 flex-1">{children}</div>
    </motion.article>
  );
}

/** List with small rounded markers. */
export function TickList({
  items,
  tone = "default",
  className,
}: {
  items: readonly string[];
  tone?: "default" | "safe" | "muted";
  className?: string;
}) {
  const marker =
    tone === "safe"
      ? "bg-status-safe"
      : tone === "muted"
        ? "bg-muted-foreground/50"
        : "bg-primary/70";
  return (
    <ul className={cn("space-y-2.5", className)}>
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed">
          <span
            className={cn("mt-[0.5rem] h-1.5 w-1.5 shrink-0 rounded-full", marker)}
            aria-hidden
          />
          <span className="text-muted-foreground">{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Pill chip, for badges like "Capstone Project 2026". */
export function StampChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1.5 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-primary">
      {children}
    </span>
  );
}

/** Soft translucent content card used for non-interactive panels on public pages. */
export function SoftPanel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-3xl border border-border/60 bg-card/90 shadow-sm", className)}>
      {children}
    </div>
  );
}
