/** Small generated files: the PDF exports and the evidence JPEGs. */
import { FALLBACK_JPEG_BASE64, drawSilhouette } from "./art";

const escapePdf = (text: string) => text.replace(/[\\()]/g, "\\$&").replace(/[^\x20-\x7e]/g, "?");

/** A valid single-page PDF with a title and a few lines of text. */
export function makePdf(title: string, lines: string[]): string {
  const content = [
    "BT",
    "/F1 20 Tf",
    "72 720 Td",
    `(${escapePdf(title)}) Tj`,
    "/F1 12 Tf",
    ...lines.flatMap((line) => ["0 -26 Td", `(${escapePdf(line)}) Tj`]),
    "ET",
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}

function fallbackJpeg(): Uint8Array<ArrayBuffer> {
  const binary = atob(FALLBACK_JPEG_BASE64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** An evidence-style JPEG of the silhouette with the examinee's initials. */
export async function silhouetteJpeg(
  seed: number,
  initials: string,
  tMs: number,
): Promise<BlobPart> {
  try {
    if (typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = 480;
      canvas.height = 360;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        drawSilhouette(ctx, 480, 360, tMs, seed, initials);
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.8),
        );
        if (blob) return blob;
      }
    }
  } catch {
    /* fall through */
  }
  return fallbackJpeg();
}
