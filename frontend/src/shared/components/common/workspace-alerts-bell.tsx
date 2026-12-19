import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { Bell, Loader2 } from "@/shared/icons";
import { ApiError, apiClient, formatApiError, type AlertRow } from "../../../core/config/api";
import { cn } from "../ui/utils";

const SEVERITY_DOT: Record<string, string> = {
  high: "bg-status-alert",
  medium: "bg-status-watch",
  low: "bg-secondary",
};

// Sessions a proctor can still watch (what the monitoring grid lists).
const LIVE_SESSION_STATUSES = ["in_progress", "paused"];

/**
 * Whether the alert's live session can still be opened: the session exists,
 * is still running or paused, and the alert is still unresolved. Only a 404
 * counts as "gone"; any other failure is thrown so the caller keeps the alert.
 */
async function isAlertTargetAvailable(alert: AlertRow): Promise<boolean> {
  try {
    const report = await apiClient.getSessionReport(alert.session);
    if (!LIVE_SESSION_STATUSES.includes(report.session?.status)) return false;
    const current = report.alerts.find((a) => a.id === alert.id);
    return Boolean(current && !current.resolved);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return false;
    throw e;
  }
}

export function WorkspaceAlertsBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  // Alerts removed from this view. Read when a poll resolves (not when it starts), so a
  // request in flight during a removal cannot bring the row back.
  const dismissedRef = useRef(new Set<string>());
  // Refreshes can resolve out of order (mount, open and the 30 s poll overlap). Only a
  // response newer than the last one applied may change the list or the suppression set.
  const requestSeqRef = useRef(0);
  const appliedSeqRef = useRef(0);

  const load = async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const rows = await apiClient.listAlerts({ resolved: false });
      if (seq < appliedSeqRef.current) return;
      appliedSeqRef.current = seq;
      const serverIds = new Set(rows.map((r) => r.id));
      // The server no longer returns it: nothing left to suppress.
      for (const id of dismissedRef.current) {
        if (!serverIds.has(id)) dismissedRef.current.delete(id);
      }
      setAlerts(rows.filter((r) => !dismissedRef.current.has(r.id)).slice(0, 12));
    } catch {
      /* silent - bell is non-blocking */
    } finally {
      // An older refresh settling must not hide the spinner while a newer one is pending.
      if (seq === requestSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const id = window.setInterval(load, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const count = alerts.length;

  // Resolves exactly the alerts listed in the panel (never a blanket resolve-all, which would
  // also resolve alerts beyond the 12-row cap that the proctor has not seen).
  const clearAll = async () => {
    if (clearing || checkingId || alerts.length === 0) return;
    const targets = alerts;
    setClearing(true);
    try {
      const results = await Promise.allSettled(targets.map((a) => apiClient.resolveAlert(a.id)));
      const clearedIds = new Set<string>();
      let firstError: unknown;
      results.forEach((result, i) => {
        // A 404 means the alert is already gone, which is what clearing wanted.
        if (
          result.status === "fulfilled" ||
          (result.reason instanceof ApiError && result.reason.status === 404)
        ) {
          clearedIds.add(targets[i].id);
        } else {
          firstError ??= result.reason;
        }
      });
      for (const id of clearedIds) dismissedRef.current.add(id);
      setAlerts((prev) => prev.filter((a) => !clearedIds.has(a.id)));
      const failed = targets.length - clearedIds.size;
      if (failed === 0) {
        toast.success(`Cleared ${clearedIds.size} ${clearedIds.size === 1 ? "alert" : "alerts"}`);
      } else {
        toast.error(
          `Couldn't clear ${failed} of ${targets.length} alerts: ${formatApiError(firstError)}`,
        );
      }
    } finally {
      setClearing(false);
    }
  };

  const openAlert = async (alert: AlertRow) => {
    if (checkingId || clearing) return;
    const who = alert.session_user ?? "Examinee";
    setCheckingId(alert.id);
    let available: boolean;
    try {
      available = await isAlertTargetAvailable(alert);
    } catch (e) {
      toast.error(`Couldn't open ${who}'s session: ${formatApiError(e)}`);
      return;
    } finally {
      setCheckingId(null);
    }
    if (!available) {
      dismissedRef.current.add(alert.id);
      setAlerts((prev) => prev.filter((a) => a.id !== alert.id));
      toast.info(`Alert removed: ${who} is no longer available`);
      return;
    }
    setOpen(false);
    navigate(`/monitoring/${alert.session}`);
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-form-field text-foreground transition-colors hover:bg-form-field-hover"
        aria-label={`Notifications${count ? `, ${count} unresolved` : ""}`}
        aria-expanded={open}
      >
        <Bell className="h-4 w-4" />
        {count > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(100vw-2rem,22rem)] overflow-hidden rounded-xl border border-border bg-popover shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold">Alerts</p>
            <div className="flex items-center gap-3">
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
              {count > 0 && (
                <button
                  type="button"
                  onClick={() => void clearAll()}
                  disabled={clearing || checkingId !== null}
                  aria-busy={clearing}
                  aria-label={`Clear all ${count} ${count === 1 ? "alert" : "alerts"}`}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-60"
                >
                  {clearing && <Loader2 className="h-3 w-3 animate-spin" />}
                  Clear all
                </button>
              )}
            </div>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-border">
            {alerts.length === 0 && !loading && (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                No unresolved alerts.
              </p>
            )}
            {alerts.map((alert) => (
              <button
                key={alert.id}
                type="button"
                onClick={() => void openAlert(alert)}
                disabled={checkingId !== null || clearing}
                aria-busy={checkingId === alert.id}
                aria-label={`${alert.session_user ?? "Examinee"}, ${alert.alert_type}${
                  alert.exam_title ? `, ${alert.exam_title}` : ""
                }. Open live session`}
                className="block w-full px-4 py-3 text-left hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-wait disabled:opacity-70"
              >
                <span className="flex items-start gap-2">
                  <span
                    className={cn(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                      SEVERITY_DOT[alert.severity] ?? "bg-muted-foreground"
                    )}
                  />
                  <span className="block min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {alert.session_user ?? "Examinee"}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {alert.exam_title}
                    </span>
                    <span className="block text-xs">{alert.alert_type}</span>
                  </span>
                  {checkingId === alert.id && (
                    <Loader2 className="mt-1 h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
                  )}
                </span>
              </button>
            ))}
          </div>
          <div className="border-t border-border p-2">
            <Link
              to="/monitoring"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-center text-sm font-medium text-primary hover:bg-accent"
            >
              Open monitoring
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
