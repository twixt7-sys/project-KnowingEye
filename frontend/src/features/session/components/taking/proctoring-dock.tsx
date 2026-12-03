import {
  Camera,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  CornerDownRight,
  CornerUpLeft,
  CornerUpRight,
  Loader2,
  PinIcon,
  ScanFace,
  UserCheck,
  Eye,
  PersonStanding,
  type AppIcon,
} from "@/shared/icons";

import type { FrameMetrics } from "@/core/config/api";
import type { MonitoringDockPosition } from "@/features/session/hooks/use-exam-taking";
import { MonitoringVideoOverlay } from "@/shared/components/monitoring/monitoring-video-overlay";
import type { useMonitoring } from "@/shared/hooks/use-monitoring";

const DETECTION_PARAMS: {
  metricKey: keyof FrameMetrics;
  flagKey: string;
  label: string;
  icon: AppIcon;
}[] = [
  { metricKey: "face_presence_pct", flagKey: "face_presence", label: "Face presence", icon: ScanFace },
  { metricKey: "identity_match_pct", flagKey: "identity", label: "Identity match", icon: UserCheck },
  { metricKey: "gaze_focus_pct", flagKey: "gaze_focus", label: "Head facing camera", icon: Eye },
  { metricKey: "posture_compliance_pct", flagKey: "posture", label: "Upper body visible", icon: PersonStanding },
];

const DOCK_POSITIONS: {
  id: MonitoringDockPosition;
  label: string;
  className: string;
  icon: typeof CornerDownRight;
}[] = [
  { id: "bottom-right", label: "Bottom right", className: "bottom-4 right-4", icon: CornerDownRight },
  { id: "bottom-left", label: "Bottom left", className: "bottom-4 left-4", icon: CornerDownLeft },
  { id: "top-right", label: "Top right", className: "top-36 right-4", icon: CornerUpRight },
  { id: "top-left", label: "Top left", className: "top-36 left-4", icon: CornerUpLeft },
  { id: "inline", label: "Below progress", className: "", icon: PinIcon },
];

interface ProctoringDockProps {
  monitoring: ReturnType<typeof useMonitoring>;
  webcamActive: boolean;
  feedOpen: boolean;
  onFeedOpenChange: (open: boolean) => void;
  dockPosition: MonitoringDockPosition;
  onDockPositionChange: (pos: MonitoringDockPosition) => void;
  enrolling: boolean;
  enrollMessage: string | null;
  onReEnroll: () => void;
}

export function ProctoringDock({
  monitoring,
  webcamActive,
  feedOpen,
  onFeedOpenChange,
  dockPosition,
  onDockPositionChange,
  enrolling,
  enrollMessage,
  onReEnroll,
}: ProctoringDockProps) {
  const dockLayout = DOCK_POSITIONS.find((p) => p.id === dockPosition) ?? DOCK_POSITIONS[0];
  const isInline = dockPosition === "inline";

  const ebiScore =
    monitoring.analysis?.exam_behavior_index_pct ??
    monitoring.analysis?.metrics?.exam_behavior_index_pct ??
    monitoring.analysis?.overall_compliance_pct ??
    null;

  return (
    <div
      className={
        isInline
          ? "w-full"
          : `fixed z-40 max-w-[calc(100vw-2rem)] ${dockLayout.className} ${
              feedOpen ? "w-[min(520px,calc(100vw-2rem))]" : "w-72"
            }`
      }
    >
      <div className="overflow-hidden rounded-2xl bg-card shadow-lg shadow-black/10 ring-1 ring-border/60">
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border/60">
          <button
            type="button"
            onClick={() => onFeedOpenChange(!feedOpen)}
            className="flex flex-1 items-center justify-between gap-2 py-1 hover:opacity-80 transition-opacity min-w-0"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Camera className="w-4 h-4 text-primary shrink-0" />
              <span className="font-semibold text-sm truncate">Monitoring feed</span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              <span
                className={`text-xs font-medium ${
                  ebiScore != null && ebiScore < 80
                    ? "text-status-alert"
                    : "text-muted-foreground"
                }`}
                title="Exam Behavior Index"
              >
                {ebiScore != null ? `EBI ${ebiScore.toFixed(0)}%` : "…"}
              </span>
              {feedOpen ? (
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              ) : (
                <ChevronUp className="w-4 h-4 text-muted-foreground" />
              )}
            </span>
          </button>
          <div className="flex items-center gap-0.5 shrink-0 border-l border-border pl-2">
            <button
              type="button"
              title="Re-capture identity reference"
              aria-label="Re-capture identity reference"
              disabled={enrolling}
              onClick={onReEnroll}
              className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
            >
              {enrolling ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ScanFace className="w-3.5 h-3.5" />
              )}
            </button>
            {DOCK_POSITIONS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                title={`Move panel: ${label}`}
                aria-label={`Move panel: ${label}`}
                onClick={() => onDockPositionChange(id)}
                className={`rounded-lg p-1.5 transition-colors ${
                  dockPosition === id
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>
        </div>

        {/* The <video> stays mounted for the whole exam: collapsing only hides the body. */}
        <div className={feedOpen ? "p-3" : "hidden"}>
            {enrollMessage && (
              <p className="mb-2 text-xs text-muted-foreground">{enrollMessage}</p>
            )}
            <div className="flex flex-row gap-3 items-stretch">
              <div className="w-[44%] min-w-[140px] shrink-0">
                <div className="relative aspect-[3/4] h-full min-h-[160px] overflow-hidden rounded-xl bg-black ring-1 ring-border/50">
                  <video
                    ref={monitoring.videoRef}
                    className="h-full w-full object-cover scale-x-[-1]"
                    autoPlay
                    muted
                    playsInline
                  />
                  <MonitoringVideoOverlay
                    videoRef={monitoring.videoRef}
                    analysis={monitoring.analysis}
                    showPostureGuide
                    guideSize="compact"
                    mirrored
                  />
                  {!webcamActive && (
                    <Camera className="absolute inset-0 m-auto w-10 h-10 text-muted-foreground" />
                  )}
                  <div
                    className={`absolute left-2 top-2 flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${
                      webcamActive
                        ? "bg-destructive text-destructive-foreground"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-primary-foreground animate-pulse motion-reduce:animate-none" />
                    {monitoring.status === "live"
                      ? "Live"
                      : monitoring.status === "fallback-rest"
                        ? "REST"
                        : monitoring.status}
                  </div>
                </div>
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  Detected parameters
                </p>
                <div className="space-y-2">
                  {DETECTION_PARAMS.map((param) => {
                    const metrics = monitoring.analysis?.metrics;
                    const raw = metrics ? metrics[param.metricKey] : null;
                    const value = typeof raw === "number" ? raw : null;
                    const flagged = metrics?.flagged_metrics?.includes(param.flagKey);
                    return (
                      <div key={param.metricKey}>
                        <div className="flex items-center justify-between text-xs mb-0.5 gap-2">
                          <span className="flex items-center gap-1 text-muted-foreground min-w-0 truncate">
                            <param.icon className="w-3 h-3 shrink-0" />
                            <span className="truncate">{param.label}</span>
                          </span>
                          <span
                            className={`font-medium shrink-0 ${
                              flagged
                                ? "text-status-alert"
                                : value === null
                                  ? "text-muted-foreground"
                                  : "text-foreground"
                            }`}
                          >
                            {value === null ? "n/a" : `${value.toFixed(0)}%`}
                          </span>
                        </div>
                        <div className="h-1 bg-muted rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-[width] duration-100 ease-out ${
                              flagged
                                ? "bg-status-alert"
                                : "bg-primary"
                            }`}
                            style={{ width: `${value ?? 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-[10px] text-primary">
                  <UserCheck className="w-3 h-3 shrink-0" />
                  Identity verified during setup
                </div>
              </div>
            </div>
        </div>
      </div>
    </div>
  );
}
