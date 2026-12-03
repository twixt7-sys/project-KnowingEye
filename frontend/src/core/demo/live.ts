/**
 * Live-feed simulation: drifting behaviour metrics, face boxes and alerts for
 * running sessions. Pure functions of (session, time) so tiles, the inspector
 * and the examinee's own dock all agree with each other.
 */
import type { AlertRow, FrameAlert, FrameAnalysis } from "@/shared/types/api";
import { faceBox, headPose } from "./art";
import { isoAt } from "./logic";
import { type Rng, clamp, hashString, round1 } from "./prng";
import { alertMessageFor, severityFor } from "./seed";
import type { BehaviorEventType, DemoSession, DemoStore } from "./store";

const wave = (t: number, period: number, phase: number) =>
  Math.sin((t / period) * Math.PI * 2 + phase);

export interface LiveSignals {
  lookingAway: boolean;
  noFace: boolean;
  identityDip: boolean;
}

function profileOf(session: DemoSession): { base: number; seed: number } {
  if (session.live) return { base: session.live.baseEbi, seed: session.live.seed };
  return { base: session.ebi_average ?? 86, seed: hashString(session.id) % 997 };
}

export function signalsAt(base: number, seed: number, tMs: number): LiveSignals {
  const awayPeriod = 32_000 + Math.max(0, base - 60) * 2_400;
  const lookingAway = (tMs + seed * 7_919) % awayPeriod < 5_000;
  const noFace = base < 76 && (tMs + seed * 3_203) % 71_000 < 3_000;
  const identityDip = base < 68 && (tMs + seed * 1_117) % 83_000 < 4_000;
  return { lookingAway, noFace, identityDip };
}

export interface LiveSample {
  analysis: FrameAnalysis;
  ebi: number;
  signals: LiveSignals;
}

let frameCounter = 0;

/** One analysed frame for a running session at wall-clock time `tMs`. */
export function sampleAt(
  session: DemoSession,
  tMs: number,
  opts: { paused?: boolean; pose?: ReturnType<typeof headPose> } = {},
): LiveSample {
  const { base, seed } = profileOf(session);
  const signals = signalsAt(base, seed, tMs);
  const drift = wave(tMs, 41_000, seed) * 4 + wave(tMs, 9_700, seed * 2) * 2.2;

  const facePresence = signals.noFace ? 4 : clamp(base + 6 + drift * 0.5, 70, 100);
  const gaze = signals.lookingAway
    ? clamp(36 + wave(tMs, 1_300, seed) * 6, 24, 48)
    : clamp(base + 5 + drift, 62, 100);
  const posture = signals.noFace ? 10 : clamp(base + 1 + wave(tMs, 17_000, seed + 1) * 4, 55, 100);
  const identity = signals.identityDip
    ? 52
    : clamp(base + 4 + wave(tMs, 23_000, seed + 2) * 3, 60, 100);

  const comps = [facePresence, identity, posture, gaze].map(round1) as [
    number,
    number,
    number,
    number,
  ];
  const ebi = round1(comps.reduce((a, b) => a + b, 0) / 4);
  const threshold = 50;
  const flagged: string[] = [];
  if (comps[0] < threshold) flagged.push("face_presence");
  if (comps[3] < threshold) flagged.push("gaze_focus");
  if (comps[2] < threshold) flagged.push("posture");
  if (comps[1] < threshold) flagged.push("identity");

  const alerts: FrameAlert[] = [];
  if (!opts.paused) {
    if (signals.noFace) {
      alerts.push({
        type: "no_face",
        severity: "medium",
        message: alertMessageFor("no_face"),
        metric_pct: comps[0],
      });
    }
    if (signals.identityDip) {
      alerts.push({
        type: "identity_mismatch",
        severity: "high",
        message: alertMessageFor("identity_mismatch"),
        metric_pct: comps[1],
      });
    }
    if (signals.lookingAway) {
      alerts.push({
        type: "looking_away",
        severity: "medium",
        message: alertMessageFor("looking_away"),
        metric_pct: comps[3],
      });
    }
  }

  const pose = opts.pose ?? headPose(tMs, seed);
  const box = faceBox(pose);
  const W = 480;
  const H = 360;
  frameCounter += 1;
  const analysis: FrameAnalysis = {
    frame_index: frameCounter,
    frame_size: [W, H],
    face: {
      count: signals.noFace ? 0 : 1,
      head_yaw_deg: signals.noFace
        ? null
        : round1(
            signals.lookingAway
              ? 28 * Math.sign(wave(tMs, 9_000, seed)) || 28
              : wave(tMs, 5_300, seed) * 5,
          ),
      head_pitch_deg: signals.noFace ? null : round1(wave(tMs, 6_100, seed + 3) * 4),
      bbox: signals.noFace
        ? null
        : [
            Math.round(box[0] * W),
            Math.round(box[1] * H),
            Math.round(box[2] * W),
            Math.round(box[3] * H),
          ],
      bbox_norm: signals.noFace ? null : box.map((n) => Math.round(n * 1000) / 1000),
      identity_distance: Math.round((100 - identity) * 10) / 1000,
    },
    posture: {
      detected: !signals.noFace,
      shoulder_tilt_ratio: signals.noFace
        ? null
        : Math.round((0.04 + wave(tMs, 12_000, seed) * 0.02) * 1000) / 1000,
      spine_lean_ratio: signals.noFace
        ? null
        : Math.round((0.08 + wave(tMs, 15_000, seed) * 0.03) * 1000) / 1000,
      guide_status: signals.noFace ? "no_pose" : "ok",
      posture_compliance_pct: comps[2],
    },
    metrics: {
      face_presence_pct: comps[0],
      gaze_focus_pct: comps[3],
      posture_compliance_pct: comps[2],
      identity_match_pct: comps[1],
      overall_compliance_pct: ebi,
      exam_behavior_index_pct: ebi,
      ebi_indicator_count: 4,
      ebi_components: {
        face_presence: comps[0],
        face_identity: comps[1],
        upper_body_presence: comps[2],
        looking_away_compliance: comps[3],
      },
      alert_threshold_pct: threshold,
      flagged_metrics: flagged,
      all_compliant: flagged.length === 0,
    },
    overall_compliance_pct: ebi,
    exam_behavior_index_pct: ebi,
    behavior_score: Math.round((ebi / 100) * 10000) / 10000,
    alerts,
  };
  return { analysis, ebi, signals };
}

/** The Exam Behavior Index a running session reads right now (for list rows). */
export function currentEbi(session: DemoSession, tMs: number): number | null {
  if (session.status === "in_progress" && session.live) return sampleAt(session, tMs).ebi;
  if (session.status === "paused" && session.live) return round1(session.live.baseEbi + 2);
  return session.ebi_average;
}

/** The newest analysis the examinee's own socket produced, so a proctor's tile mirrors it. */
const latest = new Map<string, { analysis: FrameAnalysis; at: number }>();

export function rememberAnalysis(
  sessionId: string,
  analysis: FrameAnalysis,
  at = Date.now(),
): void {
  latest.set(sessionId, { analysis, at });
}

export function recentAnalysis(
  sessionId: string,
  now = Date.now(),
  maxAgeMs = 4_000,
): FrameAnalysis | null {
  const hit = latest.get(sessionId);
  return hit && now - hit.at <= maxAgeMs ? hit.analysis : null;
}

/**
 * Raise one more alert on a running seeded session: records it in the store
 * (so the bell and lists pick it up) and returns it for broadcasting.
 */
export function raiseLiveAlert(
  store: DemoStore,
  rng: Rng,
  now = Date.now(),
): { alert: AlertRow; session: DemoSession } | null {
  const candidates = store.sessions.filter(
    (s) => s.status === "in_progress" && s.live && s.live.loop,
  );
  if (!candidates.length) return null;
  // Lower-scoring sessions misbehave more often.
  const weighted = candidates.flatMap((s) => {
    const weight = Math.max(1, Math.round((100 - (s.live?.baseEbi ?? 85)) / 6));
    return Array.from({ length: weight }, () => s);
  });
  const session = rng.pick(weighted);
  const types: BehaviorEventType[] = [
    "looking_away",
    "looking_away",
    "bad_posture",
    "no_face",
    "suspicious_pattern",
    "leaving_seat",
  ];
  const type = rng.pick(types);
  const user = store.users.find((u) => u.id === session.user_id);
  const exam = store.exams.find((e) => e.id === session.exam_id);
  const alert: AlertRow = {
    id: `live-${++store.seq.alert}-${session.id.slice(0, 6)}`,
    session: session.id,
    session_user: user?.username ?? "",
    exam_title: exam?.title ?? "",
    alert_type: type,
    severity: severityFor(type, rng),
    message: alertMessageFor(type),
    metric_pct: Math.round(rng.float(25, 62)),
    resolved: false,
    created_at: isoAt(now),
  };
  store.alerts.push(alert);
  session.events[type] = (session.events[type] ?? 0) + 1;
  if (session.live) session.live.extraEvents += 1;
  return { alert, session };
}
