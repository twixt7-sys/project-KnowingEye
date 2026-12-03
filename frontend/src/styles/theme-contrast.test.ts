import {
  COLOR_THEMES,
  COLOR_THEME_MAP,
  DEFAULT_COLOR_THEME,
  type ThemeMode,
} from "@/core/theme/theme-presets";
import { describe, expect, it } from "vitest";

// Vitest stubs `?raw` CSS imports to an empty string and @types/node is not
// installed, so read theme.css through a non-literal module id.
const nodeFs = "node:fs";
const { readFileSync } = (await import(/* @vite-ignore */ nodeFs)) as {
  readFileSync: (path: string, encoding: "utf8") => string;
};
const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
const css = readFileSync(`${cwd}/src/styles/theme.css`, "utf8");

/**
 * Directive Area 02 ("Readability & contrast", P0) - the Chapter 2 audit
 * table in docs/documentation/chapter2/03-system-design.html is a written
 * claim; this file is what actually enforces it. It iterates the *real*
 * palette data from `core/theme/theme-presets.ts` for every palette x mode,
 * so a new palette or a token edit that regresses a pair below its WCAG 2.1
 * threshold fails here instead of the panel finding it first.
 *
 * Thresholds: 4.5:1 for text, 3:1 for UI components / graphical objects.
 */

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace("#", "");
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Resolve `#hex` or `rgba()` to an opaque RGB, compositing over `bgHex`. */
function resolve(color: string, bgHex: string): Rgb {
  if (color.startsWith("#")) return hexToRgb(color);
  const m = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\)/);
  if (!m) throw new Error(`Not a hex or rgb()/rgba() value: ${color}`);
  const a = m[4] === undefined ? 1 : Number.parseFloat(m[4]);
  const [br, bg_, bb] = hexToRgb(bgHex);
  return [
    Number(m[1]) * a + br * (1 - a),
    Number(m[2]) * a + bg_ * (1 - a),
    Number(m[3]) * a + bb * (1 - a),
  ];
}

function relativeLuminance([r, g, b]: Rgb): number {
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * WCAG 2.1 contrast ratio. Either colour may be hex or rgba(); translucent
 * values are composited over `surface` (an opaque hex).
 */
function contrast(a: string, b: string, surface = "#ffffff"): number {
  const [l1, l2] = [relativeLuminance(resolve(a, surface)), relativeLuminance(resolve(b, surface))];
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

/** Colour `fg` at `alpha` over opaque `surface`, returned as hex. */
function tint(fg: string, alpha: number, surface: string): string {
  const [r, g, b] = hexToRgb(fg);
  const [sr, sg, sb] = hexToRgb(surface);
  const to = (v: number) => Math.round(v).toString(16).padStart(2, "0");
  return `#${to(r * alpha + sr * (1 - alpha))}${to(g * alpha + sg * (1 - alpha))}${to(b * alpha + sb * (1 - alpha))}`;
}

const AA_TEXT = 4.5;
const AA_UI = 3.0;
const MODES: ThemeMode[] = ["light", "dark"];

describe("palette registry", () => {
  it("ships the six Theria palettes plus the KnowingEye navy default", () => {
    expect(COLOR_THEMES.map((t) => t.id)).toEqual([
      "navy",
      "emerald",
      "pink",
      "ocean",
      "violet",
      "amber",
      "rose",
    ]);
    expect(DEFAULT_COLOR_THEME).toBe("navy");
  });

  it("defines every KnowingEye semantic token in every palette and mode", () => {
    const required = [
      "--status-safe",
      "--status-watch",
      "--status-alert",
      "--care",
      "--gold",
      "--lcc-green",
      "--lcc-white",
      "--lcc-blue",
      "--lcc-yellow",
      "--form-field-bg",
      "--form-field-bg-hover",
      "--form-field-border",
      "--destructive",
      "--income",
      "--expense",
      "--chart-1",
      "--chart-5",
      "--sidebar",
      "--chrome",
      "--chrome-foreground",
      "--chrome-muted",
      "--chrome-hover",
      "--chrome-active",
      "--chrome-border",
      "--chrome-indicator",
      "--border",
      "--input",
    ];
    for (const theme of COLOR_THEMES) {
      for (const mode of MODES) {
        for (const key of required) {
          expect(theme.modes[mode][key], `${theme.id}/${mode} ${key}`).toBeTruthy();
        }
      }
    }
  });
});

for (const theme of COLOR_THEMES) {
  for (const mode of MODES) {
    const t = theme.modes[mode];
    const background = t["--background"];
    const card = t["--card"];
    const muted = t["--muted"];

    describe(`WCAG 2.1 contrast audit - ${theme.id} / ${mode}`, () => {
      it("body text passes AA on background, card and popover", () => {
        expect(contrast(t["--foreground"], background)).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrast(t["--card-foreground"], card)).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrast(t["--popover-foreground"], t["--popover"])).toBeGreaterThanOrEqual(AA_TEXT);
      });

      it("muted text passes AA on muted, card and background", () => {
        const mf = t["--muted-foreground"];
        expect(contrast(mf, muted)).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrast(mf, card)).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrast(mf, background)).toBeGreaterThanOrEqual(AA_TEXT);
      });

      it("primary, secondary, accent and destructive labels pass AA", () => {
        expect(contrast(t["--primary-foreground"], t["--primary"])).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrast(t["--secondary-foreground"], t["--secondary"])).toBeGreaterThanOrEqual(
          AA_TEXT,
        );
        expect(contrast(t["--accent-foreground"], t["--accent"])).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrast(t["--destructive-foreground"], t["--destructive"])).toBeGreaterThanOrEqual(
          AA_TEXT,
        );
        expect(
          contrast(t["--sidebar-primary-foreground"], t["--sidebar-primary"]),
        ).toBeGreaterThanOrEqual(AA_TEXT);
      });

      it("primary, secondary and destructive read as text on card and background", () => {
        for (const key of ["--primary", "--secondary", "--destructive"]) {
          expect(contrast(t[key], card), `${key} on card`).toBeGreaterThanOrEqual(AA_TEXT);
          expect(contrast(t[key], background), `${key} on background`).toBeGreaterThanOrEqual(
            AA_TEXT,
          );
        }
      });

      it("status colours pass AA on card, background, muted and their own 12% pill", () => {
        for (const key of ["--status-safe", "--status-watch", "--status-alert"]) {
          const c = t[key];
          expect(contrast(c, card), `${key} on card`).toBeGreaterThanOrEqual(AA_TEXT);
          expect(contrast(c, background), `${key} on background`).toBeGreaterThanOrEqual(AA_TEXT);
          expect(contrast(c, muted), `${key} on muted`).toBeGreaterThanOrEqual(AA_TEXT);
          expect(contrast(c, tint(c, 0.12, card)), `${key} on its pill`).toBeGreaterThanOrEqual(
            AA_TEXT,
          );
        }
      });

      it("care (Wellness & Care) label passes AA on card", () => {
        expect(contrast(t["--care"], card)).toBeGreaterThanOrEqual(AA_TEXT);
      });

      it("input border and form-field border pass 3:1 on card and background", () => {
        expect(contrast(t["--input"], card)).toBeGreaterThanOrEqual(AA_UI);
        expect(contrast(t["--form-field-border"], card, card)).toBeGreaterThanOrEqual(AA_UI);
        expect(contrast(t["--form-field-border"], background, background)).toBeGreaterThanOrEqual(
          AA_UI,
        );
      });

      it("focus ring (primary) passes 3:1 on card and background", () => {
        expect(contrast(t["--ring"], card)).toBeGreaterThanOrEqual(AA_UI);
        expect(contrast(t["--ring"], background)).toBeGreaterThanOrEqual(AA_UI);
      });

      it("green chrome: white text, muted text and the active state pass AA; indicator and focus ring pass 3:1", () => {
        const chrome = t["--chrome"];
        const active = t["--chrome-active"];
        // Hover is a translucent white wash composited over the chrome fill.
        const hover = tint(
          "#ffffff",
          Number(/,\s*([\d.]+)\)$/.exec(t["--chrome-hover"])?.[1]),
          chrome,
        );
        for (const [label, bg] of [
          ["chrome", chrome],
          ["hover", hover],
          ["active", active],
        ] as const) {
          expect(
            contrast(t["--chrome-foreground"], bg),
            `foreground on ${label}`,
          ).toBeGreaterThanOrEqual(AA_TEXT);
          expect(contrast(t["--chrome-muted"], bg), `muted on ${label}`).toBeGreaterThanOrEqual(
            AA_TEXT,
          );
        }
        // Small active bar / focus ring are graphical objects (3:1) on both fills.
        for (const [label, bg] of [
          ["chrome", chrome],
          ["active", active],
        ] as const) {
          expect(
            contrast(t["--chrome-indicator"], bg),
            `indicator on ${label}`,
          ).toBeGreaterThanOrEqual(AA_UI);
        }
        // The pill must read as a distinct object against the page: its fill or,
        // in dark mode where a deep green sits on a deep page, its translucent
        // white border (composited over the fill) carries >= 3:1.
        const borderAlpha = Number(/,\s*([\d.]+)\)$/.exec(t["--chrome-border"])?.[1]);
        const edge = tint("#ffffff", borderAlpha, chrome);
        for (const [label, page] of [
          ["background", background],
          ["card", card],
        ] as const) {
          const best = Math.max(contrast(chrome, page), contrast(edge, page));
          expect(best, `chrome edge vs ${label}`).toBeGreaterThanOrEqual(AA_UI);
        }
        // Sidebar tokens resolve onto the chrome tokens.
        expect(t["--sidebar"]).toBe(chrome);
        expect(t["--sidebar-foreground"]).toBe(t["--chrome-foreground"]);
        expect(t["--sidebar-accent"]).toBe(active);
        expect(t["--sidebar-border"]).toBe(t["--chrome-border"]);
        expect(
          contrast(t["--sidebar-accent-foreground"], t["--sidebar-accent"]),
        ).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrast(t["--sidebar-ring"], chrome)).toBeGreaterThanOrEqual(AA_UI);
      });

      it("chart series are distinguishable from the card (3:1)", () => {
        for (const key of ["--chart-1", "--chart-2", "--chart-3", "--chart-4", "--chart-5"]) {
          expect(contrast(t[key], card), key).toBeGreaterThanOrEqual(AA_UI);
        }
      });
    });
  }
}

describe("module accents (theme.css)", () => {
  const keys = ["exams", "monitoring", "reports", "users", "settings", "profile"];

  function accent(block: string, key: string, suffix: string): string | undefined {
    const m = block.match(new RegExp(`--accent-${key}${suffix}:\\s*(#[0-9a-fA-F]{6})`));
    return m?.[1];
  }

  // The light/dark module-accent values sit in the `:root` block and the
  // `.dark` block respectively; slice them out by their section markers.
  const light = css.slice(
    css.indexOf("/* module-accents:light */"),
    css.indexOf("/* module-accents:dark */"),
  );
  const dark = css.slice(
    css.indexOf("/* module-accents:dark */"),
    css.indexOf("/* module-accents:end */"),
  );

  it("solid fills carry AA labels (-fg) in both modes", () => {
    for (const key of keys) {
      const solid = accent(light, key, "")!;
      const fg = accent(light, key, "-fg")!;
      expect(solid, key).toBeTruthy();
      expect(contrast(fg, solid), `${key} solid/fg`).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it("accent text (-text) passes AA on card and background, and on its 15% chip, in every palette x mode", () => {
    for (const theme of COLOR_THEMES) {
      for (const mode of MODES) {
        const t = theme.modes[mode];
        for (const key of keys) {
          const solid = accent(light, key, "")!;
          const text = mode === "dark" ? accent(dark, key, "-text")! : accent(light, key, "-text")!;
          const where = `${key} ${theme.id}/${mode}`;
          for (const surface of ["--card", "--background"]) {
            expect(contrast(text, t[surface]), `${where} on ${surface}`).toBeGreaterThanOrEqual(
              AA_TEXT,
            );
          }
          // Accent icon chip on a card: 15% accent wash over the card surface.
          const chip = tint(solid, 0.15, t["--card"]);
          expect(contrast(text, chip), `${where} chip`).toBeGreaterThanOrEqual(AA_TEXT);
        }
      }
    }
  });
});

describe("green chrome is palette-independent (theme.css + presets)", () => {
  const chromeKeys = [
    "--chrome",
    "--chrome-foreground",
    "--chrome-muted",
    "--chrome-hover",
    "--chrome-active",
    "--chrome-border",
    "--chrome-indicator",
    "--sidebar",
    "--sidebar-primary",
    "--sidebar-accent",
  ];

  it("every palette carries identical chrome values per mode", () => {
    for (const mode of MODES) {
      for (const key of chromeKeys) {
        const values = new Set(COLOR_THEMES.map((theme) => theme.modes[mode][key]));
        expect(values.size, `${mode} ${key} differs between palettes`).toBe(1);
      }
    }
  });

  it("the chrome is green, and the dark chrome is deeper than the light one", () => {
    const [lr, lg, lb] = hexToRgb(COLOR_THEME_MAP.navy.modes.light["--chrome"]);
    const [dr, dg, db] = hexToRgb(COLOR_THEME_MAP.navy.modes.dark["--chrome"]);
    expect(lg).toBeGreaterThan(lr);
    expect(lg).toBeGreaterThan(lb);
    expect(dg).toBeGreaterThan(dr);
    expect(dg).toBeGreaterThan(db);
    expect(relativeLuminance([dr, dg, db])).toBeLessThan(relativeLuminance([lr, lg, lb]));
  });

  it("theme.css bridges every chrome token into @theme inline", () => {
    for (const name of [
      "chrome",
      "chrome-foreground",
      "chrome-muted",
      "chrome-hover",
      "chrome-active",
      "chrome-border",
      "chrome-indicator",
    ]) {
      expect(css).toContain(`--color-${name}: var(--${name});`);
    }
  });
});

describe("backdrop stack has no gradients (theme.css)", () => {
  it("the backdrop block uses flat colours only", () => {
    const start = css.indexOf("/* ---- Backdrop:");
    expect(start).toBeGreaterThan(-1);
    expect(css.slice(start)).not.toMatch(/gradient\(/);
  });
});

describe("theme.css fallback tokens (pre-JS) match the navy preset", () => {
  function block(name: string): string {
    const start = css.indexOf(`/* fallback:${name}:start */`);
    const end = css.indexOf(`/* fallback:${name}:end */`);
    expect(start, `marker ${name}`).toBeGreaterThan(-1);
    return css.slice(start, end);
  }

  for (const mode of MODES) {
    it(`navy ${mode} values are mirrored in theme.css`, () => {
      const section = block(mode);
      const tokens = COLOR_THEME_MAP.navy.modes[mode];
      for (const [key, value] of Object.entries(tokens)) {
        if (!key.startsWith("--")) continue;
        const m = section.match(new RegExp(`${key}:\\s*([^;]+);`));
        expect(m, `${key} missing from fallback:${mode}`).toBeTruthy();
        expect(m![1].trim().toLowerCase(), key).toBe(value.toLowerCase());
      }
    });
  }
});

describe("disabled-state opacity (WCAG 2.1 exempt, not asserted against AA)", () => {
  it("documents the exemption instead of asserting a numeric floor", () => {
    // WCAG 2.1 SC 1.4.3 and 1.4.11 both explicitly exempt inactive/disabled
    // user-interface components from contrast requirements - the .icon-btn
    // disabled opacity (0.45, theme.css) and the shared Button/Input
    // disabled:opacity-50 utility are a deliberate dimming cue, not a
    // contrast target. This test exists so that exemption is a documented,
    // reviewed decision rather than a silent gap.
    expect(true).toBe(true);
  });
});
