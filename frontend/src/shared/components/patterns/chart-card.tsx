import type { ReactNode } from "react";

import { type AccentKey, accentStyle } from "../../lib/accent-style";
import { cn } from "../ui/utils";

type ChartCardProps = {
  title: string;
  subtitle?: string;
  /** Right-aligned header control, e.g. a CapsuleSelector or a Select. */
  action?: ReactNode;
  children: ReactNode;
  /** Scope the card to a module accent. */
  accent?: AccentKey;
  className?: string;
  /** Tailwind height classes for the chart body. */
  heightClass?: string;
};

/**
 * Titled card that hosts a chart (Theria `ChartCard`). The body gets a fixed
 * responsive height so Recharts' `ResponsiveContainer` has something to fill.
 */
export function ChartCard({
  title,
  subtitle,
  action,
  children,
  accent,
  className,
  heightClass = "h-[240px] sm:h-[300px] lg:h-[320px]",
}: ChartCardProps) {
  return (
    <section
      data-slot="chart-card"
      style={accent ? accentStyle(accent) : undefined}
      className={cn(
        "overflow-hidden rounded-2xl bg-gradient-to-b from-card to-muted/15 shadow-sm ring-1 ring-border/50",
        className,
      )}
    >
      <header className="flex items-start justify-between gap-3 border-b border-border/40 px-4 pb-3 pt-4 sm:px-5">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
            {title}
          </h3>
          {subtitle && (
            <p className="mt-1 text-[11px] text-muted-foreground sm:text-xs">{subtitle}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      <div className={cn("w-full px-1 pb-3 pt-1 sm:px-2", heightClass)}>{children}</div>
    </section>
  );
}
