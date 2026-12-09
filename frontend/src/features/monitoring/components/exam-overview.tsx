import { motion } from "motion/react";
import { Link } from "react-router";

import type { ExamGroup } from "@/features/monitoring/lib/exam-groups";
import { cn } from "@/shared/components/ui/utils";
import { ChevronRight, Clock, Pause, ShieldAlert, Users } from "@/shared/icons";
import { cardEnterAt, useMotionSafe } from "@/shared/lib/motion";

/** Where the monitoring page shows one exam's candidates. */
export function examMonitoringPath(examId: number): string {
  return `/monitoring?exam=${examId}`;
}

function formatStarted(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function Figure({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  tone?: "alert" | "watch";
}) {
  const toneClass =
    value > 0 && tone === "alert"
      ? "text-status-alert"
      : value > 0 && tone === "watch"
        ? "text-status-watch"
        : "";
  return (
    <div className="px-3 py-2.5">
      <dt className="flex items-center gap-1 font-mono text-[0.6rem] uppercase tracking-[0.12em] text-muted-foreground">
        <Icon className="h-3 w-3" aria-hidden />
        {label}
      </dt>
      <dd className={`mt-1 text-xl font-bold leading-none tabular-nums ${toneClass}`}>{value}</dd>
    </div>
  );
}

export function ExamCard({ group }: { group: ExamGroup }) {
  const started = formatStarted(group.startedAt);
  const hasAlerts = group.alerts > 0;
  return (
    <Link
      to={examMonitoringPath(group.examId)}
      aria-label={`Monitor ${group.title}`}
      className={cn(
        "group relative flex h-full flex-col gap-4 overflow-hidden rounded-2xl bg-card p-5 shadow-sm ring-1 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        hasAlerts ? "ring-status-alert/40" : "ring-border/50 hover:ring-primary/30",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="h-full min-w-0">
          <h3 className="line-clamp-2 text-lg font-semibold leading-snug tracking-tight">
            {group.title}
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {group.department && (
              <span className="module-accent-soft module-accent-text rounded-md px-1.5 py-0.5 font-mono text-[0.625rem] uppercase tracking-[0.1em]">
                {group.department}
              </span>
            )}
            {started && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" aria-hidden />
                since {started}
              </span>
            )}
          </p>
        </div>
        <span className="status-pill shrink-0 bg-status-safe/12 text-status-safe before:hidden">
          <span className="live-dot !h-1.5 !w-1.5" aria-hidden />
          <span className="ml-1.5">Ongoing</span>
        </span>
      </div>

      <dl className="grid grid-cols-3 divide-x divide-border/60 rounded-xl bg-muted/40 ring-1 ring-border/40">
        <Figure icon={Users} label="Live" value={group.live} />
        <Figure icon={Pause} label="Paused" value={group.paused} tone="watch" />
        <Figure icon={ShieldAlert} label="Flagged" value={group.flagged} tone="alert" />
      </dl>

      <div className="mt-auto flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {group.avgEbi == null ? "No EBI yet" : `Avg EBI ${group.avgEbi.toFixed(0)}%`}
          {hasAlerts && (
            <span className="ml-2 text-status-alert">
              {group.alerts} unresolved alert{group.alerts === 1 ? "" : "s"}
            </span>
          )}
        </span>
        <span className="module-accent-text inline-flex shrink-0 items-center gap-0.5 font-semibold">
          Monitor
          <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
        </span>
      </div>
    </Link>
  );
}

export function ExamOverview({ groups }: { groups: ExamGroup[] }) {
  const { safe } = useMotionSafe();
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {groups.map((g, i) => (
        <motion.div key={g.examId} {...safe(cardEnterAt(i))} className="h-full min-w-0">
          <ExamCard group={g} />
        </motion.div>
      ))}
    </div>
  );
}
