/**
 * Replaces `window.fetch` so every API (`/api/...`) and media (`/media/...`)
 * request is answered by the in-page demo API, whatever origin it names.
 * Everything else (fonts, scripts, images) goes to the real fetch untouched.
 */
import { placeholderImageUrl } from "./art";
import type { DemoReply } from "./http";
import { handleDemoRequest, isDemoPath } from "./router";

export interface InterceptorOptions {
  /** Artificial response delay in ms (a number, or a function for variety). 0 disables it. */
  latencyMs?: number | (() => number);
}

type FetchFn = typeof fetch;

function defaultLatency(): () => number {
  let n = 0;
  return () => {
    n += 1;
    return 35 + ((n * 37) % 90);
  };
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

async function readBody(
  init: RequestInit | undefined,
  request: Request | null,
): Promise<{ body: unknown; form: FormData | null }> {
  const raw = init?.body;
  if (raw instanceof FormData) return { body: null, form: raw };
  if (raw instanceof URLSearchParams) {
    const form = new FormData();
    raw.forEach((value, key) => form.append(key, value));
    return { body: null, form };
  }
  let text: string | null = null;
  if (typeof raw === "string") text = raw;
  else if (raw === undefined && request && request.method !== "GET" && request.method !== "HEAD") {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      return { body: null, form: await request.clone().formData() };
    }
    text = await request.clone().text();
  }
  if (!text) return { body: null, form: null };
  try {
    return { body: JSON.parse(text), form: null };
  } catch {
    return { body: text, form: null };
  }
}

function toResponse(reply: DemoReply): Response {
  const headers = new Headers({ "X-Demo-Mode": "1" });
  if (reply.binary) {
    headers.set("Content-Type", reply.binary.type);
    if (reply.binary.filename) {
      headers.set("Content-Disposition", `attachment; filename="${reply.binary.filename}"`);
    }
    return new Response(reply.binary.data, { status: reply.status, headers });
  }
  if (reply.body === undefined || [101, 204, 205, 304].includes(reply.status)) {
    return new Response(null, { status: reply.status, headers });
  }
  headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify(reply.body), { status: reply.status, headers });
}

function mediaResponse(): Response {
  const url = placeholderImageUrl("Demo image");
  const svg = decodeURIComponent(url.slice(url.indexOf(",") + 1));
  return new Response(svg, {
    status: 200,
    headers: { "Content-Type": "image/svg+xml", "X-Demo-Mode": "1" },
  });
}

/** Install the fetch interceptor; returns a function that restores the original fetch. */
export function installFetchInterceptor(
  options: InterceptorOptions = {},
  target: { fetch: FetchFn } & Record<string, unknown> = globalThis as unknown as {
    fetch: FetchFn;
  } & Record<string, unknown>,
): () => void {
  const original = target.fetch;
  const realFetch: FetchFn = original.bind(target);
  const latency =
    options.latencyMs === undefined
      ? defaultLatency()
      : typeof options.latencyMs === "number"
        ? () => options.latencyMs as number
        : options.latencyMs;

  const demoFetch: FetchFn = async (input, init) => {
    const request = typeof Request !== "undefined" && input instanceof Request ? input : null;
    const rawUrl = request ? request.url : input instanceof URL ? input.href : String(input);
    const base = typeof location !== "undefined" ? location.href : "http://localhost/";
    let parsed: URL;
    try {
      parsed = new URL(rawUrl, base);
    } catch {
      return realFetch(input, init);
    }
    if (!isDemoPath(parsed.pathname)) return realFetch(input, init);

    const signal = init?.signal ?? request?.signal ?? null;
    if (signal?.aborted) throw abortError();
    const delay = latency();
    if (delay > 0) await sleep(delay);
    if (signal?.aborted) throw abortError();

    if (parsed.pathname === "/media" || parsed.pathname.startsWith("/media/"))
      return mediaResponse();

    const headers = new Headers(request?.headers);
    if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    const { body, form } = await readBody(init, request);
    const reply = await handleDemoRequest({
      method: init?.method ?? request?.method ?? "GET",
      url: parsed.href,
      headers,
      body,
      form,
    });
    return toResponse(reply);
  };

  target.fetch = demoFetch;
  return () => {
    target.fetch = original;
  };
}
