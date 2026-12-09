import type { ReactNode } from "react";

import { type AccentKey, accentStyle } from "../../lib/accent-style";
import { FadeIn } from "../../lib/motion";
import { cn } from "../ui/utils";

type PageHeaderV2Props = {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  metrics?: ReactNode;
  /** Scope the header (and its metrics) to a module accent. */
  accent?: AccentKey;
  /** Render the title block inside a rounded-3xl card with soft blurred blobs. */
  hero?: boolean;
  className?: string;
};

export function PageHeaderV2({
  eyebrow,
  title,
  description,
  actions,
  metrics,
  accent,
  hero = false,
  className,
}: PageHeaderV2Props) {
  return (
    <FadeIn>
      <header
        style={accent ? accentStyle(accent) : undefined}
        className={cn("page-header mb-5 space-y-4", className)}
      >
        <div
          className={cn(
            "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
            hero &&
              "relative overflow-hidden rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/50 sm:items-center sm:p-6",
          )}
        >
          {hero && (
            <>
              <div
                aria-hidden
                className="pointer-events-none absolute -left-12 -top-12 h-44 w-44 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--primary)_14%,transparent),transparent)]"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -bottom-16 -right-12 h-40 w-40 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--secondary)_14%,transparent),transparent)]"
              />
            </>
          )}
          <div className={cn("min-w-0", hero && "relative")}>
            {eyebrow && <p className="page-eyebrow">{eyebrow}</p>}
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
            {description && <p className="page-description">{description}</p>}
          </div>
          {actions && (
            <div className={cn("flex shrink-0 flex-wrap gap-2", hero && "relative")}>{actions}</div>
          )}
        </div>
        {metrics}
      </header>
    </FadeIn>
  );
}
