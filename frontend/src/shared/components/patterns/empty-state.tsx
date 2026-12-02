import type { AppIcon } from "@/shared/icons";
import type { ReactNode } from "react";

import { cn } from "../ui/utils";

type EmptyStateProps = {
  icon: AppIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
};

/**
 * Friendly empty placeholder: soft dashed container, tinted icon chip,
 * short title and an optional description / call to action.
 */
export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/20 px-6 py-12 text-center",
        className,
      )}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-sm ring-1 ring-primary/10">
        <Icon className="h-6 w-6" weight="duotone" aria-hidden />
      </div>
      <h3 className="text-base font-semibold tracking-tight text-foreground">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
