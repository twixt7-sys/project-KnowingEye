import { Link } from "react-router";

import { Radio } from "@/shared/icons";

export type LiveAlert = {
  ts: number;
  type: string;
  severity: string;
  message: string;
  sessionId?: string;
  user?: string;
};

export const SEVERITY_COLORS: Record<string, string> = {
  high: "bg-status-alert/10 text-status-alert border-status-alert/20",
  medium: "bg-status-watch/10 text-status-watch border-status-watch/20",
  low: "bg-secondary/10 text-secondary border-secondary/20",
};

type LiveAlertFeedProps = {
  alerts: LiveAlert[];
  onClear: () => void;
  /** Exam the alert's session belongs to, when known - shown so a global feed says where it came from. */
  examTitleFor?: (sessionId: string) => string | undefined;
};

/** Alerts pushed over the admin websocket, newest first. */
export function LiveAlertFeed({ alerts, onClear, examTitleFor }: LiveAlertFeedProps) {
  if (alerts.length === 0) return null;
  return (
    <div className="overflow-hidden rounded-2xl bg-status-alert/[0.05] shadow-sm ring-1 ring-status-alert/25">
      <div className="flex items-center justify-between gap-3 border-b border-status-alert/15 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-status-alert/12 text-status-alert"
          >
            <Radio className="h-4 w-4 animate-pulse" />
          </span>
          <span className="text-sm font-semibold text-status-alert">Live alert feed</span>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="rounded-full px-2.5 py-1 font-mono text-[0.65rem] uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground"
        >
          Clear
        </button>
      </div>
      <div className="max-h-44 divide-y divide-status-alert/10 overflow-y-auto">
        {alerts.map((a, i) => {
          const exam = a.sessionId ? examTitleFor?.(a.sessionId) : undefined;
          return (
            <div
              key={`${a.ts}-${i}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm sm:px-5"
            >
              <span className={`status-pill border ${SEVERITY_COLORS[a.severity] ?? ""}`}>
                {a.severity}
              </span>
              <span className="font-medium">{a.type}</span>
              <span className="min-w-0 flex-1 basis-40 truncate text-muted-foreground">
                {a.message}
                {(a.user || exam) && (
                  <span className="ml-2 text-xs">
                    · {[a.user, exam].filter(Boolean).join(" · ")}
                  </span>
                )}
              </span>
              {a.sessionId && (
                <Link to={`/monitoring/${a.sessionId}`} className="section-link text-xs">
                  Inspect
                </Link>
              )}
              <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                {new Date(a.ts).toLocaleTimeString()}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
