/**
 * Module / action registry, copied from backend core/security/{modules,permissions_registry}.py
 * so the demo's access map, nav gating and Manage Access screens match the real app.
 */
import type { AccessMap, Role } from "@/shared/types/api";
import type { DemoStore, DemoUser, RoleAccess } from "./store";

export const MODULES: Record<string, { label: string; roles: string[] }> = {
  dashboard: {
    label: "Dashboard",
    roles: ["admin", "guidance_staff", "program_head", "faculty", "proctor"],
  },
  exams: {
    label: "Exam Management",
    roles: ["admin", "guidance_staff", "program_head", "faculty"],
  },
  "exam-approvals": { label: "Exam Approvals", roles: ["admin", "program_head"] },
  monitoring: {
    label: "Live Monitoring",
    roles: ["admin", "guidance_staff", "program_head", "faculty", "proctor"],
  },
  behavior: {
    label: "Behavior Events",
    roles: ["admin", "guidance_staff", "program_head", "faculty", "proctor"],
  },
  reports: {
    label: "Reports",
    roles: ["admin", "guidance_staff", "program_head", "faculty", "proctor"],
  },
  sessions: {
    label: "Exam Sessions",
    roles: ["admin", "guidance_staff", "program_head", "faculty"],
  },
  "user-mgmt": { label: "User Management", roles: ["admin"] },
  settings: { label: "System Settings", roles: ["admin"] },
  "my-exams": { label: "My Exams", roles: ["student"] },
  "my-results": { label: "My Results", roles: ["student"] },
  "my-profile": {
    label: "My Profile",
    roles: ["student", "proctor", "faculty", "guidance_staff", "program_head", "admin"],
  },
};

export const PERMISSION_META: Record<string, { label: string; modules: string[] }> = {
  "exams.create": { label: "Create exams", modules: ["exams"] },
  "exams.update": { label: "Edit own exams", modules: ["exams"] },
  "exams.update-any": { label: "Edit any exam", modules: ["exams"] },
  "exams.delete": { label: "Delete any exam", modules: ["exams"] },
  "exams.approve": { label: "Review and approve exams", modules: ["exams", "exam-approvals"] },
  "monitoring.intervene": { label: "Intervene in live sessions", modules: ["monitoring"] },
  "behavior.resolve": { label: "Resolve behavior events", modules: ["behavior"] },
  "reports.export": { label: "Export reports", modules: ["reports"] },
  "sessions.pause": { label: "Pause and resume sessions", modules: ["monitoring"] },
  "sessions.terminate": { label: "Terminate sessions", modules: ["monitoring"] },
  "sessions.grade": { label: "Grade submissions", modules: ["exams", "sessions"] },
  "users.view": { label: "View users", modules: ["user-mgmt"] },
  "users.create": { label: "Create users", modules: ["user-mgmt"] },
  "users.update": { label: "Edit users and roles", modules: ["user-mgmt"] },
  "users.reset-password": { label: "Reset passwords", modules: ["user-mgmt"] },
  "users.toggle-status": { label: "Activate and deactivate users", modules: ["user-mgmt"] },
  "users.archive": { label: "Archive users", modules: ["user-mgmt"] },
  "users.force-delete": { label: "Permanently delete users", modules: ["user-mgmt"] },
  "settings.view": { label: "View settings", modules: ["settings"] },
  "settings.update": { label: "Change settings", modules: ["settings"] },
};

export const ROLE_DEFAULT_ACTIONS: Record<string, string[]> = {
  guidance_staff: [
    "exams.create",
    "exams.update",
    "monitoring.intervene",
    "behavior.resolve",
    "reports.export",
    "sessions.pause",
    "sessions.terminate",
    "sessions.grade",
  ],
  program_head: [
    "exams.create",
    "exams.update",
    "exams.approve",
    "monitoring.intervene",
    "behavior.resolve",
    "reports.export",
    "sessions.pause",
    "sessions.terminate",
    "sessions.grade",
  ],
  faculty: [
    "exams.create",
    "exams.update",
    "monitoring.intervene",
    "behavior.resolve",
    "reports.export",
    "sessions.pause",
    "sessions.grade",
  ],
  proctor: ["monitoring.intervene", "behavior.resolve", "sessions.pause", "sessions.terminate"],
  student: [],
};

export const roleKey = (role: Role | string): string => String(role).toLowerCase();

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Admin",
  GUIDANCE_STAFF: "Guidance Staff",
  PROGRAM_HEAD: "Program Head",
  FACULTY: "Faculty",
  PROCTOR: "Proctor",
  STUDENT: "Student",
};

/** A role's built-in module + action configuration. */
export function roleDefaults(role: Role | string): RoleAccess {
  const key = roleKey(role);
  const modules: Record<string, boolean> = {};
  for (const [name, meta] of Object.entries(MODULES)) modules[name] = meta.roles.includes(key);
  const granted = new Set(ROLE_DEFAULT_ACTIONS[key] ?? []);
  const actions: Record<string, boolean> = {};
  for (const name of Object.keys(PERMISSION_META)) actions[name] = granted.has(name);
  return { modules, actions };
}

export function buildRoleAccess(): Record<string, RoleAccess> {
  const out: Record<string, RoleAccess> = {};
  for (const role of Object.keys(ROLE_LABELS)) {
    if (role !== "ADMIN") out[role] = roleDefaults(role);
  }
  return out;
}

/** Effective access for a user: the role configuration with per-user overrides on top. */
export function effectiveAccess(store: DemoStore, user: DemoUser): RoleAccess {
  if (user.role === "ADMIN") {
    return {
      modules: Object.fromEntries(
        Object.entries(MODULES).map(([name, meta]) => [name, meta.roles.includes("admin")]),
      ),
      actions: Object.fromEntries(Object.keys(PERMISSION_META).map((a) => [a, true])),
    };
  }
  const base = store.roleAccess[user.role] ?? roleDefaults(user.role);
  const overrides = store.userOverrides[user.id];
  const modules = { ...base.modules };
  const actions = { ...base.actions };
  for (const [name, mode] of Object.entries(overrides?.modules ?? {}))
    modules[name] = mode === "grant";
  for (const [name, mode] of Object.entries(overrides?.actions ?? {}))
    actions[name] = mode === "grant";
  return { modules, actions };
}

export function accessMapFor(store: DemoStore, user: DemoUser): AccessMap {
  const access = effectiveAccess(store, user);
  return {
    role: user.role,
    modules: Object.keys(access.modules).filter((m) => access.modules[m]),
    permissions: Object.keys(access.actions)
      .filter((a) => access.actions[a])
      .sort(),
  };
}
