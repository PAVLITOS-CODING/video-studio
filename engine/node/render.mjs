// Render orchestration: bundle -> local server -> browser tabs that draw frames on demand -> FFmpeg.
// Frames are spread over `concurrency` tabs (TECHNICAL_DECISIONS.md, D5), captured as JPEG through BeginFrame
// control (D1) and written to the encoder strictly in order. Any failure or cancel stops everything, removes the
// partial file and rejects with a message naming the cause and the frame (contract from specs/core-render.md).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { launch, openTab } from "./browser.mjs";
import { bundle } from "./bundle.mjs";
import { startEncoder } from "./encode.mjs";
import { startServer } from "./server.mjs";
import { spawn } from "node:child_process";

const noop = () => {};

/** Default number of tabs: half the CPU threads, at least 1, at most 6 (measured in D5). */
export function defaultConcurrency() {
  return Math.max(1, Math.min(6, Math.floor((os.availableParallelism?.() ?? os.cpus().length) / 2)));
}

export class RenderCancelled extends Error {
  constructor() {
    super("the render was cancelled");
    this.name = "RenderCancelled";
  }
}

/**
 * Starts the shared pieces: a bundle (unless given) and the local server. Every worker gets its own browser
 * process: several frame-controlled tabs inside one browser hang (EXP-ENG-CONC in TECHNICAL_DECISIONS.md, D5).
 */
async function session({ entry, bundleDir, publicDir, gl }) {
  const b = bundleDir ? { dir: bundleDir, cleanup: noop, ms: 0 } : await bundle(entry);
  const server = await startServer({ bundleDir: b.dir, publicDir });
  const browsers = new Set();
  return {
    bundleMs: b.ms,
    server,
    /** A new browser with one frame-controlled tab on the bundle's page. Closed with tab.close(). */
    async tab({ width, height, transparent, shot = null }) {
      const browser = await launch({ width, height, gl });
      browsers.add(browser);
      try {
        const t = await openTab(browser, { width, height, transparent, shot });
        await t.goto(server.url + "/index.html");
        if (t.errors.length) throw new Error("the video code failed while loading: " + t.errors[0].split("\n").slice(0, 3).join("\n"));
        const close = t.close;
        t.close = async () => {
          await close().catch(noop);
          browsers.delete(browser);
          await browser.close().catch(noop);
        };
        return t;
      } catch (e) {
        browsers.delete(browser);
        await browser.close().catch(noop);
        throw e;
      }
    },
    async close() {
      await Promise.all([...browsers].map((br) => br.close().catch(noop)));
      browsers.clear();
      await server.close().catch(noop);
      b.cleanup();
    },
  };
}

/** Size, fps, length and final props of a registered video. */
export async function selectVideo({ entry, bundleDir, publicDir, id, props = {} }) {
  const s = await session({ entry, bundleDir, publicDir });
  try {
    const t = await s.tab({ width: 640, height: 360 });
    return await t.eval(`__engine.select(${JSON.stringify(id)}, ${JSON.stringify(props)})`);
  } finally {
    await s.close();
  }
}

async function prepareTab(s, id, props, meta, transparent, shot) {
  const t = await s.tab({ width: meta.width, height: meta.height, transparent, shot });
  await t.eval(`__engine.mount(${JSON.stringify(id)}, ${JSON.stringify(props)})`, { pumpMs: 50 });
  return t;
}

const frameCall = (n) => `__engine.frame(${n})`;

/**
 * A worker: one browser with one prepared tab. draw(f) renders frame f and returns its picture. If the browser gives
 * no picture (rare, seen only while the machine was busy with other work), the worker starts a fresh browser and
 * draws the same frame again, at most twice per frame; every restart is recorded in `restarts`.
 */
async function makeWorker(s, id, props, meta, transparent, shot, log) {
  const w = {
    tab: await prepareTab(s, id, props, meta, transparent, shot),
    fallbacks: 0,
    async draw(f) {
      for (let attempt = 0; ; attempt++) {
        try {
          await w.tab.eval(frameCall(f), { pumpMs: 200 });
          return await w.tab.capture(shot);
        } catch (e) {
          if (!e.noPicture || attempt >= 2) throw e;
          log.push(`frame ${f}: ${e.message}`);
          w.fallbacks += w.tab.stats.fallbacks;
          await w.tab.close().catch(noop);
          w.tab = await prepareTab(s, id, props, meta, transparent, shot);
        }
      }
    },
    totalFallbacks: () => w.fallbacks + w.tab.stats.fallbacks,
  };
  return w;
}

/**
 * Renders a video to an H.264 mp4.
 * options: entry | bundleDir, publicDir, id, props, output, concurrency, jpegQuality (90), crf (16), preset, encoder
 * ("x264" | "qsv"), frameRange [first, last], onProgress({ stage, renderedFrames, encodedFrames, totalFrames, progress }),
 * signal (AbortSignal), gl ("software" (default) | "swiftshader" | "gpu", see browser.mjs GL_FLAGS).
 */
export async function renderVideo(o) {
  const { id, props = {}, output, jpegQuality = 90, onProgress = noop, signal } = o;
  if (!output) throw new Error("renderVideo: output is required");
  const t0 = performance.now();
  onProgress({ stage: "prepare", renderedFrames: 0, encodedFrames: 0, totalFrames: 0, progress: 0 });
  const s = await session(o);
  const tmpOut = path.join(path.dirname(output), `.${path.basename(output)}.part${path.extname(output)}`);
  let encoder = null;
  const workers = [];
  const restarts = [];
  let stop = null; // first error or cancel
  const onAbort = () => (stop ??= new RenderCancelled());
  signal?.addEventListener("abort", onAbort);
  try {
    if (signal?.aborted) throw new RenderCancelled();
    const probe = await s.tab({ width: 640, height: 360 });
    const meta = await probe.eval(`__engine.select(${JSON.stringify(id)}, ${JSON.stringify(props)})`);
    await probe.close();
    const first = o.frameRange?.[0] ?? 0;
    const last = o.frameRange?.[1] ?? meta.durationInFrames - 1;
    if (!(first >= 0 && last < meta.durationInFrames && first <= last)) throw new Error(`frameRange [${first}, ${last}] is outside 0…${meta.durationInFrames - 1}`);
    const total = last - first + 1;
    const n = Math.max(1, Math.min(o.concurrency ?? defaultConcurrency(), total));
    const shot = { format: "jpeg", quality: jpegQuality, optimizeForSpeed: true };
    const ready = await Promise.all(Array.from({ length: n }, () => makeWorker(s, id, meta.props, meta, false, shot, restarts)));
    workers.push(...ready);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    encoder = startEncoder({ output: tmpOut, fps: meta.fps, input: "mjpeg", encoder: o.encoder, crf: o.crf, preset: o.preset });

    let next = first;
    let rendered = 0;
    let encoded = 0;
    const done = new Map(); // frame -> jpeg, waiting for its turn
    let writeAt = first;
    let wake = noop;
    const maxAhead = n * 4;
    const report = (stage) => onProgress({ stage, renderedFrames: rendered, encodedFrames: encoded, totalFrames: total, progress: (rendered + encoded) / (2 * total) });

    const worker = async (w) => {
      while (!stop && next <= last) {
        const f = next++;
        while (!stop && f - writeAt > maxAhead) await new Promise((r) => setTimeout(r, 5));
        if (stop) return;
        done.set(f, await w.draw(f));
        rendered++;
        report("render");
        wake();
      }
    };
    const writer = async () => {
      while (writeAt <= last) {
        if (stop) return;
        const buf = done.get(writeAt);
        if (!buf) {
          await new Promise((r) => {
            wake = r;
            setTimeout(r, 50);
          });
          continue;
        }
        done.delete(writeAt);
        await encoder.write(buf);
        writeAt++;
        encoded++;
        report("encode");
      }
    };
    const guard = (p) => p.catch((e) => (stop ??= e));
    await Promise.all([...workers.map((w) => guard(worker(w))), guard(writer())]);
    if (stop) throw stop;
    onProgress({ stage: "finish", renderedFrames: rendered, encodedFrames: encoded, totalFrames: total, progress: 1 });
    await encoder.finish();
    encoder = null;
    fs.renameSync(tmpOut, output);
    return { output, frames: total, width: meta.width, height: meta.height, fps: meta.fps, concurrency: n, ms: Math.round(performance.now() - t0), bundleMs: s.bundleMs, fallbackFrames: workers.reduce((a, w) => a + w.totalFallbacks(), 0), restarts };
  } catch (e) {
    const err = stop instanceof RenderCancelled ? stop : e;
    throw err;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    encoder?.kill();
    await s.close();
    fs.rmSync(tmpOut, { force: true });
  }
}

/** Downscales a PNG with FFmpeg (stills at scale < 1). */
function scalePng(buf, scale, out) {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-v", "error", "-y", "-f", "png_pipe", "-i", "-", "-vf", `scale=iw*${scale}:ih*${scale}:flags=lanczos`, out], { stdio: ["pipe", "ignore", "pipe"], windowsHide: true });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (c) => (c === 0 ? resolve() : reject(new Error("scaling the still failed: " + err.slice(-400)))));
    p.stdin.end(buf);
  });
}

/**
 * Renders single frames to PNG (or JPEG) files with one tab.
 * options: entry | bundleDir, publicDir, id, props, stills: [{ frame, output }], scale (1), format ("png"), transparent.
 */
export async function renderStills(o) {
  const { id, props = {}, stills, scale = 1, format = "png", transparent = false, onProgress = noop } = o;
  const s = await session(o);
  try {
    const probe = await s.tab({ width: 640, height: 360 });
    const meta = await probe.eval(`__engine.select(${JSON.stringify(id)}, ${JSON.stringify(props)})`);
    await probe.close();
    const shot = format === "png" ? { format: "png" } : { format: "jpeg", quality: 92 };
    const w = await makeWorker(s, id, meta.props, meta, transparent, shot, []);
    const out = [];
    for (const [i, st] of stills.entries()) {
      if (!(st.frame >= 0 && st.frame < meta.durationInFrames)) throw new Error(`still frame ${st.frame} is outside 0…${meta.durationInFrames - 1}`);
      const buf = await w.draw(st.frame);
      fs.mkdirSync(path.dirname(st.output), { recursive: true });
      if (scale !== 1 && format === "png") await scalePng(buf, scale, st.output);
      else fs.writeFileSync(st.output, buf);
      out.push(st.output);
      onProgress({ stage: "still", done: i + 1, total: stills.length });
    }
    return { outputs: out, width: meta.width, height: meta.height };
  } finally {
    await s.close();
  }
}

/** Renders frames to an in-memory list (for tests and the Comparison Lab). */
export async function renderFrames(o) {
  const { id, props = {}, frames, format = "png", transparent = false, concurrency = 1 } = o;
  const s = await session(o);
  try {
    const probe = await s.tab({ width: 640, height: 360 });
    const meta = await probe.eval(`__engine.select(${JSON.stringify(id)}, ${JSON.stringify(props)})`);
    await probe.close();
    const list = frames ?? Array.from({ length: meta.durationInFrames }, (_, i) => i);
    const shot = format === "png" ? { format: "png" } : { format: "jpeg", quality: 90 };
    const workers = await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, () => makeWorker(s, id, meta.props, meta, transparent, shot, [])));
    const result = new Array(list.length);
    let next = 0;
    await Promise.all(
      workers.map(async (w) => {
        while (next < list.length) {
          const i = next++;
          const data = await w.draw(list[i]);
          result[i] = { frame: list[i], data, logs: w.tab.logs.splice(0) };
        }
      }),
    );
    return { meta, frames: result };
  } finally {
    await s.close();
  }
}
