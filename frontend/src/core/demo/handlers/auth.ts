import type {
  AuthUser,
  RoleAccessConfig,
  RolePermissionsMatrix,
  UserPermissions,
  UserStats,
} from "@/shared/types/api";
import {
  MODULES,
  PERMISSION_META,
  ROLE_LABELS,
  accessMapFor,
  effectiveAccess,
  roleDefaults,
} from "../access";
import {
  type Ctx,
  type DemoReply,
  bodyObject,
  created,
  fail,
  getFile,
  invalid,
  notFound,
  ok,
  paginate,
  readFileAsDataUrl,
  requireAdmin,
  toStr,
} from "../http";
import { isoAt } from "../logic";
import { type Route, route } from "../route";
import { type DemoUser, ROLES, nextId } from "../store";
import { issueTokens, userForToken } from "../tokens";

export function authUser(user: DemoUser): AuthUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    role: user.role,
  };
}

function touch(user: DemoUser, now: number): DemoUser {
  user.last_seen_at = isoAt(now);
  return user;
}

const login = (ctx: Ctx): DemoReply => {
  const body = bodyObject(ctx.req);
  const username = toStr(body.username).trim().toLowerCase();
  if (!username) invalid({ username: "This field may not be blank." });
  const user = ctx.store.users.find((u) => u.username.toLowerCase() === username && u.is_active);
  // Any password is accepted in the demo; only the account has to exist.
  if (!user) fail(401, "No active account found with the given credentials");
  const tokens = issueTokens(user as DemoUser);
  return ok({ ...tokens, user: authUser(touch(user as DemoUser, ctx.now)) });
};

const refresh = (ctx: Ctx): DemoReply => {
  const body = bodyObject(ctx.req);
  const user = userForToken(ctx.store, toStr(body.refresh), "refresh");
  if (!user) fail(401, "Token is invalid or expired", { code: "token_not_valid" });
  return ok(issueTokens(user as DemoUser));
};

const verifyToken = (ctx: Ctx): DemoReply => {
  const body = bodyObject(ctx.req);
  const user = userForToken(ctx.store, toStr(body.token));
  if (!user) fail(401, "Token is invalid or expired", { code: "token_not_valid" });
  return ok({});
};

const register = async (ctx: Ctx): Promise<DemoReply> => {
  const body = bodyObject(ctx.req);
  const username = toStr(body.username).trim();
  const email = toStr(body.email).trim();
  if (!username) invalid({ username: "This field is required." });
  if (!email) invalid({ email: "This field is required." });
  if (ctx.store.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    invalid({ username: "A user with that username already exists." });
  }
  const password = toStr(body.password);
  if (password.length < 8)
    invalid({ password: "This password is too short. It must contain at least 8 characters." });
  if (password !== toStr(body.password2)) invalid({ password2: "Passwords do not match." });
  const file = getFile(ctx.req, "avatar");
  const avatar = file ? await readFileAsDataUrl(file) : null;
  const now = isoAt(ctx.now);
  const user: DemoUser = {
    id: nextId(ctx.store, "user"),
    username,
    email,
    first_name: toStr(body.first_name).trim(),
    last_name: toStr(body.last_name).trim(),
    role: "STUDENT",
    avatar_url: avatar,
    email_verified: false,
    phone: "",
    institution: "Legacy College of Compostela",
    student_id: "",
    is_active: true,
    last_seen_at: now,
    created_at: now,
    updated_at: now,
  };
  ctx.store.users.push(user);
  return created({
    message: "Account created.",
    user: authUser(user),
    verification_email_sent: true,
  });
};

const me = (ctx: Ctx): DemoReply => ok(touch(ctx.user, ctx.now));

const updateProfile = (ctx: Ctx): DemoReply => {
  const body = bodyObject(ctx.req);
  const user = ctx.user;
  for (const key of ["first_name", "last_name", "phone", "institution", "student_id"] as const) {
    if (key in body) user[key] = toStr(body[key]);
  }
  if ("email" in body) {
    const email = toStr(body.email).trim();
    if (!email) invalid({ email: "This field may not be blank." });
    if (email !== user.email) user.email_verified = false;
    user.email = email;
  }
  user.updated_at = isoAt(ctx.now);
  return ok({ message: "Profile updated.", user });
};

const changePassword = (ctx: Ctx): DemoReply => {
  const body = bodyObject(ctx.req);
  const next = toStr(body.new_password);
  if (next.length < 8)
    invalid({ new_password: "This password is too short. It must contain at least 8 characters." });
  if (next !== toStr(body.new_password2)) invalid({ new_password2: "Passwords do not match." });
  return ok({ message: "Password changed. (Demo: nothing is stored.)" });
};

const uploadAvatar = async (ctx: Ctx): Promise<DemoReply> => {
  const file = getFile(ctx.req, "avatar");
  if (!file) invalid({ avatar: "No file was submitted." });
  ctx.user.avatar_url = await readFileAsDataUrl(file as Blob);
  ctx.user.updated_at = isoAt(ctx.now);
  return ok(ctx.user);
};

const requestVerification = (): DemoReply =>
  ok({
    message: "Verification code sent. In the demo any 6-digit code works.",
    debug_code: "123456",
  });

const confirmVerification = (ctx: Ctx): DemoReply => {
  const code = toStr(bodyObject(ctx.req).code).trim();
  if (!/^\d{6}$/.test(code)) invalid({ code: "Enter the 6-digit code." });
  ctx.user.email_verified = true;
  return ok({ message: "Email verified.", user: ctx.user });
};

const accessMap = (ctx: Ctx): DemoReply => ok(accessMapFor(ctx.store, ctx.user));

// --- admin: users ---------------------------------------------------------------

const listUsers = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const q = ctx.req.query;
  const role = q.get("role");
  const search = (q.get("search") ?? "").trim().toLowerCase();
  let rows = ctx.store.users.filter((u) => !role || u.role === role);
  if (search) {
    rows = rows.filter((u) =>
      `${u.first_name} ${u.last_name} ${u.username} ${u.email} ${u.student_id}`
        .toLowerCase()
        .includes(search),
    );
  }
  rows = [...rows].sort((a, b) => a.id - b.id);
  return ok(paginate(rows, q));
};

const userStats = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const users = ctx.store.users;
  const count = (role: string) => users.filter((u) => u.role === role).length;
  const stats: UserStats = {
    total: users.length,
    admins: count("ADMIN"),
    guidance_staff: count("GUIDANCE_STAFF"),
    program_heads: count("PROGRAM_HEAD"),
    faculty: count("FACULTY"),
    proctors: count("PROCTOR"),
    students: count("STUDENT"),
    inactive: users.filter((u) => !u.is_active).length,
  };
  return ok(stats);
};

function targetUser(ctx: Ctx): DemoUser {
  const user = ctx.store.users.find((u) => u.id === Number(ctx.params[0]));
  if (!user) notFound("User not found.");
  return user as DemoUser;
}

const setActive =
  (active: boolean) =>
  (ctx: Ctx): DemoReply => {
    requireAdmin(ctx);
    const user = targetUser(ctx);
    if (!active && user.id === ctx.user.id) fail(400, "You cannot deactivate your own account.");
    user.is_active = active;
    user.updated_at = isoAt(ctx.now);
    return ok(user);
  };

const setRole = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const user = targetUser(ctx);
  const role = toStr(bodyObject(ctx.req).role);
  if (!ROLES.includes(role as DemoUser["role"])) invalid({ role: "Select a valid role." });
  user.role = role as DemoUser["role"];
  user.updated_at = isoAt(ctx.now);
  return ok(user);
};

function userPermissions(ctx: Ctx, user: DemoUser): UserPermissions {
  const effective = effectiveAccess(ctx.store, user);
  const roleOnly =
    user.role === "ADMIN"
      ? effectiveAccess(ctx.store, user)
      : (ctx.store.roleAccess[user.role] ?? roleDefaults(user.role));
  const overrides = ctx.store.userOverrides[user.id] ?? { modules: {}, actions: {} };
  return {
    role: user.role,
    modules: Object.fromEntries(
      Object.entries(effective.modules).map(([k, v]) => [k, v ? "grant" : "deny"]),
    ) as UserPermissions["modules"],
    actions: effective.actions,
    role_access: { modules: roleOnly.modules, actions: roleOnly.actions },
    overrides: { modules: { ...overrides.modules }, actions: { ...overrides.actions } },
  };
}

const getUserPermissions = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  return ok(userPermissions(ctx, targetUser(ctx)));
};

const putUserPermissions = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const user = targetUser(ctx);
  const body = bodyObject(ctx.req) as {
    modules?: Record<string, "grant" | "deny" | null>;
    actions?: Record<string, boolean | null>;
  };
  const current = ctx.store.userOverrides[user.id] ?? { modules: {}, actions: {} };
  ctx.store.userOverrides[user.id] = current;
  for (const [name, mode] of Object.entries(body.modules ?? {})) {
    if (!(name in MODULES)) continue;
    if (mode === null) delete current.modules[name];
    else current.modules[name] = mode;
  }
  for (const [name, value] of Object.entries(body.actions ?? {})) {
    if (!(name in PERMISSION_META)) continue;
    if (value === null) delete current.actions[name];
    else current.actions[name] = value ? "grant" : "deny";
  }
  return ok(accessMapFor(ctx.store, user));
};

// --- admin: role permissions ------------------------------------------------------

function roleConfig(ctx: Ctx, role: string): RoleAccessConfig {
  const config = ctx.store.roleAccess[role] ?? roleDefaults(role);
  const defaults = roleDefaults(role);
  return {
    role: role as RoleAccessConfig["role"],
    label: ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role,
    modules: config.modules,
    actions: config.actions,
    defaults: { modules: defaults.modules, actions: defaults.actions },
  };
}

const rolePermissions = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const matrix: RolePermissionsMatrix = {
    modules: Object.entries(MODULES).map(([key, meta]) => ({ key, label: meta.label })),
    actions: Object.entries(PERMISSION_META).map(([key, meta]) => ({
      key,
      label: meta.label,
      modules: meta.modules,
    })),
    roles: ROLES.filter((r) => r !== "ADMIN").map((r) => roleConfig(ctx, r)),
  };
  return ok(matrix);
};

const putRolePermissions = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const role = ctx.params[0] as string;
  if (!ROLES.includes(role as DemoUser["role"]) || role === "ADMIN") notFound("Role not found.");
  const body = bodyObject(ctx.req) as {
    reset?: boolean;
    modules?: Record<string, boolean>;
    actions?: Record<string, boolean>;
  };
  if (body.reset) {
    ctx.store.roleAccess[role] = roleDefaults(role);
    return ok(roleConfig(ctx, role));
  }
  const current = ctx.store.roleAccess[role] ?? roleDefaults(role);
  ctx.store.roleAccess[role] = current;
  for (const [name, on] of Object.entries(body.modules ?? {})) {
    if (name in MODULES) current.modules[name] = Boolean(on);
  }
  for (const [name, on] of Object.entries(body.actions ?? {})) {
    if (!(name in PERMISSION_META)) continue;
    current.actions[name] = Boolean(on);
    // Enabling an action turns on the screens it needs.
    if (on) for (const m of PERMISSION_META[name]?.modules ?? []) current.modules[m] = true;
  }
  return ok(roleConfig(ctx, role));
};

export const authRoutes: Route[] = [
  route("POST", "/auth/token/", login, "public"),
  route("POST", "/auth/token/refresh/", refresh, "public"),
  route("POST", "/auth/token/verify/", verifyToken, "public"),
  route("POST", "/auth/logout/", () => ok({ detail: "Signed out." }), "public"),
  route("POST", "/auth/register/", register, "public"),
  route("GET", "/auth/profile/me/", me),
  route("PATCH", "/auth/profile/update_profile/", updateProfile),
  route("PUT", "/auth/profile/update_profile/", updateProfile),
  route("POST", "/auth/profile/change-password/", changePassword),
  route("POST", "/auth/profile/avatar/", uploadAvatar),
  route("POST", "/auth/profile/verify-email/request/", requestVerification),
  route("POST", "/auth/profile/verify-email/confirm/", confirmVerification),
  route("GET", "/auth/access-map/", accessMap),
  route("GET", "/auth/users/", listUsers),
  route("GET", "/auth/users/stats/", userStats),
  route("POST", "/auth/users/{n}/activate/", setActive(true)),
  route("POST", "/auth/users/{n}/deactivate/", setActive(false)),
  route("POST", "/auth/users/{n}/set-role/", setRole),
  route("GET", "/auth/users/{n}/permissions/", getUserPermissions),
  route("PUT", "/auth/users/{n}/permissions/", putUserPermissions),
  route("GET", "/auth/roles/permissions/", rolePermissions),
  route("PUT", "/auth/roles/{s}/permissions/", putRolePermissions),
];
