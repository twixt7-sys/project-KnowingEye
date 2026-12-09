/**
 * ============================================================================
 *  BRANDING CONFIG  ·  change your logos and names here
 * ============================================================================
 *
 *  This is the single place to update the application's identity. Drop your
 *  image files into `frontend/public/branding/` and point the paths below at
 *  them, or keep the bundled SVG placeholders.
 *
 *  HOW TO CHANGE THE LOGOS
 *  -----------------------
 *  1. App / product mark (the small "eye" used in the header, footer, login):
 *       - Replace `frontend/public/branding/app-logo.svg`
 *         (or add app-logo.png and update `appLogo` below), OR
 *       - Set `useImageAppLogo: false` to fall back to the inline vector mark
 *         in `shared/components/layout/logo.tsx`.
 *
 *  2. Institution / school logo (shown next to the app mark on login + footer):
 *       - Replace `frontend/public/branding/institution-logo.svg`
 *         (or add institution-logo.png and update `institutionLogo` below).
 *
 *  3. Campus / school background (home page + signed-in workspace):
 *       - Replace `frontend/public/branding/school-campus.webp` with your photo
 *         (or another file, then update `schoolCampusImage`).
 *       - It is drawn full-screen under a veil, so keep it small: about 1600 px
 *         on the long edge as WebP/JPEG, well under 300 KB. Never wrap a large
 *         photo in an SVG: the browser must decode the full-size bitmap.
 *
 *  Paths are resolved from the web root, so a file at
 *  `frontend/public/branding/app-logo.svg` is referenced as
 *  `/branding/app-logo.svg`.
 */

export const brand = {
  /** Product name shown across the app. */
  appName: "Knowing Eye",
  /** Short tagline used under the product name. */
  tagline: "Web-Based Examination Platform",
  /** Institution that owns the deployment. */
  institutionName: "Legacy College of Compostela",
  /** Department operating the platform (a unit under the institution). */
  institutionUnit: "Wellness and Care Center",
  departmentName: "Wellness and Care Center",

  /** App / product mark. */
  appLogo: "/branding/app-logo.svg",
  /** Set false to use the built-in vector mark instead of the image above. */
  useImageAppLogo: false,

  /**
   * Institution / school logo (full-fidelity vector). Used where quality matters
   * more than weight, e.g. the PDF export. The on-screen UI uses the `...Lite`
   * raster below, because this file is ~2 MB.
   */
  institutionLogo: "/branding/institution-logo.svg",

  /** Department (Wellness and Care Center) logo (full-fidelity vector, ~0.5 MB). */
  departmentLogo: "/branding/department-logo.svg",

  /** 640 px WebP of the institution logo for on-screen use (~100 KB). */
  institutionLogoLite: "/branding/institution-logo-lite.webp",

  /** 640 px WebP of the department logo for on-screen use (~45 KB). */
  departmentLogoLite: "/branding/department-logo-lite.webp",

  /**
   * Full-page campus background (home + workspace).
   * Swap the file under `frontend/public/branding/` and point here.
   */
  schoolCampusImage: "/branding/school-campus.webp",
} as const;

export type Brand = typeof brand;
