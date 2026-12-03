import { initialsOf } from "../art";
import { silhouetteJpeg } from "../files";
import {
  type Ctx,
  type DemoReply,
  bodyObject,
  fail,
  isStaff,
  notFound,
  ok,
  paginate,
  requirePermission,
  requireStaff,
  toStr,
} from "../http";
import { rememberAnalysis, sampleAt } from "../live";
import { hashString } from "../prng";
import { type Route, route } from "../route";
import { behaviorLogsFor, fullName, sessionById, userById } from "../views";

const PIPELINE_MODE = "demo";

// --- alerts / logs ---------------------------------------------------------------

const listAlerts = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  const q = ctx.req.query;
  let rows = [...ctx.store.alerts];
  const session = q.get("session");
  if (session) rows = rows.filter((a) => a.session === session);
  const resolved = q.get("resolved");
  if (resolved === "true" || resolved === "false")
    rows = rows.filter((a) => a.resolved === (resolved === "true"));
  const severity = q.get("severity");
  if (severity) rows = rows.filter((a) => a.severity === severity);
  rows.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return ok(paginate(rows, q));
};

const resolveAlert = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  requirePermission(ctx, "behavior.resolve");
  const alert = ctx.store.alerts.find((a) => a.id === String(ctx.params[0]));
  if (!alert) return notFound("Alert not found.");
  alert.resolved = true;
  return ok(alert);
};

const resolveAll = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  requirePermission(ctx, "behavior.resolve");
  const body = bodyObject(ctx.req);
  const session = toStr(body.session);
  const type = toStr(body.alert_type);
  let updated = 0;
  for (const alert of ctx.store.alerts) {
    if (alert.resolved) continue;
    if (session && alert.session !== session) continue;
    if (type && alert.alert_type !== type) continue;
    alert.resolved = true;
    updated += 1;
  }
  return ok({ updated });
};

const listLogs = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  const q = ctx.req.query;
  const sessionId = q.get("session");
  const sessions = sessionId
    ? [sessionById(ctx.store, sessionId)].filter((s) => s)
    : ctx.store.sessions.slice(-12);
  let rows = sessions.flatMap((s) => (s ? behaviorLogsFor(ctx.store, s) : []));
  const type = q.get("event_type");
  if (type) rows = rows.filter((r) => r.event_type === type);
  rows.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  return ok(paginate(rows, q, 50));
};

// --- monitoring ----------------------------------------------------------------------

const health = (): DemoReply =>
  ok({ status: "ok", pipeline_mode: PIPELINE_MODE, service: "monitoring" });

const receiveFrame = (ctx: Ctx): DemoReply => {
  const body = bodyObject(ctx.req);
  const session = sessionById(ctx.store, toStr(body.session_id));
  if (!session) fail(400, "Session not found.");
  const found = session as NonNullable<typeof session>;
  if (!["setup", "in_progress", "paused"].includes(found.status)) {
    fail(400, "This session is not active.", { code: "session_not_in_progress" });
  }
  const { analysis } = sampleAt(found, ctx.now, { paused: found.status === "paused" });
  rememberAnalysis(found.id, analysis, ctx.now);
  return ok({
    status: "ok",
    session_id: found.id,
    pipeline_mode: PIPELINE_MODE,
    analysis,
    persisted: { behavior_logs: 0, alerts: 0 },
  });
};

const enroll = (ctx: Ctx): DemoReply => {
  const body = bodyObject(ctx.req);
  const session = sessionById(ctx.store, toStr(body.session_id));
  if (!session) fail(400, "Session not found.");
  return ok({ ok: true, message: "Reference face captured.", pipeline_mode: PIPELINE_MODE });
};

const listSnapshots = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  const q = ctx.req.query;
  let rows = [...ctx.store.snapshots];
  const session = q.get("session");
  if (session) rows = rows.filter((s) => s.session === session);
  const kind = q.get("kind");
  if (kind) rows = rows.filter((s) => s.kind === kind);
  rows.sort((a, b) => Date.parse(a.captured_at) - Date.parse(b.captured_at));
  return ok(paginate(rows, q, 100));
};

const snapshotImage = async (ctx: Ctx): Promise<DemoReply> => {
  if (!isStaff(ctx.user)) fail(403, "You do not have permission to perform this action.");
  const snapshot = ctx.store.snapshots.find((s) => s.id === String(ctx.params[0]));
  if (!snapshot) return notFound("Snapshot not found.");
  const user = userById(ctx.store, snapshot.user);
  const seed = hashString(snapshot.session) % 1000;
  const data = await silhouetteJpeg(
    seed,
    initialsOf(user ? fullName(user) : snapshot.student),
    Date.parse(snapshot.captured_at),
  );
  return { status: 200, binary: { data, type: "image/jpeg" } };
};

export const monitoringRoutes: Route[] = [
  route("GET", "/behavior/alerts/", listAlerts),
  route("POST", "/behavior/alerts/resolve_all/", resolveAll),
  route("POST", "/behavior/alerts/{s}/resolve/", resolveAlert),
  route("GET", "/behavior/logs/", listLogs),
  route("GET", "/monitoring/health/", health, "public"),
  route("POST", "/monitoring/frame/", receiveFrame),
  route("POST", "/monitoring/enroll/", enroll),
  route("GET", "/monitoring/snapshots/", listSnapshots),
  route("GET", "/monitoring/snapshots/{s}/image/", snapshotImage),
];
