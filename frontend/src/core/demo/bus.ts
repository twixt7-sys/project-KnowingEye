/**
 * In-page stand-in for the channel layer: handlers publish (a proctor paused a
 * session, an alert was raised) and the fake sockets subscribe.
 */

export interface SessionStateEvent {
  session_id: string;
  status: string;
  time_remaining_seconds: number | null;
  pause_reason: string;
}

export interface AlertEvent {
  session_id: string;
  payload: Record<string, unknown>;
}

interface Events {
  session_state: SessionStateEvent;
  alert: AlertEvent;
}

type Listener<K extends keyof Events> = (payload: Events[K]) => void;

const listeners: { [K in keyof Events]: Set<Listener<K>> } = {
  session_state: new Set(),
  alert: new Set(),
};

export function onBus<K extends keyof Events>(type: K, listener: Listener<K>): () => void {
  listeners[type].add(listener);
  return () => {
    listeners[type].delete(listener);
  };
}

export function emitBus<K extends keyof Events>(type: K, payload: Events[K]): void {
  for (const listener of [...listeners[type]]) {
    try {
      listener(payload);
    } catch (error) {
      console.warn("demo bus listener failed", error);
    }
  }
}
