import type { AppIcon } from "@/shared/icons";
import { motion } from "motion/react";
import type { ReactNode } from "react";

import type { AccentKey } from "../../lib/accent-style";
import { cardEnterAt, useMotionSafe } from "../../lib/motion";
import { StatCard, type StatCardTone } from "../layout/stat-card";
import { cn } from "../ui/utils";

export type StatGridItem = {
  label: string;
  value: string;
  hint?: string;
  icon: AppIcon;
  tone?: StatCardTone;
};

type StatGridProps = {
  items: StatGridItem[];
  compact?: boolean;
  columns?: 2 | 3 | 4;
  /** Scope the cards to a module accent. */
  accent?: AccentKey;
  className?: string;
  trailing?: ReactNode;
};

const columnClass: Record<2 | 3 | 4, string> = {
  2: "grid-cols-2",
  3: "grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
};

export function StatGrid({
  items,
  compact = false,
  columns = 4,
  accent,
  className,
  trailing,
}: StatGridProps) {
  const { safe } = useMotionSafe();

  return (
    <div className={cn("page-metrics", className)}>
      <div className={cn("grid gap-3", columnClass[columns])}>
        {items.map((item, index) => (
          <motion.div key={item.label} {...safe(cardEnterAt(index))} className="min-w-0">
            <StatCard
              label={item.label}
              value={item.value}
              hint={item.hint}
              icon={item.icon}
              tone={item.tone}
              accent={accent}
              compact={compact}
              className="h-full"
            />
          </motion.div>
        ))}
      </div>
      {trailing}
    </div>
  );
}
