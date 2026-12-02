import { AlertTriangle, Camera, Loader2 } from "@/shared/icons";
import type { ClipboardEvent, DragEvent, MouseEvent, ReactNode } from "react";

import { ExamTimer } from "@/features/session/components/taking/exam-timer";
import { PreviewBanner } from "@/features/session/components/taking/preview-banner";
import { Button } from "@/shared/components/ui/button";

interface FocusShellProps {
  monitoringEnabled: boolean;
  disableCopyPaste: boolean;
  webcamActive: boolean;
  behaviorAlerts: string[];
  tabSwitchWarning?: string | null;
  timeRemaining: number;
  /** A proctor has paused the exam: the clock is stopped and submitting is disabled. */
  paused?: boolean;
  submitting: boolean;
  onSubmitClick: () => void;
  /** Examiner preview: no deterrents (examiners need to select and copy), a
   * "nothing is saved" banner, and "End preview" in place of Submit. */
  preview?: boolean;
  onExitPreview?: () => void;
  children: ReactNode;
}

/** Directive Area 04 ("Browser-side deterrents", P2): right-click, selection,
 * and copy are disabled on the exam chrome (question text, navigator) to
 * deter casually copying exam content out - but never on an actual form
 * field by default, since a student must still be able to select/cut/copy/
 * paste while editing their own short-answer or essay response. Exams with
 * `disable_copy_paste` set additionally block copy, cut, paste, and drag-drop
 * inside form fields so answers must be typed, not pasted in; typing and
 * selecting text in a field still work. These are
 * deterrents, not security: a determined user can still bypass them (browser
 * devtools, a second device) - see the disclaimer in docs/documentation/
 * chapter2/03-system-design.html, "Browser-side deterrents." */
function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable;
}

export function FocusShell({
  monitoringEnabled,
  disableCopyPaste,
  webcamActive,
  behaviorAlerts,
  tabSwitchWarning,
  timeRemaining,
  paused = false,
  submitting,
  onSubmitClick,
  preview = false,
  onExitPreview,
  children,
}: FocusShellProps) {
  const guard = <T extends MouseEvent | ClipboardEvent>(e: T) => {
    if (!isEditableTarget(e.target)) e.preventDefault();
  };
  // Copy/cut are always blocked outside fields; with disableCopyPaste they're
  // blocked inside fields too, and paste/drop are blocked everywhere.
  const guardCopyCut = (e: ClipboardEvent) => {
    if (disableCopyPaste || !isEditableTarget(e.target)) e.preventDefault();
  };
  const blockPaste = (e: ClipboardEvent | DragEvent) => {
    if (disableCopyPaste) e.preventDefault();
  };

  return (
    <div
      className={
        preview
          ? "min-h-screen bg-background"
          : "min-h-screen bg-background select-none [&_input]:select-text [&_textarea]:select-text"
      }
      onContextMenu={preview ? undefined : guard}
      onCopy={preview ? undefined : guardCopyCut}
      onCut={preview ? undefined : guardCopyCut}
      onPaste={preview ? undefined : blockPaste}
      onDrop={preview ? undefined : blockPaste}
    >
      <div className="sticky top-0 z-50 border-b border-border bg-card shadow-sm">
        {preview && <PreviewBanner onExit={onExitPreview} />}
        <div className="container mx-auto px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
              {monitoringEnabled && (
                <div
                  className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 ring-1 ${
                    webcamActive
                      ? "bg-status-safe/10 text-status-safe ring-status-safe/25"
                      : "bg-destructive/10 text-destructive ring-destructive/25"
                  }`}
                >
                  <Camera className="h-4 w-4" />
                  <span className="text-sm font-medium">
                    {webcamActive ? "Monitoring Active" : "Camera Offline"}
                  </span>
                </div>
              )}
              {monitoringEnabled && behaviorAlerts.length > 0 && (
                <div className="flex items-center gap-2 rounded-full bg-status-watch/10 px-3.5 py-1.5 text-status-watch ring-1 ring-status-watch/25">
                  <AlertTriangle className="h-4 w-4" />
                  <span className="text-sm font-medium">
                    {behaviorAlerts[behaviorAlerts.length - 1]}
                  </span>
                </div>
              )}
              {tabSwitchWarning && (
                <div className="flex items-center gap-2 rounded-full bg-status-alert/10 px-3.5 py-1.5 text-status-alert ring-1 ring-status-alert/25">
                  <AlertTriangle className="h-4 w-4" />
                  <span className="text-sm font-medium">{tabSwitchWarning}</span>
                </div>
              )}
            </div>

            <div className="ml-auto flex items-center gap-3">
              <ExamTimer seconds={timeRemaining} paused={paused} />
              <Button
                type="button"
                onClick={onSubmitClick}
                disabled={submitting || paused}
                className="h-10 px-6 active:scale-100"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : preview ? (
                  "End preview"
                ) : (
                  "Submit Exam"
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {children}
    </div>
  );
}
