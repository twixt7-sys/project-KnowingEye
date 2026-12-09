import type { AppIcon } from "@/shared/icons";
import { type AccentKey, accentStyle } from "../../lib/accent-style";
import { cn } from "../ui/utils";

/**
 * `default | success | warning | danger` are the original tones. The metric
 * aliases (`primary | income | expense | watch`) follow the Theria vocabulary
 * and map onto the same palette (income = status-safe, expense = status-alert,
 * watch = status-watch).
 */
export type StatCardTone =
  | "default"
  | "success"
  | "warning"
  | "danger"
  | "primary"
  | "income"
  | "expense"
  | "watch";

type StatCardProps = {
  label: string;
  value: string;
  hint?: string;
  icon: AppIcon;
  tone?: StatCardTone;
  compact?: boolean;
  /** Scope the card to a module accent (default tone then picks up the accent colour). */
  accent?: AccentKey;
  /** Larger rounded-3xl card with soft blurred blobs, for page-level summaries. */
  hero?: boolean;
  className?: string;
};

type ResolvedTone = "default" | "success" | "warning" | "danger";

const toneAlias: Record<StatCardTone, ResolvedTone> = {
  default: "default",
  primary: "default",
  success: "success",
  income: "success",
  warning: "warning",
  watch: "warning",
  danger: "danger",
  expense: "danger",
};

const toneText: Record<ResolvedTone, string> = {
  default: "text-primary",
  success: "text-status-safe",
  warning: "text-status-watch",
  danger: "text-status-alert",
};

const toneChip: Record<ResolvedTone, string> = {
  default: "bg-primary/10 text-primary",
  success: "bg-status-safe/12 text-status-safe",
  warning: "bg-status-watch/12 text-status-watch",
  danger: "bg-status-alert/12 text-status-alert",
};

// Faint tone wash so the stat cards read as distinct signals, not four
// identical flat panels.
const toneBg: Record<ResolvedTone, string> = {
  default: "bg-linear-to-b from-primary/[0.04] to-primary/[0.04]",
  success: "bg-linear-to-b from-status-safe/[0.06] to-status-safe/[0.06]",
  warning: "bg-linear-to-b from-status-watch/[0.06] to-status-watch/[0.06]",
  danger: "bg-linear-to-b from-status-alert/[0.06] to-status-alert/[0.06]",
};

const toneBlob: Record<ResolvedTone, string> = {
  default: "bg-primary/10",
  success: "bg-status-safe/10",
  warning: "bg-status-watch/10",
  danger: "bg-status-alert/10",
};

const eyebrow =
  "text-[9px] font-semibold uppercase tracking-widest text-muted-foreground sm:text-[11px]";

/**
 * Metric tile: eyebrow label, large tabular numeral, optional hint, and a
 * rounded icon chip. Standard cards are `rounded-2xl`; `hero` upgrades to a
 * `rounded-3xl` card with two blurred blobs.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  compact = false,
  accent,
  hero = false,
  className,
}: StatCardProps) {
  const resolved = toneAlias[tone];
  // When an accent is set and the tone is the neutral one, the chip follows the accent.
  const useAccent = Boolean(accent) && resolved === "default";
  const chip = useAccent ? "module-accent-soft module-accent-text" : toneChip[resolved];
  const iconTone = useAccent ? "module-accent-text" : toneText[resolved];
  const valueTone = resolved === "default" ? "text-foreground" : toneText[resolved];

  const surface = cn(
    "relative overflow-hidden bg-card shadow-sm ring-1 ring-border/50 print:bg-white print:shadow-none print:ring-zinc-300",
    toneBg[resolved],
  );

  if (compact) {
    return (
      <div
        style={accent ? accentStyle(accent) : undefined}
        className={cn(surface, "rounded-2xl p-3", className)}
      >
        <div className="flex items-center justify-between gap-2">
          <p className={cn("truncate", eyebrow)}>{label}</p>
          <Icon className={cn("h-3.5 w-3.5 shrink-0 opacity-80", iconTone)} aria-hidden />
        </div>
        <p
          className={cn(
            "mt-1 text-xl font-bold leading-tight tracking-tight tabular-nums",
            valueTone,
          )}
        >
          {value}
        </p>
        {hint && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{hint}</p>}
      </div>
    );
  }

  return (
    <div
      style={accent ? accentStyle(accent) : undefined}
      className={cn(
        surface,
        "group transition-all duration-200 motion-reduce:transition-none hover:-translate-y-0.5 hover:shadow-md motion-reduce:hover:translate-y-0",
        hero ? "rounded-3xl p-5 sm:p-6" : "rounded-2xl p-4 sm:p-5",
        className,
      )}
    >
      {hero && (
        <>
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute -left-12 -top-12 h-44 w-44 rounded-full [mask-image:radial-gradient(closest-side,#000,transparent)]",
              useAccent ? "module-accent-soft" : toneBlob[resolved],
            )}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-16 -right-12 h-40 w-40 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--secondary)_14%,transparent),transparent)]"
          />
        </>
      )}

      <div className="relative flex items-start justify-between gap-2">
        <p className={eyebrow}>{label}</p>
        <span
          className={cn(
            "flex shrink-0 items-center justify-center rounded-xl",
            hero ? "h-10 w-10" : "h-8 w-8",
            chip,
          )}
        >
          <Icon className="h-4 w-4" weight="duotone" aria-hidden />
        </span>
      </div>

      <p
        className={cn(
          "relative mt-2 font-bold leading-none tracking-tight tabular-nums",
          hero ? "text-3xl sm:text-4xl" : "text-2xl",
          valueTone,
        )}
      >
        {value}
      </p>

      {hint && <p className="relative mt-2 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
