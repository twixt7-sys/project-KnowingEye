import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFetchInterceptor } from "./interceptor";
import { buildSeed } from "./seed";
import { resetStore, setStoreFactory } from "./store";

const NOW = Date.UTC(2026, 11, 3, 4, 0, 0);

type FetchTarget = { fetch: typeof fetch } & Record<string, unknown>;

describe("fetch interceptor", () => {
  let realFetch: ReturnType<typeof vi.fn>;
  let target: FetchTarget;
  let restore: () => void;

  beforeEach(() => {
    setStoreFactory(() => buildSeed(NOW));
    resetStore();
    realFetch = vi.fn(async () => new Response("real network", { status: 200 }));
    target = { fetch: realFetch as unknown as typeof fetch };
    restore = installFetchInterceptor({ latencyMs: 0 }, target);
  });

  afterEach(() => restore());

  it("never lets an /api/ URL reach the real network, whatever its origin", async () => {
    const urls = [
      "/api/exams/",
      "http://localhost:4190/api/exams/",
      "https://example.invalid/api/exams/",
      "https://api.production.example.com/api/auth/token/",
      "https://api.production.example.com/api/does/not/exist/",
      "//other-host.example/api/anything/",
    ];
    for (const url of urls) {
      const res = await target.fetch(url, { headers: { Accept: "application/json" } });
      expect(res.headers.get("x-demo-mode")).toBe("1");
      expect([200, 401, 404, 405]).toContain(res.status);
    }
    expect(realFetch).not.toHaveBeenCalled();
  });

  it("returns a JSON 404 for an unknown API route instead of falling through", async () => {
    const res = await target.fetch("https://prod.example.com/api/not-a-real-endpoint/");
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(await res.json()).toEqual({ detail: "Not available in the demo" });
    expect(realFetch).not.toHaveBeenCalled();
  });

  it("also owns /media/ URLs", async () => {
    const res = await target.fetch("https://prod.example.com/media/avatars/x.png");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/svg+xml");
    expect(realFetch).not.toHaveBeenCalled();
  });

  it("accepts Request objects and URL objects", async () => {
    await target.fetch(new Request("https://prod.example.com/api/exams/"));
    await target.fetch(new URL("https://prod.example.com/api/exams/"));
    expect(realFetch).not.toHaveBeenCalled();
  });

  it("passes other requests (fonts, assets) straight to the real fetch", async () => {
    const res = await target.fetch("/assets/inter.woff2");
    expect(await res.text()).toBe("real network");
    await target.fetch("https://fonts.example.com/css?family=Inter");
    expect(realFetch).toHaveBeenCalledTimes(2);
  });

  it("serves JSON bodies the app sends, end to end", async () => {
    const login = await target.fetch("https://anything.example/api/auth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "whatever" }),
    });
    const { access, user } = (await login.json()) as { access: string; user: { role: string } };
    expect(user.role).toBe("ADMIN");
    const exams = await target.fetch("/api/exams/?page_size=100", {
      headers: { Authorization: `Bearer ${access}` },
    });
    const body = (await exams.json()) as { count: number };
    expect(body.count).toBe(8);
    expect(realFetch).not.toHaveBeenCalled();
  });

  it("restores the original fetch", () => {
    restore();
    expect(target.fetch).toBe(realFetch);
    restore = installFetchInterceptor({ latencyMs: 0 }, target);
  });
});
