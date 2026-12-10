// "Is this frame ready to be captured?" Anything that loads (pictures, video frames, fonts, 3D scenes) opens a
// wait() and closes it with resume(). The host captures a frame only when every wait is closed. A wait that is not
// closed within its timeout, abort(), or an uncaught error fails the frame with a message naming the cause.

type Wait = { label: string; timer: ReturnType<typeof setTimeout> | null; since: number };
const waits = new Map<number, Wait>();
let nextId = 1;
let failure: Error | null = null;
let listeners: Array<() => void> = [];

function notify() {
  if (waits.size && !failure) return;
  const l = listeners;
  listeners = [];
  for (const f of l) f();
}

export const DEFAULT_WAIT_MS = 30000;

/** Keeps the current frame from being captured until resume(id). Fails the render after `timeoutMs`. */
export function wait(label = "unnamed", opts: { timeoutMs?: number } = {}): number {
  const id = nextId++;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_WAIT_MS;
  const timer =
    timeoutMs === Infinity
      ? null
      : setTimeout(() => {
          if (!waits.has(id)) return;
          fail(new Error(`wait("${label}") was still open after ${timeoutMs} ms`));
        }, timeoutMs);
  waits.set(id, { label, timer, since: Date.now() });
  return id;
}

/** Closes a wait opened by wait(). Closing an unknown or already closed id does nothing. */
export function resume(id: number | null | undefined) {
  if (id == null) return;
  const w = waits.get(id);
  if (!w) return;
  if (w.timer) clearTimeout(w.timer);
  waits.delete(id);
  // let React commit whatever the resume belongs to before the frame counts as ready
  setTimeout(notify, 0);
}

/** Fails the render now with this error. */
export function abort(err: unknown): never | void {
  fail(err instanceof Error ? err : new Error(String(err)));
}

export function fail(err: Error) {
  if (!failure) failure = err;
  notify();
}

export const openWaits = () => [...waits.values()].map((w) => w.label);

/** Resolves when no wait is open (or rejects with the first failure). */
export function settled(): Promise<void> {
  return new Promise((resolve, reject) => {
    const check = () => {
      if (failure) {
        const e = failure;
        failure = null;
        reject(e);
      } else if (waits.size === 0) resolve();
      else listeners.push(check);
    };
    check();
  });
}

/** Throws (and clears) a failure recorded while nothing was waiting. */
export function takeFailure(): Error | null {
  const e = failure;
  failure = null;
  return e;
}

if (typeof window !== "undefined") {
  window.addEventListener("error", (e) => fail(e.error instanceof Error ? e.error : new Error(e.message)));
  window.addEventListener("unhandledrejection", (e) => fail(e.reason instanceof Error ? e.reason : new Error(String(e.reason))));
}
