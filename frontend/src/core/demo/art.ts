/**
 * Generated artwork: animated silhouette frames for the simulated camera and
 * proctor tiles, plus the diagrams used as question attachments. Nothing here
 * is a photo of a real person.
 */

/** A valid 64x48 JPEG, used when a canvas is not available to render one. */
export const FALLBACK_JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAwAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDBooorYzCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA//Z";

export interface HeadPose {
  /** Head centre as a fraction of the frame. */
  cx: number;
  cy: number;
  /** 1 = nominal size. */
  scale: number;
  /** Radians of head tilt. */
  tilt: number;
}

/** Slow, smooth head movement. The same function drives the camera, the boxes and the tiles. */
export function headPose(tMs: number, seed = 0): HeadPose {
  const t = tMs / 1000 + seed * 3.7;
  return {
    cx: 0.5 + 0.045 * Math.sin(t / 2.6) + 0.015 * Math.sin(t * 1.1 + seed),
    cy: 0.41 + 0.02 * Math.sin(t / 3.1 + 1) + 0.008 * Math.sin(t * 0.9),
    scale: 1 + 0.04 * Math.sin(t / 4.3 + seed),
    tilt: 0.05 * Math.sin(t / 2.2 + 0.5),
  };
}

/** Face box [x, y, width, height] normalised to the frame, matching the silhouette's head. */
export function faceBox(pose: HeadPose): [number, number, number, number] {
  const rx = 0.105 * pose.scale;
  const ry = 0.15 * pose.scale;
  return [Math.max(0, pose.cx - rx * 1.05), Math.max(0, pose.cy - ry * 1.1), rx * 2.1, ry * 2.2];
}

export interface Palette {
  from: string;
  to: string;
  body: string;
  accent: string;
}

const PALETTES: Palette[] = [
  { from: "#1f3a5f", to: "#0f1f38", body: "#9fb4d0", accent: "#5b8def" },
  { from: "#2f4858", to: "#16262f", body: "#a9c4cc", accent: "#33a0b5" },
  { from: "#3b3561", to: "#1c1935", body: "#b5aee0", accent: "#8a7cf0" },
  { from: "#2d4a3e", to: "#14241d", body: "#a8cdbb", accent: "#3fb98a" },
  { from: "#5a3a3a", to: "#2b1a1a", body: "#d7b4ae", accent: "#e0766b" },
  { from: "#4a4030", to: "#241f15", body: "#d3c4a0", accent: "#d9a441" },
];

export function paletteFor(seed: number): Palette {
  return PALETTES[Math.abs(Math.floor(seed)) % PALETTES.length] as Palette;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0] as string;
  const last = parts.length > 1 ? (parts[parts.length - 1] as string) : "";
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export interface SilhouetteSvgOptions {
  width?: number;
  height?: number;
  tMs: number;
  seed: number;
  initials: string;
  /** Dim the picture (paused sessions). */
  dim?: boolean;
}

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** A tiny SVG frame (data URL) of the moving silhouette with the examinee's initials. */
export function silhouetteSvgDataUrl(options: SilhouetteSvgOptions): string {
  const w = options.width ?? 320;
  const h = options.height ?? 240;
  const pose = headPose(options.tMs, options.seed);
  const p = paletteFor(options.seed);
  const cx = pose.cx * w;
  const cy = pose.cy * h;
  const rx = 0.105 * pose.scale * w;
  const ry = 0.15 * pose.scale * h;
  const shoulderRx = 0.3 * pose.scale * w;
  const shoulderCy = cy + ry * 1.9 + shoulderRx * 0.55;
  const tilt = (pose.tilt * 180) / Math.PI;
  const opacity = options.dim ? 0.45 : 1;
  const f = (n: number) => n.toFixed(1);
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.from}"/><stop offset="1" stop-color="${p.to}"/></linearGradient></defs>`,
    `<rect width="${w}" height="${h}" fill="url(#g)"/>`,
    `<g opacity="${opacity}">`,
    `<ellipse cx="${f(cx)}" cy="${f(shoulderCy)}" rx="${f(shoulderRx)}" ry="${f(shoulderRx * 0.62)}" fill="${p.body}" fill-opacity="0.82"/>`,
    `<rect x="${f(cx - rx * 0.32)}" y="${f(cy + ry * 0.7)}" width="${f(rx * 0.64)}" height="${f(ry * 1.2)}" rx="${f(rx * 0.25)}" fill="${p.body}" fill-opacity="0.9"/>`,
    `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${p.body}" transform="rotate(${tilt.toFixed(2)} ${f(cx)} ${f(cy)})"/>`,
    "</g>",
    `<rect x="${w - 54}" y="10" width="44" height="26" rx="8" fill="#000" fill-opacity="0.38"/>`,
    `<text x="${w - 32}" y="28" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="700" fill="#fff">${options.initials}</text>`,
    `<rect x="${w - 54}" y="10" width="4" height="26" rx="2" fill="${p.accent}"/>`,
    "</svg>",
  ];
  return svgUrl(parts.join(""));
}

/** Paint the moving silhouette onto a canvas (synthetic camera, JPEG evidence). */
export function drawSilhouette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tMs: number,
  seed: number,
  initials?: string,
): void {
  const pose = headPose(tMs, seed);
  const p = paletteFor(seed);
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, p.from);
  grad.addColorStop(1, p.to);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const cx = pose.cx * w;
  const cy = pose.cy * h;
  const rx = 0.105 * pose.scale * w;
  const ry = 0.15 * pose.scale * h;
  const shoulderRx = 0.3 * pose.scale * w;

  ctx.fillStyle = p.body;
  ctx.globalAlpha = 0.82;
  ctx.beginPath();
  ctx.ellipse(
    cx,
    cy + ry * 1.9 + shoulderRx * 0.55,
    shoulderRx,
    shoulderRx * 0.62,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.fillRect(cx - rx * 0.32, cy + ry * 0.7, rx * 0.64, ry * 1.2);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, pose.tilt, 0, Math.PI * 2);
  ctx.fill();

  if (initials) {
    const bw = w * 0.1375;
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.fillRect(w - bw - 10, 10, bw, 26);
    ctx.fillStyle = "#fff";
    ctx.font = "700 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(initials, w - bw / 2 - 10, 28);
  }
}

/** Question attachment: a repeating shape pattern. */
export function patternAttachmentUrl(): string {
  const shapes = ["circle", "square", "triangle", "circle", "square", "?"];
  const cells = shapes
    .map((shape, i) => {
      const x = 50 + i * 96;
      const y = 60;
      let mark: string;
      if (shape === "circle") mark = `<circle cx="${x}" cy="${y}" r="26" fill="#3b82f6"/>`;
      else if (shape === "square")
        mark = `<rect x="${x - 26}" y="${y - 26}" width="52" height="52" rx="4" fill="#10b981"/>`;
      else if (shape === "triangle")
        mark = `<polygon points="${x},${y - 28} ${x + 28},${y + 24} ${x - 28},${y + 24}" fill="#f59e0b"/>`;
      else
        mark = `<text x="${x}" y="${y + 14}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="44" font-weight="700" fill="#64748b">?</text>`;
      return `<rect x="${x - 40}" y="12" width="80" height="96" rx="10" fill="#f8fafc" stroke="#cbd5e1"/>${mark}`;
    })
    .join("");
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="590" height="120" viewBox="0 0 590 120"><rect width="590" height="120" fill="#fff"/>${cells}</svg>`,
  );
}

/** Question attachment: a monthly sales bar chart. */
export function chartAttachmentUrl(): string {
  const data: [string, number][] = [
    ["Jan", 40],
    ["Feb", 55],
    ["Mar", 72],
    ["Apr", 61],
  ];
  const bars = data
    .map(([label, value], i) => {
      const x = 60 + i * 110;
      const bh = value * 2.2;
      return (
        `<rect x="${x}" y="${190 - bh}" width="70" height="${bh}" rx="4" fill="#3b82f6"/>` +
        `<text x="${x + 35}" y="${182 - bh}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" fill="#334155">${value}</text>` +
        `<text x="${x + 35}" y="210" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" fill="#475569">${label}</text>`
      );
    })
    .join("");
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="228" viewBox="0 0 520 228"><rect width="520" height="228" fill="#fff"/><text x="260" y="22" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="600" fill="#0f172a">Monthly sales (thousand pesos)</text><line x1="40" y1="190" x2="500" y2="190" stroke="#94a3b8"/>${bars}</svg>`,
  );
}

/** A neutral placeholder picture for uploads that cannot be read back. */
export function placeholderImageUrl(label = "Image"): string {
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270"><rect width="480" height="270" fill="#e2e8f0"/><text x="240" y="142" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" fill="#64748b">${label}</text></svg>`,
  );
}
