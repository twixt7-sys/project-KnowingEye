import type { Ctx, DemoReply } from "./http";

export type Handler = (ctx: Ctx) => DemoReply | Promise<DemoReply>;

export interface Route {
  method: string;
  pattern: RegExp;
  handler: Handler;
  /** `public` needs no token, `user` any signed-in user, `staff` any non-student. */
  access: "public" | "user" | "staff";
}

/**
 * Build a route. `{n}` matches a number and `{s}` any single path segment;
 * each becomes a capture group handed to the handler as `ctx.params`.
 */
export function route(
  method: string,
  path: string,
  handler: Handler,
  access: Route["access"] = "user",
): Route {
  const source = path
    .replace(/[.*+?^$()|[\]\\]/g, "\\$&")
    .replace(/\{n\}/g, "(\\d+)")
    .replace(/\{s\}/g, "([^/]+)");
  return { method, pattern: new RegExp(`^${source}$`), handler, access };
}
