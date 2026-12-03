import { cn } from "../ui/utils";
import { AppBackground } from "./app-background";
import { CampusPhoto, LogoWatermarks } from "./campus-backdrop";
import { TileBackdrop } from "./tile-backdrop";

type SchoolBackgroundProps = {
  /** Public/auth pages vs signed-in workspaces (workspaces get a stronger veil). */
  variant?: "public" | "workspace";
  /** Kept for call-site compatibility; every layer is viewport-fixed. */
  fixed?: boolean;
  /** Kept for call-site compatibility; the campus photo now shows everywhere. */
  campus?: boolean;
  className?: string;
};

/**
 * Page backdrop, bottom to top (all `fixed inset-0 z-0`, non-interactive,
 * hidden from assistive tech and from print):
 *   1. the theme's page layer (`.app-page-background`, the user's Settings pick)
 *   2. the campus photo, in colour
 *   3. a flat veil in the page background colour (the same theme layer at
 *      reduced opacity, so a chosen pattern still reads through)
 *   4. three big faded logo watermarks (LCC, WCC, Knowing Eye)
 *   5. a grid of rounded tiles that light up under the pointer
 * Only mounted by layouts that use it; the exam-taking focus and preview
 * layouts never render it. No gradients anywhere in this stack.
 */
export function SchoolBackground({ variant = "public", className }: SchoolBackgroundProps) {
  return (
    <div
      aria-hidden
      data-backdrop={variant}
      className={cn("ke-backdrop contents print:hidden", className)}
    >
      <AppBackground />
      <CampusPhoto />
      <AppBackground className="ke-backdrop__veil" />
      <LogoWatermarks />
      <TileBackdrop />
    </div>
  );
}
