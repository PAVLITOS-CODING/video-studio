// M3 behaviour experiments against Remotion's public Node API (no source read).
// Writes research/remotion/reference/<version>/manifest-m3.json. Media outputs are git-ignored.
// Usage: node research/remotion/probes/render-behaviour.mjs [--only timing2,transitions,audio,alpha,media2,fail,cancel,codecs,progress,perf]
import { createRequire } from "node:module";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readImage, readVideoTile } from "./decode.mjs";
import { TILE_W, tilePos } from "./layout.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../..");
const STUDIO = path.join(ROOT, "video-projects/remotion-studio");
const req = createRequire(path.join(STUDIO, "package.json"));
const { bundle } = req("@remotion/bundler");
const { selectComposition, renderFrames, renderMedia, makeCancelSignal } = req("@remotion/renderer");
const version = req("remotion/package.json").version;
const OUT = path.join(ROOT, "research/remotion/reference", version, "m3");
const i = process.argv.indexOf("--only");
const only = i > 0 ? process.argv[i + 1].split(",") : null;
const want = (k) => !only || only.includes(k);
const ms = (t0) => Date.now() - t0;
const probeJson = (file) => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,codec_type,profile,pix_fmt,width,height,r_frame_rate,nb_frames,sample_rate,channels,color_range,color_space:format=duration,size", "-of", "json", file]).toString());
const errInfo = (e) => {
  const lines = String(e?.message ?? e).split("\n").filter(Boolean);
  const pick = lines.length > 8 ? [...lines.slice(0, 2), "…", ...lines.slice(-4)] : lines;
  return { name: e?.name, message: pick.join(" | ").slice(0, 900) };
};

fs.mkdirSync(OUT, { recursive: true });
// results of earlier runs are kept; only the experiments run now are replaced
const MFILE = path.join(ROOT, "research/remotion/reference", version, "manifest-m3.json");
const manifest = fs.existsSync(MFILE) ? JSON.parse(fs.readFileSync(MFILE, "utf8")) : { experiments: {} };
manifest.meta = { remotion: version, date: new Date().toISOString(), method: "Public Node API only", cpu: os.cpus()[0].model, threads: os.cpus().length, totalMemMB: Math.round(os.totalmem() / 2 ** 20) };
const save = () => fs.writeFileSync(MFILE, JSON.stringify(manifest, null, 1));

const serveUrl = await bundle({
  entryPoint: path.join(ROOT, "research/remotion/fixtures/index.ts"),
  publicDir: path.join(ROOT, "research/remotion/fixtures/public"),
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, modules: [...(c.resolve?.modules ?? ["node_modules"]), path.join(STUDIO, "node_modules")] } }),
});

/** Renders all frames as PNG and collects PROBE lines → { label: [{abs, local, dur, w, h, extra}] } (deduped). */
async function framesWithProbes(id, dir, extra = {}) {
  const composition = await selectComposition({ serveUrl, id });
  const seen = new Set();
  const probes = {};
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const onBrowserLog = (log) => {
    const t = log.text ?? "";
    if (!t.startsWith("PROBE|") || seen.has(t)) return;
    seen.add(t);
    const [, , label, abs, local, dur, w, h, ex] = t.split("|");
    (probes[label] ??= []).push({ abs: Number(abs), local: Number(local), dur: Number(dur), w: Number(w), h: Number(h), extra: ex });
  };
  const t0 = Date.now();
  await renderFrames({ composition, serveUrl, outputDir: dir, imageFormat: "png", concurrency: 4, onBrowserLog, onStart: () => {}, onFrameUpdate: () => {}, ...extra });
  for (const k of Object.keys(probes)) probes[k].sort((a, b) => a.abs - b.abs || a.local - b.local);
  return { composition: { durationInFrames: composition.durationInFrames, fps: composition.fps, width: composition.width, height: composition.height }, ms: ms(t0), probes };
}
const run = async (key, fn) => {
  if (!want(key)) return;
  const t0 = Date.now();
  try {
    manifest.experiments[key] = { ok: true, ...(await fn()), totalMs: ms(t0) };
  } catch (e) {
    manifest.experiments[key] = { ok: false, error: errInfo(e), totalMs: ms(t0) };
  }
  console.log(key, manifest.experiments[key].ok ? "ok" : "FAILED " + manifest.experiments[key].error.message.slice(0, 200), ms(t0), "ms");
  save();
};

await run("timing2", () => framesWithProbes("FxTiming2", path.join(OUT, "timing2")));
await run("transitions", () => framesWithProbes("FxTransitions", path.join(OUT, "transitions")));

// ---- audio: wav output + Goertzel per frame window ----
function goertzel(samples, start, n, hz, rate) {
  const k = 2 * Math.cos((2 * Math.PI * hz) / rate);
  let s1 = 0, s2 = 0;
  for (let j = 0; j < n; j++) { const s0 = samples[start + j] + k * s1 - s2; s2 = s1; s1 = s0; }
  return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - k * s1 * s2)) / (n / 2);
}
await run("audio", async () => {
  const composition = await selectComposition({ serveUrl, id: "FxAudio" });
  const wav = path.join(OUT, "audio.wav");
  let t0 = Date.now();
  await renderMedia({ composition, serveUrl, codec: "wav", outputLocation: wav, concurrency: 4 });
  const wavMs = ms(t0);
  const facts = probeJson(wav);
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", wav, "-ac", "1", "-f", "f32le", "-"], { maxBuffer: 64 * 2 ** 20 });
  const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const rate = Number(facts.streams[0].sample_rate);
  const per = Math.round(rate / 30);
  const freqs = [440, 660, 880, 1760];
  const windows = [];
  for (let f = 0; f < 90; f++) {
    const row = { f };
    for (const hz of freqs) row[hz] = Number(goertzel(pcm, f * per, per, hz, rate).toFixed(4));
    windows.push(row);
  }
  const mp4 = path.join(OUT, "audio.mp4");
  t0 = Date.now();
  await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: mp4, concurrency: 4 });
  return { wavMs, wavFacts: facts, durationSamples: pcm.length, rate, windows, mp4Ms: ms(t0), mp4Facts: probeJson(mp4) };
});

// ---- alpha ----
function rgbaAt(file, points, codecHint) {
  const args = ["-v", "error", ...(codecHint ? ["-c:v", codecHint] : []), "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "-"];
  const w = 320;
  const px = execFileSync("ffmpeg", args, { maxBuffer: 2 ** 22 });
  return Object.fromEntries(points.map(([n, x, y]) => [n, Array.from(px.subarray((y * w + x) * 4, (y * w + x) * 4 + 4))]));
}
await run("alpha", async () => {
  const composition = await selectComposition({ serveUrl, id: "FxAlpha" });
  const pts = [["disc", 80, 80], ["square", 230, 90], ["empty", 5, 5]];
  const res = {};
  const dir = path.join(OUT, "alpha-png");
  fs.rmSync(dir, { recursive: true, force: true });
  await renderFrames({ composition, serveUrl, outputDir: dir, imageFormat: "png", onStart: () => {}, onFrameUpdate: () => {} });
  res.pngFrames = rgbaAt(path.join(dir, fs.readdirSync(dir)[0]), pts);
  for (const [name, opts, dec] of [
    ["vp9-yuva420p.webm", { codec: "vp9", pixelFormat: "yuva420p", imageFormat: "png" }, "libvpx-vp9"],
    ["prores4444.mov", { codec: "prores", proResProfile: "4444", pixelFormat: "yuva444p10le", imageFormat: "png" }, null],
    ["vp9-default.webm", { codec: "vp9", imageFormat: "png" }, "libvpx-vp9"],
  ]) {
    const out = path.join(OUT, name);
    const t0 = Date.now();
    try {
      await renderMedia({ composition, serveUrl, outputLocation: out, ...opts });
      res[name] = { ms: ms(t0), facts: probeJson(out).streams[0], pixels: rgbaAt(out, pts, dec) };
    } catch (e) {
      res[name] = { error: errInfo(e) };
    }
  }
  return res;
});

// ---- media2: Html5Video accuracy, combined trim+rate, 25 fps+trim, rate 0.5, special-char staticFile ----
await run("media2", async () => {
  const dir = path.join(OUT, "media2");
  const r = await framesWithProbes("FxMedia2", dir);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".png")).sort((a, b) => Number(a.match(/(\d+)\.png/)[1]) - Number(b.match(/(\d+)\.png/)[1]));
  const decoded = files.map((f, n) => {
    const img = readImage(path.join(dir, f));
    const t4 = tilePos(4);
    const i4 = (Math.round(t4.top + 112) * img.w + Math.round(t4.left + 200)) * 3;
    return { f: n, tiles: [0, 1, 2, 3].map((t) => readVideoTile(img, tilePos(t).left, tilePos(t).top, TILE_W)), imgTileRgb: [img.px[i4], img.px[i4 + 1], img.px[i4 + 2]] };
  });
  return { ms: r.ms, decoded };
});

// ---- failure modes ----
await run("fail", async () => {
  const res = {};
  for (const id of ["FailDelay", "FailThrow", "FailImg"]) {
    const t0 = Date.now();
    try {
      const composition = await selectComposition({ serveUrl, id });
      await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: path.join(OUT, `${id}.mp4`), concurrency: 2 });
      res[id] = { failed: false, ms: ms(t0) };
    } catch (e) {
      res[id] = { failed: true, ms: ms(t0), error: errInfo(e), outputExists: fs.existsSync(path.join(OUT, `${id}.mp4`)) };
    }
  }
  return res;
});

// ---- M4: delayRender timeout anomaly (FailDelay asked 3000 ms, error said 1000 ms) ----
await run("delaytimeout", async () => {
  const res = {};
  const cases = [
    ["state-3000", { where: "state", timeout: 3000 }, {}],
    ["state-8000", { where: "state", timeout: 8000 }, {}],
    ["effect-3000", { where: "effect", timeout: 3000 }, {}],
    ["effect-8000", { where: "effect", timeout: 8000 }, {}],
    ["state-8000-render20000", { where: "state", timeout: 8000 }, { timeoutInMilliseconds: 20000 }],
    ["effect-8000-render20000", { where: "effect", timeout: 8000 }, { timeoutInMilliseconds: 20000 }],
  ];
  for (const [k, inputProps, extra] of cases) {
    const t0 = Date.now();
    let stage = "selectComposition";
    try {
      const composition = await selectComposition({ serveUrl, id: "DelayTimeout", inputProps, ...extra });
      stage = "renderMedia";
      await renderMedia({ composition, serveUrl, inputProps, codec: "h264", outputLocation: path.join(OUT, `delay-${k}.mp4`), concurrency: 1, ...extra });
      res[k] = { failed: false, ms: ms(t0) };
    } catch (e) {
      res[k] = { failed: true, stage, ms: ms(t0), error: errInfo(e) };
    }
    console.log(k, JSON.stringify(res[k]).slice(0, 300));
  }
  return res;
});

// ---- cancellation ----
await run("cancel", async () => {
  const composition = await selectComposition({ serveUrl, id: "FxVisual" });
  const { cancelSignal, cancel } = makeCancelSignal();
  const out = path.join(OUT, "cancelled.mp4");
  fs.rmSync(out, { force: true });
  const tmpBefore = fs.readdirSync(os.tmpdir()).length;
  const t0 = Date.now();
  let progressAtCancel = null, lastProgress = 0;
  setTimeout(() => { progressAtCancel = lastProgress; cancel(); }, 1500);
  try {
    await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: out, cancelSignal, scale: 1.5, onProgress: (p) => (lastProgress = p.progress) });
    return { cancelled: false, ms: ms(t0) };
  } catch (e) {
    await new Promise((r) => setTimeout(r, 1500));
    return { cancelled: true, msUntilReject: ms(t0) - 1500, progressAtCancel, error: errInfo(e), outputExists: fs.existsSync(out), tmpEntriesDelta: fs.readdirSync(os.tmpdir()).length - tmpBefore };
  }
});

// ---- codecs, frameRange, everyNthFrame, scale ----
await run("codecs", async () => {
  const composition = await selectComposition({ serveUrl, id: "FxVisual" });
  const res = {};
  const jobs = [
    ["h264-default.mp4", { codec: "h264" }],
    ["h264-crf30-png.mp4", { codec: "h264", crf: 30, imageFormat: "png" }],
    ["h264-bt709.mp4", { codec: "h264", colorSpace: "bt709" }],
    ["h264-range10-19.mp4", { codec: "h264", frameRange: [10, 19] }],
    ["h264-scale0.5.mp4", { codec: "h264", scale: 0.5 }],
    ["h265.mp4", { codec: "h265" }],
    ["vp8.webm", { codec: "vp8" }],
    ["vp9.webm", { codec: "vp9" }],
    ["prores-hq.mov", { codec: "prores", proResProfile: "hq" }],
    ["gif-nth3.gif", { codec: "gif", everyNthFrame: 3, scale: 0.5 }],
    ["h264-hwaccel-ifpossible.mp4", { codec: "h264", hardwareAcceleration: "if-possible" }],
  ];
  for (const [name, opts] of jobs) {
    const out = path.join(OUT, name);
    const t0 = Date.now();
    try {
      await renderMedia({ composition, serveUrl, outputLocation: out, concurrency: 4, ...opts });
      const f = probeJson(out);
      res[name] = { ms: ms(t0), stream: f.streams.find((s) => s.codec_type === "video"), duration: f.format.duration, size: Number(f.format.size) };
    } catch (e) {
      res[name] = { ms: ms(t0), error: errInfo(e) };
    }
  }
  return res;
});

// ---- progress callback cadence ----
await run("progress", async () => {
  const composition = await selectComposition({ serveUrl, id: "FxVisual" });
  const events = [];
  let start = null;
  const t0 = Date.now();
  await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: path.join(OUT, "progress.mp4"), concurrency: 4,
    onStart: (s) => (start = s), onProgress: (p) => events.push({ t: ms(t0), ...p }) });
  return { onStart: start, count: events.length, first: events.slice(0, 3), last: events.slice(-3), keys: Object.keys(events[0] ?? {}) };
});

// ---- 720p / 1080p / 4K speed and memory (process-tree working set sampled by PowerShell) ----
function startSampler() {
  const ps = spawn("powershell", ["-NoProfile", "-Command",
    "while($true){ $s=(Get-Process | Where-Object { $_.ProcessName -match 'chrome|headless|remotion|ffmpeg|compositor' } | Measure-Object WorkingSet64 -Sum).Sum; $n=(Get-Process -Id " + process.pid + ").WorkingSet64; Write-Output \"$s $n\"; Start-Sleep -Milliseconds 500 }"], { windowsHide: true });
  const samples = [];
  ps.stdout.on("data", (d) => d.toString().trim().split(/\r?\n/).forEach((l) => { const [a, b] = l.split(" ").map(Number); if (a >= 0) samples.push({ browserEtc: a, node: b }); }));
  return () => {
    ps.kill();
    const mb = (x) => Math.round(x / 2 ** 20);
    return { samples: samples.length, peakBrowserFfmpegMB: mb(Math.max(0, ...samples.map((s) => s.browserEtc))), peakNodeMB: mb(Math.max(0, ...samples.map((s) => s.node))), peakTotalMB: mb(Math.max(0, ...samples.map((s) => s.browserEtc + s.node))) };
  };
}
await run("perf", async () => {
  const composition = await selectComposition({ serveUrl, id: "FxVisual" });
  const res = {};
  for (const [label, scale, conc] of [["720p-c4", 1, 4], ["1080p-c4", 1.5, 4], ["1080p-c6", 1.5, 6], ["1080p-c2", 1.5, 2], ["4k-c2", 3, 2], ["4k-c4", 3, 4]]) {
    const stop = startSampler();
    await new Promise((r) => setTimeout(r, 600));
    const t0 = Date.now();
    try {
      await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: path.join(OUT, `perf-${label}.mp4`), scale, concurrency: conc });
      const t = ms(t0);
      res[label] = { ms: t, fps: Number((composition.durationInFrames / (t / 1000)).toFixed(2)), ...stop() };
    } catch (e) {
      res[label] = { error: errInfo(e), ...stop() };
    }
    console.log(" ", label, JSON.stringify(res[label]));
  }
  return { frames: composition.durationInFrames, res };
});
console.log("done");
