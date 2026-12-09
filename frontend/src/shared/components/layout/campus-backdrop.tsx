import { useEffect, useRef, useState } from "react";
import { brand } from "../../../core/config/brand";
import { cn } from "../ui/utils";

/**
 * Full-viewport campus photo, in colour. It fades in once decoded so the page
 * never flashes an unstyled frame: until then the theme layer beneath shows
 * through. The ~9 MB file loads at low priority and decodes off the main thread.
 */
export function CampusPhoto() {
  const ref = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth > 0) setLoaded(true);
  }, []);

  return (
    <img
      ref={ref}
      src={brand.schoolCampusImage}
      alt=""
      aria-hidden
      width={1500}
      height={1500}
      decoding="async"
      draggable={false}
      onLoad={() => setLoaded(true)}
      data-backdrop-layer="photo"
      className={cn(
        "ke-backdrop__photo pointer-events-none fixed inset-0 z-0 h-full w-full select-none object-cover transition-opacity duration-700 motion-reduce:transition-none",
        loaded ? "opacity-100" : "opacity-0",
      )}
      {...{ fetchpriority: "low" }}
    />
  );
}

const MARKS = [
  { key: "lcc", src: brand.institutionLogoLite, width: 640, height: 640 },
  { key: "wcc", src: brand.departmentLogoLite, width: 640, height: 635 },
  { key: "eye", src: brand.appLogo, width: 100, height: 100 },
] as const;

/**
 * Three very large, faded logo watermarks (LCC, WCC, Knowing Eye), each
 * bleeding off a different edge so they read as one composition. Placement,
 * size and opacity live in theme.css (`.ke-mark*`); they never sit under the
 * centre of the reading column. Flat, no gradients, optional very slow drift.
 */
export function LogoWatermarks() {
  return (
    <div
      aria-hidden
      data-backdrop-layer="marks"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {MARKS.map((mark) => (
        <img
          key={mark.key}
          src={mark.src}
          alt=""
          aria-hidden
          width={mark.width}
          height={mark.height}
          decoding="async"
          draggable={false}
          className={`ke-mark ke-mark--${mark.key}`}
          {...{ fetchpriority: "low" }}
        />
      ))}
    </div>
  );
}
