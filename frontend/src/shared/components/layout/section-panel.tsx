import type { ReactNode } from "react";
import { Link } from "react-router";
import { type AccentKey, accentStyle } from "../../lib/accent-style";
import { cn } from "../ui/utils";

type SectionPanelProps = {
  title: string;
  description?: string;
  action?: ReactNode;
  actionHref?: string;
  actionLabel?: string;
  toolbar?: ReactNode;
  fill?: boolean;
  /** Scope the panel to a module accent so `module-accent-*` utilities inside resolve. */
  accent?: AccentKey;
  /** Larger rounded-3xl panel with soft blurred blobs behind the content. */
  hero?: boolean;
  className?: string;
  children: ReactNode;
};

export function SectionPanel({
  title,
  description,
  action,
  actionHref,
  actionLabel,
  toolbar,
  fill = false,
  accent,
  hero = false,
  className,
  children,
}: SectionPanelProps) {
  return (
    <section
      style={accent ? accentStyle(accent) : undefined}
      className={cn(
        "section-panel relative flex flex-col overflow-hidden bg-card shadow-sm ring-1 ring-border/50 print:shadow-none",
        hero ? "rounded-3xl" : "rounded-2xl",
        fill && "min-h-0 flex-1",
        className,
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
      <header className="section-header relative shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="section-title">{title}</h2>
            {description && <p className="section-subtitle">{description}</p>}
          </div>
          {action}
          {actionHref && actionLabel && (
            <Link to={actionHref} className="section-link shrink-0">
              {actionLabel}
            </Link>
          )}
        </div>
        {toolbar && <div className="mt-3">{toolbar}</div>}
      </header>
      <div className={cn("section-body relative", fill && "flex min-h-0 flex-1 flex-col")}>
        {children}
      </div>
    </section>
  );
}
