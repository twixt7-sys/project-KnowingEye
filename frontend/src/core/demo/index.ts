/**
 * Demo mode: a built-in API, live feed and camera so the app runs with no
 * backend. Enabled at build time with `VITE_DEMO_MODE=true`; loaded with a
 * dynamic import from `main.tsx` so none of this is in a normal build's
 * entry bundle.
 */
import { installCamera } from "./camera";
import { installFetchInterceptor, type InterceptorOptions } from "./interceptor";
import { buildSeed } from "./seed";
import { getStore, resetStore, setStoreFactory } from "./store";
import { installWebSocket } from "./ws";

export interface DemoOptions extends InterceptorOptions {
  /** Skip wrapping `getUserMedia` (tests). */
  camera?: boolean;
}

/** Marker string that proves the demo code is (not) in a bundle. */
export const DEMO_BUNDLE_MARKER = "knowing-eye-demo-bundle-marker";

let uninstall: (() => void) | null = null;

/** Install the fetch interceptor, fake WebSockets and camera fallback. Idempotent. */
export async function installDemo(options: DemoOptions = {}): Promise<() => void> {
  if (uninstall) return uninstall;
  setStoreFactory(() => buildSeed());
  getStore();
  (globalThis as Record<string, unknown>).__KNOWING_EYE_DEMO__ = DEMO_BUNDLE_MARKER;
  const restores = [
    installFetchInterceptor(options),
    installWebSocket(),
    ...(options.camera === false ? [] : [installCamera()]),
  ];
  uninstall = () => {
    for (const restore of restores.reverse()) restore();
    uninstall = null;
  };
  return uninstall;
}

export { getStore, resetStore };
