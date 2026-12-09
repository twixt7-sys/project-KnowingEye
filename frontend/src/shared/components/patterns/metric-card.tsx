import type { ReactNode } from "react";

import { type AccentKey, accentStyle } from "../../lib/accent-style";
import { cn } from "../ui/utils";

export type MetricTone = "neutral" | "primary" | "income" | "expense" | "watch";

type MetricCardProps = {
  label: string;
  value: string;
  /** Rendered inside the rounded icon chip, e.g. `<Users className="h-4 w-4" />`. */
  icon?: ReactNode;
  /** income = status-safe, expense = status-alert, watch = status-watch. */
  tone?: MetricTone;
  /** Secondary line under the value (a delta, a unit, a period). */
  hint?: string;
  /** Scope the card to a module accent (affects the `primary` tone chip). */
  accent?: AccentKey;
  className?: string;
};

const toneSurface: Record<MetricTone, string> = {
  neutral: "bg-card",
  primary: "bg-linear-to-b from-primary/[0.07] to-primary/[0.07]",
  income: "bg-linear-to-b from-status-safe/[0.07] to-status-safe/[0.07]",
  expense: "bg-linear-to-b from-status-alert/[0.07] to-status-alert/[0.07]",
  watch: "bg-linear-to-b from-status-watch/[0.07] to-status-watch/[0.07]",
};

const toneValue: Record<MetricTone, string> = {
  neutral: "text-foreground",
  primary: "text-primary",
  income: "text-status-safe",
  expense: "text-status-alert",
  watch: "text-status-watch",
};

const toneChip: Record<MetricTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  primary: "bg-primary/10 text-primary",
  income: "bg-status-safe/12 text-status-safe",
  expense: "bg-status-alert/12 text-status-alert",
  watch: "bg-status-watch/12 text-status-watch",
};

/**
 * Dashboard metric tile (Theria `MetricCard`): small uppercase label, a
 * rounded icon chip and a bold tabular figure tinted by tone.
 */
export function MetricCard({
  label,
  value,
  icon,
  tone = "neutral",
  hint,
  accent,
  className,
}: MetricCardProps) {
  return (
    <div
      data-slot="metric-card"
      style={accent ? accentStyle(accent) : undefined}
      className={cn(
        "rounded-2xl bg-card p-3.5 shadow-sm ring-1 ring-border/50 sm:p-4",
        toneSurface[tone],
        className,
      )}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <span className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground sm:text-[11px]">
          {label}
        </span>
        {icon && (
          <span
            aria-hidden
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
              toneChip[tone],
            )}
          >
            {icon}
          </span>
        )}
      </div>
      <p
        className={cn("text-xl font-bold tracking-tight tabular-nums sm:text-2xl", toneValue[tone])}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
