import { brand } from "../../../core/config/brand";
import { AppBackground } from "./app-background";

type SchoolBackgroundProps = {
  /** Kept for call-site compatibility; both variants use the static page layer. */
  variant?: "public" | "workspace";
  /** Kept for call-site compatibility; the page layer is always viewport-fixed. */
  fixed?: boolean;
  /** Faint campus photo above the page layer (public landing only). */
  campus?: boolean;
  className?: string;
};

/**
 * Page backdrop: the static `.app-page-background` layer, optionally with the
 * campus photo (`brand.schoolCampusImage`) at very low opacity. Nothing here
 * animates.
 */
export function SchoolBackground({
  variant = "public",
  campus = false,
  className,
}: SchoolBackgroundProps) {
  const showCampus = campus && variant === "public";

  return (
    <>
      <AppBackground className={className} />
      {showCampus && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center bg-no-repeat opacity-[0.1] grayscale dark:opacity-[0.07]"
          style={{ backgroundImage: `url(${brand.schoolCampusImage})` }}
        />
      )}
    </>
  );
}
