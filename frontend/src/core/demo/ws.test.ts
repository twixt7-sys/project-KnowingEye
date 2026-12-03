import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleDemoRequest } from "./router";
import { buildSeed } from "./seed";
import { getStore, resetStore, setStoreFactory } from "./store";
import { createDemoSocket, installWebSocket } from "./ws";

const NOW = Date.UTC(2026, 11, 3, 4, 0, 0);

async function token(username: string): Promise<string> {
  const reply = await handleDemoRequest(
    { method: "POST", url: "/api/auth/token/", body: { username, password: "x" } },
    getStore(),
    NOW,
  );
  return (reply.body as { access: string }).access;
}

interface Collected {
  messages: Record<string, unknown>[];
  closes: { code: number }[];
  opened: boolean;
}

function collect(socket: ReturnType<typeof createDemoSocket>): Collected {
  const out: Collected = { messages: [], closes: [], opened: false };
  socket.onopen = () => {
    out.opened = true;
  };
  socket.onmessage = (event) => out.messages.push(JSON.parse(String(event.data)));
  socket.onclose = (event) => out.closes.push({ code: event.code });
  return out;
}

const ofType = (c: Collected, type: string) => c.messages.filter((m) => m.type === type);

describe("demo websockets", () => {
  beforeEach(() => {
    setStoreFactory(() => buildSeed(Date.now()));
    resetStore();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("observer: sends a snapshot with a summary about once a second, and analysis when detailed", async () => {
    const admin = await token("admin");
    const live = getStore().sessions.find((s) => s.status === "in_progress" && s.live?.loop);
    expect(live).toBeTruthy();
    const socket = createDemoSocket(
      `wss://example.invalid/ws/monitoring/observe/${live?.id}/?token=${admin}&detail=1`,
    );
    const got = collect(socket);
    await vi.advanceTimersByTimeAsync(3300);
    expect(got.opened).toBe(true);
    expect(ofType(got, "connected")[0]).toMatchObject({ scope: "session.observer" });
    const snapshots = ofType(got, "snapshot");
    expect(snapshots.length).toBeGreaterThanOrEqual(2);
    const first = snapshots[0] as { image: string; summary: { exam_behavior_index_pct: number } };
    expect(first.image.startsWith("data:image/svg+xml")).toBe(true);
    expect(first.summary.exam_behavior_index_pct).toBeGreaterThan(30);
    expect(ofType(got, "analysis").length).toBeGreaterThanOrEqual(2);
    const analysis = ofType(got, "analysis")[0] as {
      payload: { metrics: { exam_behavior_index_pct: number } };
    };
    expect(typeof analysis.payload.metrics.exam_behavior_index_pct).toBe("number");
    socket.close();
    await vi.advanceTimersByTimeAsync(10);
    expect(got.closes[0]?.code).toBe(1000);
  });

  it("observer: replies to ping and refuses an examinee", async () => {
    const admin = await token("admin");
    const student = await token("student");
    const live = getStore().sessions.find((s) => s.status === "in_progress" && s.live?.loop);
    const socket = createDemoSocket(`/ws/monitoring/observe/${live?.id}/?token=${admin}`);
    const got = collect(socket);
    await vi.advanceTimersByTimeAsync(100);
    socket.send(JSON.stringify({ type: "ping" }));
    await vi.advanceTimersByTimeAsync(100);
    expect(ofType(got, "pong")).toHaveLength(1);
    socket.close();

    const denied = createDemoSocket(`/ws/monitoring/observe/${live?.id}/?token=${student}`);
    const deniedGot = collect(denied);
    await vi.advanceTimersByTimeAsync(200);
    expect(deniedGot.opened).toBe(false);
    expect(deniedGot.closes[0]?.code).toBe(4404);
  });

  it("examinee: acknowledges frames with an analysis, handles ping and enroll, and follows a proctor's actions", async () => {
    const student = await token("student");
    const admin = await token("admin");
    const store = getStore();
    const exam = store.exams.find((e) => e.title === "Data Structures Midterm");
    const started = await handleDemoRequest(
      {
        method: "POST",
        url: "/api/sessions/start/",
        headers: { Authorization: `Bearer ${student}` },
        body: { exam: exam?.id },
      },
      store,
      Date.now(),
    );
    const sessionId = (started.body as { session: { id: string } }).session.id;
    await handleDemoRequest(
      {
        method: "POST",
        url: `/api/sessions/${sessionId}/begin/`,
        headers: { Authorization: `Bearer ${student}` },
      },
      store,
      Date.now(),
    );

    const socket = createDemoSocket(`/ws/monitoring/${sessionId}/?token=${student}`);
    const got = collect(socket);
    await vi.advanceTimersByTimeAsync(100);
    expect(ofType(got, "connected")[0]).toMatchObject({ session_id: sessionId });

    socket.send(new Blob([new Uint8Array([0xff, 0xd8, 0xff])]));
    await vi.advanceTimersByTimeAsync(100);
    const analysis = ofType(got, "analysis")[0] as {
      payload: {
        face: { count: number; bbox_norm: number[] };
        metrics: { face_presence_pct: number };
      };
    };
    expect(analysis.payload.face.count).toBe(1);
    expect(analysis.payload.face.bbox_norm[3]).toBeGreaterThan(0.15);
    expect(analysis.payload.metrics.face_presence_pct).toBeGreaterThan(40);

    socket.send(JSON.stringify({ type: "ping" }));
    socket.send(JSON.stringify({ type: "enroll", image: "x" }));
    await vi.advanceTimersByTimeAsync(100);
    expect(ofType(got, "pong")).toHaveLength(1);
    expect(ofType(got, "enroll_result")[0]).toMatchObject({ ok: true });

    // A proctor pauses, then terminates.
    await handleDemoRequest(
      {
        method: "POST",
        url: `/api/sessions/${sessionId}/pause/`,
        headers: { Authorization: `Bearer ${admin}` },
        body: { reason: "Hold on" },
      },
      store,
      Date.now(),
    );
    await vi.advanceTimersByTimeAsync(50);
    expect(ofType(got, "session_state").at(-1)).toMatchObject({
      status: "paused",
      pause_reason: "Hold on",
    });

    await handleDemoRequest(
      {
        method: "POST",
        url: `/api/sessions/${sessionId}/terminate/`,
        headers: { Authorization: `Bearer ${admin}` },
      },
      store,
      Date.now(),
    );
    await vi.advanceTimersByTimeAsync(50);
    expect(ofType(got, "session_state").at(-1)).toMatchObject({ status: "terminated" });
    expect(got.closes[0]?.code).toBe(4410);
  });

  it("alerts: emits alerts that also land in the store", async () => {
    const admin = await token("admin");
    const store = getStore();
    const before = store.alerts.length;
    const socket = createDemoSocket(`/ws/monitoring/alerts/?token=${admin}`);
    const got = collect(socket);
    await vi.advanceTimersByTimeAsync(4500);
    expect(ofType(got, "connected")[0]).toMatchObject({ scope: "admin.alerts" });
    const alerts = ofType(got, "alert");
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(
      (alerts[0] as { payload: { session_id: string; severity: string } }).payload.session_id,
    ).toBeTruthy();
    expect(store.alerts.length).toBeGreaterThan(before);
    socket.close();
  });

  it("replaces window.WebSocket for /ws/ URLs only and never opens a real socket for them", async () => {
    const real = vi.fn();
    const target = { WebSocket: real as unknown as typeof WebSocket };
    const restore = installWebSocket(target);
    const admin = await token("admin");
    const fake = new target.WebSocket(
      `wss://prod.example.com/ws/monitoring/alerts/?token=${admin}`,
    );
    expect(real).not.toHaveBeenCalled();
    expect(fake.readyState).toBe(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(fake.readyState).toBe(1);
    const unknown = new target.WebSocket("wss://prod.example.com/ws/unknown/path/");
    const closed: number[] = [];
    unknown.onclose = (e) => closed.push(e.code);
    await vi.advanceTimersByTimeAsync(200);
    expect(closed).toEqual([4404]);
    expect(real).not.toHaveBeenCalled();
    expect(target.WebSocket.OPEN).toBe(1);
    fake.close();
    restore();
    expect(target.WebSocket).toBe(real);
  });
});
