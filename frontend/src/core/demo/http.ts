import { effectiveAccess } from "./access";
import type { DemoStore, DemoUser } from "./store";

export interface DemoRequest {
  method: string;
  /** Path under the API root, always with a leading and trailing slash. */
  path: string;
  query: URLSearchParams;
  /** Parsed JSON body (or `null`). */
  body: unknown;
  /** Multipart bodies (registration, uploads). */
  form: FormData | null;
  /** Signed-in user decoded from the bearer token, if any. */
  user: DemoUser | null;
}

export interface DemoReply {
  status: number;
  body?: unknown;
  /** Raw bytes for downloads and images; wins over `body`. */
  binary?: { data: BlobPart; type: string; filename?: string };
}

export interface Ctx {
  store: DemoStore;
  now: number;
  req: DemoRequest;
  /** Captured path parameters (numbers are strings here). */
  params: string[];
  user: DemoUser;
}

export class HttpError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    super(`demo http ${status}`);
    this.status = status;
    this.body = body;
  }
}

export const ok = (body: unknown, status = 200): DemoReply => ({ status, body });
export const created = (body: unknown): DemoReply => ({ status: 201, body });
export const noContent = (): DemoReply => ({ status: 204 });

export function fail(status: number, detail: string, extra: Record<string, unknown> = {}): never {
  throw new HttpError(status, { detail, ...extra });
}

/** DRF-style field validation error. */
export function invalid(errors: Record<string, string | string[]>): never {
  const body: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(errors))
    body[key] = Array.isArray(value) ? value : [value];
  throw new HttpError(400, body);
}

export function notFound(what = "Not found."): never {
  return fail(404, what);
}

export function bodyObject(req: DemoRequest): Record<string, unknown> {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (req.form) {
    const out: Record<string, unknown> = {};
    req.form.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  return {};
}

export function isStaff(user: DemoUser): boolean {
  return user.role !== "STUDENT";
}

export function requireStaff(ctx: Ctx): void {
  if (!isStaff(ctx.user)) fail(403, "You do not have permission to perform this action.");
}

export function requireStudent(ctx: Ctx): void {
  if (ctx.user.role !== "STUDENT") fail(403, "Only examinees can do this.");
}

/** Does the user hold an action permission (admin holds all)? */
export function can(ctx: Ctx, action: string): boolean {
  return effectiveAccess(ctx.store, ctx.user).actions[action] === true;
}

export function requirePermission(ctx: Ctx, action: string): void {
  if (!can(ctx, action)) fail(403, "You do not have permission to perform this action.");
}

export function requireAdmin(ctx: Ctx): void {
  if (ctx.user.role !== "ADMIN") fail(403, "You do not have permission to perform this action.");
}

export interface PageOptions {
  page: number;
  pageSize: number;
}

export function pageOptions(query: URLSearchParams, defaultSize = 10): PageOptions {
  const page = Math.max(1, Number.parseInt(query.get("page") ?? "1", 10) || 1);
  const size = Number.parseInt(query.get("page_size") ?? String(defaultSize), 10) || defaultSize;
  return { page, pageSize: Math.min(100, Math.max(1, size)) };
}

/** DRF PageNumberPagination envelope. */
export function paginate<T>(items: T[], query: URLSearchParams, defaultSize = 10) {
  const { page, pageSize } = pageOptions(query, defaultSize);
  const start = (page - 1) * pageSize;
  const link = (n: number) => {
    const next = new URLSearchParams(query);
    next.set("page", String(n));
    return `?${next.toString()}`;
  };
  return {
    count: items.length,
    next: start + pageSize < items.length ? link(page + 1) : null,
    previous: page > 1 ? link(page - 1) : null,
    results: items.slice(start, start + pageSize),
  };
}

export function toInt(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(n) ? n : fallback;
}

export function toStr(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : value == null ? fallback : String(value);
}

export function toBool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "1" || value === 1) return true;
  if (value === "false" || value === "0" || value === 0) return false;
  return fallback;
}

/** Read an uploaded file as a data URL (so it can be shown without a media server). */
export function readFileAsDataUrl(file: Blob): Promise<string | null> {
  if (typeof FileReader === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export function getFile(req: DemoRequest, key = "file"): File | Blob | null {
  const value = req.form?.get(key);
  return value && typeof value !== "string" ? value : null;
}
