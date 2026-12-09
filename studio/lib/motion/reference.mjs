// Reference video analysis, cached in studio-data/references/<sha1>/ (never in git, never reused as footage).
// Method from the reverse-any-video skill (probe, cuts, frames around every change), done with local ffmpeg only:
// the reference is MEASURED, never copied. Its frames, audio, text and logos are not put in any result.
//   analysis.json  duration, fps, size, cuts, motion energy per second and per beat, palette, audio beat grid, notes
//   keyframes/     12-24 small frames;  contact.png  the grid Claude looks at;  style.json  Claude's style brief
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT, TTS_PY } from "../env.mjs";
import { callClaude, extractJson, MOTION_INSTRUCTIONS, mixStylesPrompt, stylePrompt } from "../brain.mjs";
import { MOTION_FORMATS } from "./plan.mjs";
import { tmpDir } from "./pipeline.mjs";

export const DATA_DIR = process.env.STUDIO_DATA_DIR ? path.resolve(process.env.STUDIO_DATA_DIR) : path.join(ROOT, "studio-data");
export const REF_DIR = path.join(DATA_DIR, "references");
const ANALYSIS_VERSION = 2; // bump to invalidate old caches when the analysis changes
const noop = () => {};

function run(cmd, args, { binary = false } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true });
    const out = [];
    let err = "";
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(binary ? Buffer.concat(out) : { out: Buffer.concat(out).toString(), err }) : reject(new Error(`${path.basename(cmd)} failed (exit ${code}): ${err.slice(-600)}`))));
  });
}

export function sha1File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash("sha1");
    fs.createReadStream(file).on("data", (d) => h.update(d)).on("error", reject).on("end", () => resolve(h.digest("hex")));
  });
}

export async function probe(file) {
  const { out } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height,r_frame_rate,avg_frame_rate,nb_frames", "-of", "json", file]);
  const j = JSON.parse(out);
  const v = j.streams.find((s) => s.codec_type === "video");
  if (!v) throw new Error(`${path.basename(file)} has no video stream.`);
  const rate = (r) => {
    const [a, b] = String(r ?? "0/1").split("/").map(Number);
    return b ? a / b : a;
  };
  return { duration: Number(j.format.duration), fps: Math.round((rate(v.avg_frame_rate) || rate(v.r_frame_rate)) * 1000) / 1000, width: v.width, height: v.height, audio: j.streams.some((s) => s.codec_type === "audio") };
}

/** Closest studio format for a size. */
export function formatFor(w, h) {
  const r = w / h;
  return r < 0.8 ? "9:16" : r < 1.25 ? "1:1" : "16:9";
}

async function sceneCuts(file) {
  const { err } = await run("ffmpeg", ["-v", "info", "-i", file, "-an", "-vf", "scale=320:-2,select='gt(scene,0.32)',showinfo", "-f", "null", "-"]);
  return [...err.matchAll(/pts_time:([\d.]+)/g)].map((m) => Math.round(Number(m[1]) * 1000) / 1000);
}

/** Small grayscale frames at 10 fps -> how much the picture changes each tenth of a second. */
async function motionEnergy(file) {
  const W = 64;
  const H = 64;
  const raw = await run("ffmpeg", ["-v", "error", "-i", file, "-an", "-vf", `fps=10,scale=${W}:${H},format=gray`, "-f", "rawvideo", "-"], { binary: true });
  const n = Math.floor(raw.length / (W * H));
  const e = [0];
  for (let k = 1; k < n; k++) {
    let s = 0;
    for (let i = 0; i < W * H; i++) s += Math.abs(raw[k * W * H + i] - raw[(k - 1) * W * H + i]);
    e.push(s / (W * H) / 255);
  }
  return e; // one value per 0.1 s
}

/** Dominant colours: 4-bit-per-channel histogram over sampled frames, merged into the top six. */
async function palette(file, duration) {
  const raw = await run("ffmpeg", ["-v", "error", "-i", file, "-an", "-vf", `fps=${Math.min(4, 24 / Math.max(1, duration))},scale=96:-2,format=rgb24`, "-f", "rawvideo", "-"], { binary: true });
  const hist = new Map();
  for (let i = 0; i + 2 < raw.length; i += 3) {
    const k = ((raw[i] >> 4) << 8) | ((raw[i + 1] >> 4) << 4) | (raw[i + 2] >> 4);
    const h = hist.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    h.n++;
    h.r += raw[i];
    h.g += raw[i + 1];
    h.b += raw[i + 2];
    hist.set(k, h);
  }
  const total = raw.length / 3;
  const bins = [...hist.values()].sort((a, b) => b.n - a.n);
  const out = [];
  for (const b of bins) {
    const c = [b.r / b.n, b.g / b.n, b.b / b.n];
    const near = out.find((o) => Math.hypot(o.c[0] - c[0], o.c[1] - c[1], o.c[2] - c[2]) < 40);
    if (near) near.n += b.n;
    else if (out.length < 12) out.push({ c, n: b.n });
  }
  const hex = (c) => "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
  return out.sort((a, b) => b.n - a.n).slice(0, 6).map((o) => ({ hex: hex(o.c), share: Math.round((o.n / total) * 1000) / 1000, luma: Math.round(0.2126 * o.c[0] + 0.7152 * o.c[1] + 0.0722 * o.c[2]) }));
}

async function keyframes(file, info, cuts, dir) {
  const count = Math.max(12, Math.min(24, Math.round(info.duration * 1.2)));
  const even = Array.from({ length: count }, (_, i) => ((i + 0.5) / count) * info.duration);
  // swap the nearest even time for each cut (a frame just after it), keeping the count
  const times = [...even];
  for (const c of cuts) {
    const t = Math.min(info.duration - 0.05, c + 0.1);
    const i = times.reduce((bi, x, j) => (Math.abs(x - t) < Math.abs(times[bi] - t) ? j : bi), 0);
    times[i] = t;
  }
  times.sort((a, b) => a - b);
  const kdir = path.join(dir, "keyframes");
  fs.rmSync(kdir, { recursive: true, force: true });
  fs.mkdirSync(kdir, { recursive: true });
  const files = [];
  for (const [i, t] of times.entries()) {
    const f = path.join(kdir, `k${String(i).padStart(2, "0")}.jpg`);
    await run("ffmpeg", ["-v", "error", "-y", "-ss", t.toFixed(3), "-i", file, "-frames:v", "1", "-vf", "scale=360:360:force_original_aspect_ratio=decrease,pad=360:360:(ow-iw)/2:(oh-ih)/2:color=0x808080", "-q:v", "4", f]);
    files.push({ i, t: Math.round(t * 100) / 100, file: path.basename(f) });
  }
  const cols = count <= 16 ? 4 : 6;
  const rows = Math.ceil(count / cols);
  await run("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", path.join(kdir, "k%02d.jpg"), "-vf", `tile=${cols}x${rows}:padding=6:color=white`, "-frames:v", "1", path.join(dir, "contact.png")]);
  return { keyframes: files, grid: `${cols}x${rows}` };
}

function py(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(TTS_PY, ["-I", ...args], { windowsHide: true });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (c) => (c === 0 ? resolve() : reject(new Error(err.slice(-500)))));
  });
}

/** Optional speech transcript (only for pacing: words per second). Uses a local Whisper if this PC has one. */
async function transcript(file, dir) {
  const wpy = path.join(ROOT, "tools", "whisper-venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  // only with a model already on this PC (no surprise downloads)
  const model = ["base", "small", "tiny"].find((m) => fs.existsSync(path.join(os.homedir(), ".cache", "whisper", `${m}.pt`)));
  if (!fs.existsSync(wpy) || !model) return { available: false };
  const out = path.join(dir, "speech.json");
  const code = "import sys,json,whisper;m=whisper.load_model(sys.argv[3]);r=m.transcribe(sys.argv[1],fp16=False);json.dump({'text':r['text'],'segments':[{'t0':s['start'],'t1':s['end']} for s in r['segments']]},open(sys.argv[2],'w'))";
  try {
    await new Promise((resolve, reject) => {
      const p = spawn(wpy, ["-I", "-c", code, file, out, model], { windowsHide: true });
      p.on("error", reject);
      p.on("close", (c) => (c === 0 ? resolve() : reject(new Error("whisper failed"))));
    });
    const s = JSON.parse(fs.readFileSync(out, "utf8"));
    const words = s.text.trim().split(/\s+/).filter(Boolean).length;
    const spoken = s.segments.reduce((a, x) => a + (x.t1 - x.t0), 0);
    // only the amount and pace of speech go into the analysis; the words themselves are never reused
    return { available: true, speech: words > 3, words, wordsPerSecond: spoken ? Math.round((words / spoken) * 10) / 10 : 0, spokenSeconds: Math.round(spoken * 10) / 10 };
  } catch {
    return { available: true, speech: null, error: "transcription failed" };
  }
}

/** Analyses one reference video (cached by content). Returns { sha1, dir, analysis }. */
export async function analyzeReference(file, emit = noop, { speech = true } = {}) {
  const sha1 = await sha1File(file);
  const dir = path.join(REF_DIR, sha1);
  const af = path.join(dir, "analysis.json");
  if (fs.existsSync(af)) {
    const a = JSON.parse(fs.readFileSync(af, "utf8"));
    if (a.version === ANALYSIS_VERSION && fs.existsSync(path.join(dir, "contact.png"))) {
      emit({ stage: "analyze", pct: 1, msg: "Analysis found in the cache" });
      return { sha1, dir, analysis: a, cached: true };
    }
  }
  fs.mkdirSync(dir, { recursive: true });
  emit({ stage: "analyze", pct: 0.05, msg: "Measuring the reference" });
  const info = await probe(file);
  const cuts = await sceneCuts(file);
  emit({ stage: "analyze", pct: 0.25, msg: `${cuts.length} cuts; measuring motion` });
  const energy = await motionEnergy(file);
  const perSecond = [];
  for (let i = 0; i < energy.length; i += 10) perSecond.push(Math.round((energy.slice(i, i + 10).reduce((a, b) => a + b, 0) / Math.max(1, energy.slice(i, i + 10).length)) * 1000) / 1000);
  emit({ stage: "analyze", pct: 0.45, msg: "Keyframes and contact sheet" });
  const kf = await keyframes(file, info, cuts, dir);
  const pal = await palette(file, info.duration);
  let audio = null;
  if (info.audio) {
    emit({ stage: "analyze", pct: 0.65, msg: "Tempo of the reference's sound" });
    const wav = path.join(dir, "audio-analysis.wav"); // analysis only; deleted below, never used in a result
    try {
      await run("ffmpeg", ["-v", "error", "-y", "-i", file, "-vn", "-ac", "1", "-ar", "22050", wav]);
      await py([path.join(ROOT, "studio", "py", "beats.py"), wav, path.join(dir, "beats.json")]);
      const b = JSON.parse(fs.readFileSync(path.join(dir, "beats.json"), "utf8"));
      audio = { bpm: b.bpm, downbeat: b.downbeat, beats: b.beats.length, beatPeriod: b.beat_period, peaks: b.peaks.length };
      if (speech) {
        emit({ stage: "analyze", pct: 0.8, msg: "Checking for speech" });
        audio.speech = await transcript(wav, dir);
      }
    } catch (e) {
      audio = { error: e.message.slice(0, 200) };
    } finally {
      fs.rmSync(wav, { force: true });
    }
  }
  // pacing: motion energy per beat (if the sound has a tempo) and how cuts fall on the beat grid
  const bpm = audio?.bpm && audio.bpm > 60 ? audio.bpm : 120;
  const period = 60 / bpm;
  const start = audio?.downbeat ?? 0;
  const perBeat = [];
  for (let t = start; t + period <= info.duration + 1e-6; t += period) {
    const a = Math.floor(t * 10);
    const b = Math.max(a + 1, Math.floor((t + period) * 10));
    const seg = energy.slice(a, b);
    perBeat.push(Math.round((seg.reduce((x, y) => x + y, 0) / Math.max(1, seg.length)) * 1000) / 1000);
  }
  const onBeat = cuts.filter((c) => Math.abs(((c - start) / period) % 1) < 0.15 || Math.abs(((c - start) / period) % 1) > 0.85).length;
  const shots = [0, ...cuts, info.duration];
  const shotLens = shots.slice(1).map((t, i) => t - shots[i]);
  const analysis = {
    version: ANALYSIS_VERSION,
    name: path.basename(file),
    ...info,
    format: formatFor(info.width, info.height),
    cuts,
    pacing: {
      cutsPerMinute: Math.round((cuts.length / Math.max(1, info.duration)) * 600) / 10,
      meanShotSeconds: Math.round((shotLens.reduce((a, b) => a + b, 0) / shotLens.length) * 100) / 100,
      cutsOnBeat: cuts.length ? `${onBeat} of ${cuts.length}` : "no cuts (one continuous shot)",
      bpmUsed: Math.round(bpm * 100) / 100,
      bars: Math.max(2, Math.round((info.duration * bpm) / 240)),
    },
    motionPerSecond: perSecond,
    motionPerBeat: perBeat,
    palette: pal,
    audio,
    keyframes: kf.keyframes,
    contactGrid: kf.grid,
    notes: [
      info.audio ? "The reference's audio was only measured (tempo); results use their own royalty-free music." : "The reference has no sound.",
      cuts.length === 0 ? "One continuous shot: everything morphs, nothing cuts." : `${cuts.length} cuts.`,
    ],
  };
  fs.writeFileSync(af, JSON.stringify(analysis, null, 1));
  emit({ stage: "analyze", pct: 1, msg: "Reference analysed" });
  return { sha1, dir, analysis, cached: false };
}

const HEX = /^#[0-9a-fA-F]{6}$/;
/** Light checks on a style brief, with the measured facts forced in. */
export function normalizeStyle(raw, analysis) {
  const s = { ...raw };
  s.format = MOTION_FORMATS[s.format] ? s.format : analysis?.format ?? "1:1";
  if (analysis) {
    s.seconds = Math.round(analysis.duration * 10) / 10;
    s.bpm = analysis.pacing.bpmUsed;
    s.bars = Math.max(2, Math.min(32, Number.isInteger(s.bars) ? s.bars : analysis.pacing.bars));
  }
  const p = s.palette ?? {};
  s.palette = { canvas: HEX.test(p.canvas) ? p.canvas : "#E8E5E0", ink: HEX.test(p.ink) ? p.ink : "#0B0B0C", paper: HEX.test(p.paper) ? p.paper : "#FFFFFF", muted: HEX.test(p.muted) ? p.muted : "#8C8880", accent: HEX.test(p.accent ?? "") ? p.accent : null };
  s.abstracted = Array.isArray(s.abstracted) ? s.abstracted.map(String) : [];
  return s;
}

/** Claude looks at the contact sheet (Read, in a temp folder holding only that image) and writes style.json (cached). */
export async function styleFromReference(ref, emit = noop, { refresh = false } = {}) {
  const sf = path.join(ref.dir, "style.json");
  if (!refresh && fs.existsSync(sf)) {
    emit({ stage: "style", pct: 1, msg: "Style brief found in the cache" });
    return JSON.parse(fs.readFileSync(sf, "utf8"));
  }
  emit({ stage: "style", pct: 0.1, msg: "Claude is reading the reference's contact sheet" });
  const tmp = tmpDir("ref");
  try {
    fs.copyFileSync(path.join(ref.dir, "contact.png"), path.join(tmp, "contact.png"));
    const { keyframes, ...rest } = ref.analysis;
    const brief = { ...rest, keyframes: keyframes.map((k) => ({ tile: k.i + 1, t: k.t })) };
    const text = await callClaude(stylePrompt(brief, { name: ref.analysis.name }), { instruction: MOTION_INSTRUCTIONS.style, args: ["--allowedTools", "Read"], cwd: tmp, timeoutMs: 300000 });
    const style = normalizeStyle(extractJson(text), ref.analysis);
    fs.writeFileSync(sf, JSON.stringify(style, null, 1));
    emit({ stage: "style", pct: 1, msg: "Style brief written" });
    return style;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** "mix" mode: several style briefs become one. */
export async function mixStyles(styles) {
  const text = await callClaude(mixStylesPrompt(styles), { instruction: MOTION_INSTRUCTIONS.plan.replace("plan.json", "style.json"), timeoutMs: 300000 });
  const s = normalizeStyle(extractJson(text), null);
  s.abstracted = [...new Set([...s.abstracted, ...styles.flatMap((x) => x.abstracted ?? [])])];
  return s;
}
