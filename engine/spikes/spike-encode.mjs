// M4 spike B: frame transport + encoder. Captured JPEG/PNG frames piped into FFmpeg (image2pipe) with
// libx264 vs h264_qsv, output bt709 TV range in one pass; colour accuracy checked by decoding known colours back.
// Usage: node engine/spikes/spike-encode.mjs
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { launch, openPage } from "./cdp.mjs";

const FRAMES = 300, W = 1920, H = 1080;
const BF_ARGS = ["--deterministic-mode", "--enable-begin-frame-control", "--disable-new-content-rendering-timeout", "--run-all-compositor-stages-before-draw", "--disable-threaded-animation", "--disable-threaded-scrolling", "--disable-checker-imaging"];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "vs-enc-"));

async function captureFrames(url, n, shot) {
  const conn = await launch({ width: W, height: H, extraArgs: BF_ARGS });
  const page = await openPage(conn, { width: W, height: H, beginFrameControl: true });
  let tick = 0;
  const bf = (s) => page.send("HeadlessExperimental.beginFrame", { frameTimeTicks: 1000 + tick++ * 33.333, interval: 33.333, ...(s ? { screenshot: s } : {}) });
  let done = false;
  page.goto(url).then(() => (done = true));
  for (let i = 0; i < 500 && !done; i++) await bf();
  for (let i = 0; i < 3; i++) await bf();
  const frames = [];
  for (let f = 0; f < n; f++) {
    await page.send("Runtime.evaluate", { expression: `window.setFrame ? setFrame(${f % 90}) : 0; 0` });
    frames.push(Buffer.from((await bf(shot)).screenshotData, "base64"));
  }
  await conn.close();
  return frames;
}

const COLOR_ARGS = ["-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];
const ENCODERS = {
  "x264-medium-crf18": ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p"],
  "x264-veryfast-crf18": ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p"],
  "qsv-q20": ["-c:v", "h264_qsv", "-global_quality", "20", "-look_ahead", "0", "-pix_fmt", "nv12"],
  "qsv-q20-veryslow": ["-c:v", "h264_qsv", "-preset", "veryslow", "-global_quality", "20", "-pix_fmt", "nv12"],
};

function encode(frames, codec, inCodec, out) {
  return new Promise((resolve, reject) => {
    const args = ["-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", inCodec, "-i", "-", ...COLOR_ARGS, ...ENCODERS[codec], "-movflags", "+faststart", out];
    const t0 = performance.now();
    const p = spawn("ffmpeg", args, { stdio: ["pipe", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("exit", (code) => (code === 0 ? resolve(performance.now() - t0) : reject(new Error(err.slice(-400)))));
    (async () => {
      for (const b of frames) if (!p.stdin.write(b)) await new Promise((r) => p.stdin.once("drain", r));
      p.stdin.end();
    })();
  });
}

const probe = (f) => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,profile,pix_fmt,color_range,color_space,color_primaries,color_transfer,nb_frames", "-of", "json", f], { encoding: "utf8" })).streams[0];
function decodeRGB(file, frame, x, y) {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `select=eq(n\\,${frame}),crop=2:2:${x}:${y},scale=flags=accurate_rnd+full_chroma_int:in_color_matrix=bt709:in_range=tv`, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1e6 });
  return [...raw.subarray(0, 3)];
}

// colour page: 6 solid patches with known sRGB values
const PATCHES = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [58, 91, 217], [255, 92, 138], [128, 128, 128]];
const colourHtml = path.join(TMP, "colour.html");
fs.writeFileSync(colourHtml, `<!doctype html><body style="margin:0;background:#fff">${PATCHES.map((c, i) => `<div style="position:absolute;left:${(i % 3) * 640}px;top:${Math.floor(i / 3) * 540}px;width:640px;height:540px;background:rgb(${c})"></div>`).join("")}</body>`);

const res = { frames: FRAMES, size: `${W}x${H}`, capture: {}, encoders: {}, colour: {} };
for (const [q, shot] of [["jpeg90", { format: "jpeg", quality: 90 }]]) {
  const t0 = performance.now();
  const frames = await captureFrames(pathToFileURL(path.join(import.meta.dirname, "pages/visual.html")).href, FRAMES, shot);
  res.capture[q] = { ms: Math.round(performance.now() - t0), MB: +(frames.reduce((a, b) => a + b.length, 0) / 1e6).toFixed(1) };
  for (const enc of Object.keys(ENCODERS)) {
    const out = path.join(TMP, `${enc}.mp4`);
    try {
      const ms = await encode(frames, enc, "mjpeg", out);
      res.encoders[enc] = { ms: Math.round(ms), fps: +((FRAMES * 1000) / ms).toFixed(1), MB: +(fs.statSync(out).size / 1e6).toFixed(2), stream: probe(out) };
    } catch (e) { res.encoders[enc] = { error: e.message }; }
    console.log(enc, JSON.stringify(res.encoders[enc]));
  }
}
// colour accuracy: PNG (lossless) source → each encoder → decode back
const colourFrames = await captureFrames(pathToFileURL(colourHtml).href, 30, { format: "png" });
for (const enc of Object.keys(ENCODERS)) {
  const out = path.join(TMP, `colour-${enc}.mp4`);
  try {
    await encode(colourFrames, enc, "png", out);
    const got = PATCHES.map((_, i) => decodeRGB(out, 15, (i % 3) * 640 + 320, Math.floor(i / 3) * 540 + 270));
    const maxErr = Math.max(...got.flatMap((g, i) => g.map((v, k) => Math.abs(v - PATCHES[i][k]))));
    res.colour[enc] = { maxErr, got };
  } catch (e) { res.colour[enc] = { error: e.message }; }
  console.log("colour", enc, JSON.stringify(res.colour[enc]));
}
fs.writeFileSync(path.join(import.meta.dirname, "results", "encode-1080p.json"), JSON.stringify({ date: new Date().toISOString(), ffmpeg: execFileSync("ffmpeg", ["-version"], { encoding: "utf8" }).split("\n")[0], ...res }, null, 1));
fs.rmSync(TMP, { recursive: true, force: true });
