// The page side of a render. Videos are registered with registerVideos(); the host (Node, over the DevTools
// protocol) then calls window.__engine.select / mount / frame. frame(n) resolves only when frame n is committed,
// every wait() is closed, fonts are ready and pictures are decoded, so a capture right after it is exact.
import React from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import { ClockRoot, type VideoInfo } from "./clock";
import { fail, openWaits, settled, takeFailure } from "./ready";

export type Metadata = { width: number; height: number; fps: number; durationInFrames: number; props?: Record<string, unknown> };
export type VideoDef<P extends Record<string, unknown> = Record<string, unknown>> = {
  id: string;
  component: React.ComponentType<P>;
  width?: number;
  height?: number;
  fps?: number;
  durationInFrames?: number;
  defaultProps?: P;
  /** computes size, fps, length (and optionally final props) from the props; may be async */
  metadata?: (args: { props: P; defaultProps: P }) => Partial<Metadata> | Promise<Partial<Metadata>>;
};

const registry = new Map<string, VideoDef<any>>();

/** Registers videos the host can render. Calling it again adds or replaces videos by id. */
export function registerVideos(defs: VideoDef<any>[]) {
  for (const d of defs) {
    if (!/^[A-Za-z0-9-_]+$/.test(d.id)) throw new Error(`video id "${d.id}" may only use letters, digits, - and _`);
    registry.set(d.id, d);
  }
}

async function select(id: string, input: Record<string, unknown> = {}): Promise<VideoInfo & { component: React.ComponentType<any> }> {
  const def = registry.get(id);
  if (!def) throw new Error(`no video "${id}" (registered: ${[...registry.keys()].join(", ") || "none"})`);
  const defaultProps = (def.defaultProps ?? {}) as Record<string, unknown>;
  let props = { ...defaultProps, ...input };
  const base: Partial<Metadata> = { width: def.width, height: def.height, fps: def.fps, durationInFrames: def.durationInFrames };
  const extra = def.metadata ? await def.metadata({ props, defaultProps }) : {};
  const m = { ...base, ...extra };
  if (extra.props) props = extra.props;
  for (const k of ["width", "height", "fps", "durationInFrames"] as const) {
    const v = m[k];
    if (typeof v !== "number" || !(v > 0) || !Number.isFinite(v)) throw new Error(`video "${id}": ${k} must be a positive number (got ${v})`);
  }
  if (!Number.isInteger(m.durationInFrames)) throw new Error(`video "${id}": durationInFrames must be a whole number (got ${m.durationInFrames})`);
  return { id, width: m.width!, height: m.height!, fps: m.fps!, durationInFrames: m.durationInFrames!, defaultProps, props, component: def.component };
}

let root: Root | null = null;
let current: (VideoInfo & { component: React.ComponentType<any> }) | null = null;

function draw(frame: number) {
  const v = current!;
  const C = v.component;
  flushSync(() =>
    root!.render(
      <div id="__engine-stage" style={{ position: "absolute", left: 0, top: 0, width: v.width, height: v.height, overflow: "hidden" }}>
        <ClockRoot frame={frame} video={v}>
          <C {...v.props} />
        </ClockRoot>
      </div>,
    ),
  );
}

const macrotask = () => new Promise<void>((r) => setTimeout(r, 0));

declare global {
  interface Window {
    __engine: any;
  }
}

window.__engine = {
  list: () => [...registry.keys()],
  async select(id: string, input?: Record<string, unknown>) {
    const v = await select(id, input);
    return { id: v.id, width: v.width, height: v.height, fps: v.fps, durationInFrames: v.durationInFrames, props: v.props };
  },
  async mount(id: string, input?: Record<string, unknown>) {
    current = await select(id, input);
    const el = document.getElementById("root")!;
    if (!root) root = createRoot(el, { onUncaughtError: (e) => fail(e instanceof Error ? e : new Error(String(e))), onRecoverableError: () => {} });
    document.body.style.width = `${current.width}px`;
    document.body.style.height = `${current.height}px`;
    return { width: current.width, height: current.height, fps: current.fps, durationInFrames: current.durationInFrames };
  },
  /** Renders frame n and resolves when it is ready to capture. Rejects with the cause and the frame number. */
  async frame(n: number) {
    if (!current) throw new Error("frame() before mount()");
    try {
      const early = takeFailure();
      if (early) throw early;
      draw(n);
      await macrotask(); // passive effects of this commit
      await settled();
      await document.fonts.ready;
      await settled();
      return n;
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      throw new Error(`frame ${n} of "${current.id}": ${err.message}${err.stack ? `\n${err.stack}` : ""}`);
    }
  },
  openWaits,
};
