/**
 * Demo auth tokens. They are not secrets: the token simply carries the demo
 * user, so a page reload (which resets the in-memory store) can restore the
 * signed-in user from the token the app keeps in localStorage.
 */
import type { Role } from "@/shared/types/api";
import type { DemoStore, DemoUser } from "./store";

interface TokenPayload {
  kind: "access" | "refresh";
  id: number;
  username: string;
  role: Role;
  first_name: string;
  last_name: string;
  email: string;
}

const PREFIX = "demo";

function encode(payload: TokenPayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decode(segment: string): TokenPayload | null {
  try {
    const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as TokenPayload;
    return parsed && typeof parsed.id === "number" ? parsed : null;
  } catch {
    return null;
  }
}

function payloadFor(user: DemoUser, kind: TokenPayload["kind"]): TokenPayload {
  return {
    kind,
    id: user.id,
    username: user.username,
    role: user.role,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
  };
}

export function issueTokens(user: DemoUser): { access: string; refresh: string } {
  return {
    access: `${PREFIX}.access.${encode(payloadFor(user, "access"))}`,
    refresh: `${PREFIX}.refresh.${encode(payloadFor(user, "refresh"))}`,
  };
}

export function readToken(
  token: string | null | undefined,
  kind?: TokenPayload["kind"],
): TokenPayload | null {
  if (!token) return null;
  const [prefix, tokenKind, segment] = token.split(".");
  if (prefix !== PREFIX || !segment || (kind && tokenKind !== kind)) return null;
  const payload = decode(segment);
  return payload && payload.kind === tokenKind ? payload : null;
}

/**
 * Resolve the user a token names. After a reload the store is rebuilt from the
 * seed, so a user created during the previous visit (a registered student) is
 * recreated from the token's own copy of the profile.
 */
export function userForToken(
  store: DemoStore,
  token: string | null | undefined,
  kind: TokenPayload["kind"] = "access",
): DemoUser | null {
  const payload = readToken(token, kind);
  if (!payload) return null;
  const existing = store.users.find((u) => u.id === payload.id);
  if (existing) return existing.is_active ? existing : null;
  const now = new Date().toISOString();
  const restored: DemoUser = {
    id: payload.id,
    username: payload.username,
    email: payload.email,
    first_name: payload.first_name,
    last_name: payload.last_name,
    role: payload.role,
    avatar_url: null,
    email_verified: false,
    phone: "",
    institution: "",
    student_id: "",
    is_active: true,
    last_seen_at: now,
    created_at: now,
    updated_at: now,
  };
  store.users.push(restored);
  store.seq.user = Math.max(store.seq.user, restored.id);
  return restored;
}
