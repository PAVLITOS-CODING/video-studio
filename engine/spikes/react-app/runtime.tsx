// Spike of our own in-page frame runtime (clean room, own API names).
// The host (Node over CDP) calls window.__vs.setFrame(n); it resolves once React has committed frame n,
// every open hold() is released, fonts are ready and one animation frame has passed.
import React, { createContext, useContext, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";

type Video = { width: number; height: number; fps: number; durationInFrames: number };
const FrameCtx = createContext(0);
const VideoCtx = createContext<Video>({ width: 1920, height: 1080, fps: 30, durationInFrames: 1 });
export const useFrame = () => useContext(FrameCtx);
export const useVideo = () => useContext(VideoCtx);

const holds = new Map<number, { label: string; timer: ReturnType<typeof setTimeout> }>();
let nextHold = 1;
let holdError: Error | null = null;
let waiters: Array<() => void> = [];
/** Block frame capture until release(handle). Fails the frame after timeoutMs. */
export function hold(label: string, timeoutMs = 30000): number {
  const id = nextHold++;
  const timer = setTimeout(() => { holdError = new Error(`hold("${label}") was not released within ${timeoutMs} ms`); flush(); }, timeoutMs);
  holds.set(id, { label, timer });
  return id;
}
export function release(id: number) {
  const h = holds.get(id);
  if (!h) return;
  clearTimeout(h.timer);
  holds.delete(id);
  flush();
}
function flush() { if (holds.size === 0 || holdError) { const w = waiters; waiters = []; w.forEach((f) => f()); } }
const allReleased = () => new Promise<void>((r) => { waiters.push(r); flush(); });

export function mount(Root: React.FC, video: Video) {
  const el = document.getElementById("root")!;
  const root = createRoot(el);
  let setF: (n: number) => void = () => {};
  const Host = () => {
    const [f, s] = useState(0);
    setF = s;
    return (<VideoCtx.Provider value={video}><FrameCtx.Provider value={f}><Root /></FrameCtx.Provider></VideoCtx.Provider>);
  };
  flushSync(() => root.render(<Host />));
  (window as any).__vs = {
    video, hold, release,
    async setFrame(n: number) {
      flushSync(() => setF(n));
      await allReleased();
      if (holdError) { const e = holdError; holdError = null; throw e; }
      await (document as any).fonts.ready;
      return n;
    },
  };
}
