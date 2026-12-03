import { effectiveAccess } from "./access";
/**
 * In-process stand-ins for the three monitoring sockets, so the live feed
 * works with no server. Protocol: backend/features/monitoring/consumers.py.
 *
 *   /ws/monitoring/<session>/          examinee: frames in, analysis out
 *   /ws/monitoring/observe/<session>/  proctor tile / inspector: snapshots + analysis
 *   /ws/monitoring/alerts/             proctor grid: alerts + session_state
 *
 * Any `/ws/` URL is handled here, whatever its origin; an unknown one is
 * closed (4404), never opened for real.
 */
import { headPose, initialsOf, silhouetteSvgDataUrl } from "./art";
import { emitBus, onBus } from "./bus";
import { SYNTHETIC_CAMERA_SEED, isSyntheticCameraActive } from "./camera-state";
import { isStaff } from "./http";
import { raiseLiveAlert, recentAnalysis, rememberAnalysis, sampleAt } from "./live";
import { remainingSeconds } from "./logic";
import { Rng, hashString } from "./prng";
import { type DemoSession, type DemoStore, type DemoUser, getStore } from "./store";
import { userForToken } from "./tokens";
import { examById, fullName, sessionById, userById } from "./views";

const CLOSE_SESSION_EXPIRED = 4408;
const CLOSE_SESSION_TERMINATED = 4410;

/** The server's half of a socket, handed to a behaviour. */
interface ServerSide {
  url: URL;
  isOpen(): boolean;
  send(message: Record<string, unknown>): void;
  close(code: number, reason?: string): void;
}

interface Behaviour {
  onOpen?(): void;
  onMessage?(data: unknown): void;
  dispose(): void;
}

type BehaviourFactory = (server: ServerSide, store: DemoStore) => Behaviour | null;

// --- the fake socket ---------------------------------------------------------------

export class DemoSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;

  readyState = 0;
  readonly url: string;
  readonly protocol = "";
  readonly extensions = "";
  bufferedAmount = 0;
  binaryType: BinaryType = "blob";
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;

  private behaviour: Behaviour | null = null;
  private timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(url: URL, factory: BehaviourFactory, store: DemoStore = getStore()) {
    super();
    this.url = url.href;
    const server: ServerSide = {
      url,
      isOpen: () => this.readyState === DemoSocket.OPEN,
      send: (message) => this.deliver(message),
      close: (code, reason) => this.finish(code, reason ?? ""),
    };
    this.later(() => {
      let behaviour: Behaviour | null;
      try {
        behaviour = factory(server, store);
      } catch (error) {
        console.warn("demo socket failed", error);
        behaviour = null;
      }
      if (!behaviour) {
        this.finish(4404, "Not available in the demo");
        return;
      }
      this.behaviour = behaviour;
      this.readyState = DemoSocket.OPEN;
      this.fire("open", new Event("open"));
      behaviour.onOpen?.();
    }, 30);
  }

  private later(fn: () => void, ms: number): void {
    const handle = setTimeout(() => {
      this.timers.delete(handle);
      fn();
    }, ms);
    this.timers.add(handle);
  }

  private fire(type: "open" | "message" | "close" | "error", event: Event): void {
    const handler = this[`on${type}` as "onopen"] as ((ev: Event) => void) | null;
    try {
      handler?.call(this, event);
    } catch (error) {
      console.error(error);
    }
    this.dispatchEvent(event);
  }

  private deliver(message: Record<string, unknown>): void {
    if (this.readyState !== DemoSocket.OPEN) return;
    this.fire("message", new MessageEvent("message", { data: JSON.stringify(message) }));
  }

  private finish(code: number, reason: string): void {
    if (this.readyState === DemoSocket.CLOSED) return;
    this.readyState = DemoSocket.CLOSED;
    for (const handle of this.timers) clearTimeout(handle);
    this.timers.clear();
    this.behaviour?.dispose();
    this.behaviour = null;
    // Closing is asynchronous in a real socket too.
    setTimeout(() => {
      this.fire("close", new CloseEvent("close", { code, reason, wasClean: code === 1000 }));
    }, 0);
  }

  send(data: unknown): void {
    if (this.readyState === DemoSocket.CONNECTING) {
      throw new DOMException("Still in CONNECTING state.", "InvalidStateError");
    }
    if (this.readyState !== DemoSocket.OPEN) return;
    const behaviour = this.behaviour;
    this.later(() => behaviour?.onMessage?.(data), 10);
  }

  close(code = 1000, reason = ""): void {
    if (this.readyState === DemoSocket.CLOSED || this.readyState === DemoSocket.CLOSING) return;
    this.readyState = DemoSocket.CLOSING;
    this.finish(code, reason);
  }
}

// --- shared helpers -------------------------------------------------------------------

const pickPose = (session: DemoSession, now: number) => {
  const seed = session.live?.seed ?? hashString(session.id) % 900;
  return isSyntheticCameraActive() ? headPose(now, SYNTHETIC_CAMERA_SEED) : headPose(now, seed);
};

function stateMessage(
  session: DemoSession,
  store: DemoStore,
  now: number,
): Record<string, unknown> {
  const exam = examById(store, session.exam_id);
  return {
    type: "session_state",
    session_id: session.id,
    status: session.status,
    time_remaining_seconds: exam ? remainingSeconds(exam, session, now) : null,
    pause_reason: session.pause_reason,
  };
}

function authorise(server: ServerSide, store: DemoStore): DemoUser | null {
  return userForToken(store, server.url.searchParams.get("token"));
}

// --- examinee socket --------------------------------------------------------------------

const examineeSocket: BehaviourFactory = (server, store) => {
  const user = authorise(server, store);
  const parts = server.url.pathname.split("/").filter(Boolean); // ws, monitoring, <id>
  const session = sessionById(store, parts[2] ?? "");
  if (!user || !session) return null;
  if (!isStaff(user) && session.user_id !== user.id) return null;
  const sessionId = session.id;
  const unsubscribe = onBus("session_state", (event) => {
    if (event.session_id !== sessionId) return;
    const current = sessionById(store, sessionId);
    if (!current) return;
    server.send(stateMessage(current, store, Date.now()));
    if (current.status === "terminated") server.close(CLOSE_SESSION_TERMINATED, "terminated");
    else if (current.status === "expired") server.close(CLOSE_SESSION_EXPIRED, "expired");
  });

  const analyse = () => {
    const current = sessionById(store, sessionId);
    if (!current) return;
    if (current.status === "terminated") {
      server.send(stateMessage(current, store, Date.now()));
      server.close(CLOSE_SESSION_TERMINATED, "terminated");
      return;
    }
    if (["expired", "completed", "pending_review"].includes(current.status)) {
      server.send(stateMessage(current, store, Date.now()));
      server.send({ type: "error", message: "session expired" });
      server.close(CLOSE_SESSION_EXPIRED, "expired");
      return;
    }
    const now = Date.now();
    const { analysis } = sampleAt(current, now, {
      paused: current.status === "paused",
      pose: pickPose(current, now),
    });
    rememberAnalysis(sessionId, analysis, now);
    server.send({ type: "analysis", payload: analysis });
  };

  return {
    onOpen() {
      server.send({ type: "connected", session_id: sessionId, pipeline_mode: "demo" });
    },
    onMessage(data) {
      if (typeof data === "string") {
        let message: { type?: string } = {};
        try {
          message = JSON.parse(data) as { type?: string };
        } catch {
          server.send({ type: "error", message: "invalid message" });
          return;
        }
        if (message.type === "ping") server.send({ type: "pong" });
        else if (message.type === "enroll") {
          server.send({
            type: "enroll_result",
            ok: true,
            enrolled: true,
            message: "Reference face captured.",
          });
        } else if (message.type === "frame") analyse();
        else server.send({ type: "error", message: `unknown message type '${message.type}'` });
        return;
      }
      // Binary frame (a JPEG blob): the content is not inspected in the demo.
      analyse();
    },
    dispose: unsubscribe,
  };
};

// --- observer socket ----------------------------------------------------------------------

const observerSocket: BehaviourFactory = (server, store) => {
  const user = authorise(server, store);
  const parts = server.url.pathname.split("/").filter(Boolean); // ws, monitoring, observe, <id>
  const session = sessionById(store, parts[3] ?? "");
  if (!user || !session || !isStaff(user)) return null;
  if (!effectiveAccess(store, user).modules.monitoring) return null;
  const detail = ["1", "true"].includes(server.url.searchParams.get("detail") ?? "0");
  const sessionId = session.id;
  const owner = userById(store, session.user_id);
  const initials = initialsOf(owner ? fullName(owner) : "?");
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let lastStatus = session.status;

  const tick = () => {
    if (stopped) return;
    const current = sessionById(store, sessionId);
    if (current) {
      const now = Date.now();
      if (current.status !== lastStatus) {
        lastStatus = current.status;
        server.send(stateMessage(current, store, now));
      }
      const live = current.status === "in_progress" || current.status === "paused";
      if (live) {
        const paused = current.status === "paused";
        const pose = pickPose(current, now);
        const fromExaminee = recentAnalysis(sessionId, now);
        const sample = sampleAt(current, now, { paused, pose });
        const analysis = fromExaminee ?? sample.analysis;
        const seed = current.live?.seed ?? hashString(current.id) % 900;
        const summary = {
          exam_behavior_index_pct: analysis.exam_behavior_index_pct ?? sample.ebi,
          face_presence_pct: analysis.metrics.face_presence_pct,
        };
        const image = silhouetteSvgDataUrl({ tMs: now, seed, initials, dim: paused });
        if (detail) server.send({ type: "analysis", payload: analysis, session_id: sessionId });
        server.send({ type: "snapshot", image, session_id: sessionId, summary });
      }
    }
    timer = setTimeout(tick, 1000);
  };

  const offState = onBus("session_state", (event) => {
    if (event.session_id !== sessionId) return;
    const current = sessionById(store, sessionId);
    if (current) {
      lastStatus = current.status;
      server.send(stateMessage(current, store, Date.now()));
    }
  });
  const offAlert = onBus("alert", (event) => {
    if (event.session_id === sessionId) server.send({ type: "alert", payload: event.payload });
  });

  return {
    onOpen() {
      server.send({ type: "connected", scope: "session.observer", session_id: sessionId });
      // Stagger tiles so they do not all repaint on the same frame.
      timer = setTimeout(tick, 120 + (hashString(sessionId) % 600));
    },
    onMessage(data) {
      if (typeof data !== "string") return;
      try {
        if ((JSON.parse(data) as { type?: string }).type === "ping") server.send({ type: "pong" });
      } catch {
        /* ignore */
      }
    },
    dispose() {
      stopped = true;
      if (timer) clearTimeout(timer);
      offState();
      offAlert();
    },
  };
};

// --- alerts socket ---------------------------------------------------------------------------

let alertFeedUsers = 0;
let alertFeedTimer: ReturnType<typeof setTimeout> | null = null;
let alertRng: Rng | null = null;

function scheduleAlert(store: DemoStore, first: boolean): void {
  const rng = alertRng ?? new Rng("live-alert-feed");
  alertRng = rng;
  const delay = first ? 3500 : rng.int(6000, 13000);
  alertFeedTimer = setTimeout(() => {
    const raised = raiseLiveAlert(store, rng);
    if (raised) {
      const { alert, session } = raised;
      const user = userById(store, session.user_id);
      const payload = {
        type: alert.alert_type,
        alert_type: alert.alert_type,
        severity: alert.severity,
        message: alert.message,
        metric_pct: alert.metric_pct,
        resolved: false,
        session_id: session.id,
        user_id: session.user_id,
        user: user ? fullName(user) : "",
      };
      emitBus("alert", { session_id: session.id, payload });
    }
    if (alertFeedUsers > 0) scheduleAlert(store, false);
  }, delay);
}

function retainAlertFeed(store: DemoStore): () => void {
  alertFeedUsers += 1;
  if (alertFeedUsers === 1) scheduleAlert(store, true);
  return () => {
    alertFeedUsers = Math.max(0, alertFeedUsers - 1);
    if (alertFeedUsers === 0 && alertFeedTimer) {
      clearTimeout(alertFeedTimer);
      alertFeedTimer = null;
    }
  };
}

const alertsSocket: BehaviourFactory = (server, store) => {
  const user = authorise(server, store);
  if (!user || !isStaff(user)) return null;
  if (!effectiveAccess(store, user).modules.monitoring) return null;
  const release = retainAlertFeed(store);
  const offAlert = onBus("alert", (event) =>
    server.send({ type: "alert", payload: event.payload }),
  );
  const offState = onBus("session_state", (event) => {
    const current = sessionById(store, event.session_id);
    if (current) server.send(stateMessage(current, store, Date.now()));
  });
  return {
    onOpen() {
      server.send({ type: "connected", scope: "admin.alerts" });
    },
    onMessage(data) {
      if (typeof data !== "string") return;
      try {
        if ((JSON.parse(data) as { type?: string }).type === "ping") server.send({ type: "pong" });
      } catch {
        /* ignore */
      }
    },
    dispose() {
      release();
      offAlert();
      offState();
    },
  };
};

// --- routing + install --------------------------------------------------------------------------

function factoryFor(url: URL): BehaviourFactory {
  const path = url.pathname.replace(/\/+$/, "");
  if (/^\/ws\/monitoring\/alerts$/.test(path)) return alertsSocket;
  if (/^\/ws\/monitoring\/observe\/[^/]+$/.test(path)) return observerSocket;
  if (/^\/ws\/monitoring\/[^/]+$/.test(path)) return examineeSocket;
  return () => null;
}

export function isDemoSocketPath(pathname: string): boolean {
  return pathname === "/ws" || pathname.startsWith("/ws/");
}

/** Create the fake socket for a `/ws/` URL (exported for tests). */
export function createDemoSocket(rawUrl: string, store: DemoStore = getStore()): DemoSocket {
  const base = typeof location !== "undefined" ? location.href : "http://localhost/";
  const url = new URL(rawUrl, base);
  return new DemoSocket(url, factoryFor(url), store);
}

/** Replace `window.WebSocket`; returns a function that restores the original. */
export function installWebSocket(target: { WebSocket: typeof WebSocket } = window): () => void {
  const Real = target.WebSocket;
  const DemoWebSocket = function DemoWebSocket(
    this: unknown,
    url: string | URL,
    protocols?: string | string[],
  ) {
    const base = typeof location !== "undefined" ? location.href : "http://localhost/";
    let parsed: URL | null = null;
    try {
      parsed = new URL(String(url), base);
    } catch {
      parsed = null;
    }
    if (parsed && isDemoSocketPath(parsed.pathname)) return createDemoSocket(parsed.href);
    return new Real(url, protocols);
  } as unknown as typeof WebSocket;
  Object.assign(DemoWebSocket, {
    CONNECTING: 0,
    OPEN: 1,
    CLOSING: 2,
    CLOSED: 3,
    prototype: Real.prototype,
  });
  target.WebSocket = DemoWebSocket;
  return () => {
    target.WebSocket = Real;
  };
}
