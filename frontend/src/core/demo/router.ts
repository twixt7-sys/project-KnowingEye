/**
 * The demo API: matches a request against the route table and answers from the
 * in-memory store. Anything it does not know is a JSON 404 - it never falls
 * through to the network.
 */
import { authRoutes } from "./handlers/auth";
import { catalogRoutes } from "./handlers/catalog";
import { examRoutes } from "./handlers/exams";
import { monitoringRoutes } from "./handlers/monitoring";
import { reportRoutes } from "./handlers/reports";
import { sessionRoutes } from "./handlers/sessions";
import { type Ctx, type DemoReply, type DemoRequest, HttpError, isStaff } from "./http";
import type { Route } from "./route";
import { type DemoStore, getStore } from "./store";
import { userForToken } from "./tokens";

const ROUTES: Route[] = [
  ...authRoutes,
  ...catalogRoutes,
  ...examRoutes,
  ...sessionRoutes,
  ...reportRoutes,
  ...monitoringRoutes,
];

export const NOT_AVAILABLE_DETAIL = "Not available in the demo";

export interface RawRequest {
  method: string;
  /** Absolute or relative URL as the app requested it. */
  url: string;
  headers?: Headers | Record<string, string>;
  body?: unknown;
  form?: FormData | null;
}

/** `true` for URLs the demo owns, whatever their origin. */
export function isDemoPath(pathname: string): boolean {
  return (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/media" ||
    pathname.startsWith("/media/")
  );
}

function headerValue(headers: RawRequest["headers"], name: string): string | null {
  if (!headers) return null;
  if (headers instanceof Headers) return headers.get(name);
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? (headers[key] ?? null) : null;
}

function withTrailingSlash(path: string): string {
  return path.endsWith("/") ? path : `${path}/`;
}

export function bearerToken(headers: RawRequest["headers"], url?: URL): string | null {
  const auth = headerValue(headers, "authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return url?.searchParams.get("token") ?? null;
}

/** Answer one API request. Never throws and never touches the network. */
export async function handleDemoRequest(
  raw: RawRequest,
  store: DemoStore = getStore(),
  now: number = Date.now(),
): Promise<DemoReply> {
  const url = new URL(raw.url, "http://demo.invalid");
  const method = raw.method.toUpperCase();
  const path = withTrailingSlash(url.pathname.replace(/^\/api(?=\/|$)/, "") || "/");

  if (method === "OPTIONS") return { status: 204 };

  const matches = ROUTES.map((r) => ({ r, m: r.pattern.exec(path) })).filter((x) => x.m);
  const hit = matches.find((x) => x.r.method === method);
  if (!hit || !hit.m) {
    if (matches.length) {
      return { status: 405, body: { detail: `Method "${method}" not allowed.` } };
    }
    return { status: 404, body: { detail: NOT_AVAILABLE_DETAIL } };
  }

  const user = userForToken(store, bearerToken(raw.headers, url));
  if (hit.r.access !== "public" && !user) {
    return {
      status: 401,
      body: { detail: "Authentication credentials were not provided.", code: "not_authenticated" },
    };
  }
  if (hit.r.access === "staff" && user && !isStaff(user)) {
    return { status: 403, body: { detail: "You do not have permission to perform this action." } };
  }

  const req: DemoRequest = {
    method,
    path,
    query: url.searchParams,
    body: raw.body ?? null,
    form: raw.form ?? null,
    user,
  };
  const ctx = {
    store,
    now,
    req,
    params: hit.m.slice(1),
    user,
  } as Ctx;

  try {
    return await hit.r.handler(ctx);
  } catch (error) {
    if (error instanceof HttpError) return { status: error.status, body: error.body };
    console.error("demo handler failed", method, path, error);
    return { status: 500, body: { detail: "The demo hit an unexpected error." } };
  }
}
