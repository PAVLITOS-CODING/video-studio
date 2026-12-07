// Local post-production with FFmpeg on the CPU (no graphics card needed). Non-destructive: the generated original is
// never changed; an edit is a saved recipe (edits/<id>.json) rendered to a new file (edits/<id>.<ext>).
// Heavy operations are marked so the UI can warn: frame interpolation to 60 fps is slow on a 6-core CPU
// (roughly 1-3 minutes per 5 s of 720p). Upscaling here is classic (Lanczos + sharpening), not AI.
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { dirs, newId, writeJson, readJson } from "./core/store.mjs";
import { readJob, creationFile, describeUpload } from "./engine.mjs";
import { probeMedia } from "../lib/media.mjs";
import { ROOT, TTS_PY } from "../lib/env.mjs";

const FONT_DIR = path.join(ROOT, "studio", "ui", "public", "fonts");
const FONT = "PlusJakartaSans-Variable.ttf"; // SIL OFL, bundled

export const GRADES = {
  none: "",
  warm: "colorbalance=rs=0.06:gs=0.01:bs=-0.06:rm=0.04:bm=-0.04,eq=saturation=1.08",
  cool: "colorbalance=rs=-0.05:bs=0.07:rm=-0.03:bm=0.05",
  "teal-orange": "colorbalance=rs=0.08:gs=-0.01:bs=-0.1:rh=-0.06:bh=0.08,eq=saturation=1.12:contrast=1.06",
  vivid: "eq=saturation=1.3:contrast=1.08",
  matte: "curves=all='0/0.06 0.5/0.5 1/0.94',eq=saturation=0.9",
  "black-white": "hue=s=0,eq=contrast=1.12",
  luxury: "curves=all='0/0 0.25/0.2 0.75/0.8 1/1',colorbalance=rh=0.05:bh=-0.04,eq=saturation=0.95:contrast=1.08",
};
const ASPECTS = { "16:9": 16 / 9, "9:16": 9 / 16, "1:1": 1, "4:5": 4 / 5 };
const POS = { "top-left": ["24", "24"], "top-right": ["W-w-24", "24"], "bottom-left": ["24", "H-h-24"], "bottom-right": ["W-w-24", "H-h-24"], center: ["(W-w)/2", "(H-h)/2"] };
export const EXPORTS = { mp4: { ext: ".mp4", args: ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"] }, webm: { ext: ".webm", args: ["-c:v", "libvpx-vp9", "-crf", "32", "-b:v", "0", "-c:a", "libopus"] }, mov: { ext: ".mov", args: ["-c:v", "prores_ks", "-profile:v", "2", "-c:a", "pcm_s16le"] }, gif: { ext: ".gif", args: [] } };

function ff(args, onProgress) {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-progress", "pipe:1", "-y", ...args], { cwd: FONT_DIR, windowsHide: true });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.stdout.on("data", (d) => {
      const m = /out_time_ms=(\d+)/.exec(String(d));
      if (m) onProgress?.(Number(m[1]) / 1e6);
    });
    p.on("error", reject);
    p.on("close", (c) => (c === 0 ? resolve() : reject(new Error(`FFmpeg: ${err.trim().split("\n").slice(-2).join(" ").slice(0, 400)}`))));
  });
}

const num = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

/** Validates and normalizes a recipe (only known operations and ranges get through). */
export function normalizeRecipe(r = {}) {
  const out = {};
  if (r.trim) out.trim = { start: num(r.trim.start, 0, 3600, 0), end: r.trim.end === undefined || r.trim.end === null || r.trim.end === "" ? null : num(r.trim.end, 0.1, 3600, null) };
  if (r.crop && ASPECTS[r.crop.aspect]) out.crop = { aspect: r.crop.aspect };
  if (r.speed) out.speed = { factor: num(r.speed.factor, 0.25, 4, 1) };
  if (r.grade && GRADES[r.grade.preset] !== undefined) out.grade = { preset: r.grade.preset, brightness: num(r.grade.brightness, -0.3, 0.3, 0), contrast: num(r.grade.contrast, 0.5, 1.8, 1), saturation: num(r.grade.saturation, 0, 2.5, 1) };
  if (r.interpolate) out.interpolate = { fps: [48, 50, 60].includes(Number(r.interpolate.fps)) ? Number(r.interpolate.fps) : 60 };
  if (r.upscale) out.upscale = { factor: [1.5, 2].includes(Number(r.upscale.factor)) ? Number(r.upscale.factor) : 2 };
  if (r.text?.text) out.text = { text: String(r.text.text).slice(0, 120), position: ["top", "center", "bottom"].includes(r.text.position) ? r.text.position : "bottom", size: num(r.text.size, 2, 12, 5), color: /^#[0-9a-f]{6}$/i.test(r.text.color ?? "") ? r.text.color : "#ffffff", start: num(r.text.start, 0, 3600, 0), end: r.text.end ? num(r.text.end, 0, 3600, null) : null };
  if (r.logo?.upload) out.logo = { upload: describeUpload(r.logo.upload).id, position: POS[r.logo.position] ? r.logo.position : "bottom-right", scale: num(r.logo.scale, 0.05, 0.5, 0.16), opacity: num(r.logo.opacity, 0.1, 1, 0.9) };
  if (r.fade) out.fade = { in: num(r.fade.in, 0, 5, 0), out: num(r.fade.out, 0, 5, 0) };
  if (r.audio) out.audio = { keepOriginal: r.audio.keepOriginal !== false, originalVolume: num(r.audio.originalVolume, 0, 2, 1), ...(r.audio.music ? { music: describeUpload(r.audio.music).id, musicVolume: num(r.audio.musicVolume, 0, 2, 0.6) } : {}), ...(r.audio.voiceover?.text ? { voiceover: { text: String(r.audio.voiceover.text).slice(0, 1200), voice: /^[ab][fm]_[a-z]+$/.test(r.audio.voiceover.voice ?? "") ? r.audio.voiceover.voice : "af_heart" } } : {}) };
  out.export = { format: EXPORTS[r.export?.format] ? r.export.format : "mp4" };
  return out;
}

async function voiceFile(vo, workDir) {
  if (!fs.existsSync(TTS_PY)) throw new Error("The voice engine is not installed (run Install.bat).");
  const spec = path.join(workDir, "vo.json");
  fs.writeFileSync(spec, JSON.stringify({ voice: vo.voice, speed: 1, lines: [{ id: "vo", text: vo.text }] }));
  await new Promise((resolve, reject) => {
    const p = spawn(TTS_PY, [path.join(ROOT, "studio", "py", "tts.py"), spec, workDir], { windowsHide: true });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (c) => (c === 0 ? resolve() : reject(new Error(`Voice-over failed: ${err.slice(-300)}`))));
  });
  return path.join(workDir, "vo.wav");
}

/** Renders a recipe applied to one creation's output. Returns the edit record. */
export async function renderEdit(jobId, recipeIn, { onProgress, outputIndex = 0 } = {}) {
  const job = readJob(jobId);
  if (!job || job.status !== "completed") throw new Error("Choose a finished clip.");
  const out = job.outputs[outputIndex];
  if (out?.type !== "video") throw new Error("Editing works on video clips.");
  const recipe = normalizeRecipe(recipeIn);
  const src = creationFile(jobId, out.file);
  const info = probeMedia(src) ?? {};
  const editsDir = creationFile(jobId, "edits");
  fs.mkdirSync(editsDir, { recursive: true });
  const id = newId("edit");
  const work = path.join(editsDir, `${id}-work`);
  fs.mkdirSync(work, { recursive: true });
  const fmt = EXPORTS[recipe.export.format];
  const dest = path.join(editsDir, `${id}${fmt.ext}`);

  const inputs = ["-i", src];
  const v = [];
  const t0 = recipe.trim?.start ?? 0;
  const t1 = recipe.trim?.end ?? null;
  if (recipe.trim) v.push(`trim=start=${t0}${t1 ? `:end=${t1}` : ""}`, "setpts=PTS-STARTPTS");
  if (recipe.speed && recipe.speed.factor !== 1) v.push(`setpts=PTS/${recipe.speed.factor}`);
  if (recipe.crop) {
    const a = ASPECTS[recipe.crop.aspect];
    v.push(`crop='if(gt(iw/ih,${a}),ih*${a},iw)':'if(gt(iw/ih,${a}),ih,iw/${a})'`, "scale=trunc(iw/2)*2:trunc(ih/2)*2");
  }
  if (recipe.grade) {
    const g = GRADES[recipe.grade.preset];
    if (g) v.push(g);
    const { brightness, contrast, saturation } = recipe.grade;
    if (brightness || contrast !== 1 || saturation !== 1) v.push(`eq=brightness=${brightness}:contrast=${contrast}:saturation=${saturation}`);
  }
  if (recipe.upscale) v.push(`scale=trunc(iw*${recipe.upscale.factor}/2)*2:trunc(ih*${recipe.upscale.factor}/2)*2:flags=lanczos`, "unsharp=5:5:0.6");
  if (recipe.interpolate) v.push(`minterpolate=fps=${recipe.interpolate.fps}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`);
  if (recipe.text) {
    fs.writeFileSync(path.join(work, "title.txt"), recipe.text.text);
    const y = recipe.text.position === "top" ? "h*0.08" : recipe.text.position === "center" ? "(h-th)/2" : "h*0.86-th";
    const when = recipe.text.end ? `:enable='between(t,${recipe.text.start},${recipe.text.end})'` : recipe.text.start ? `:enable='gte(t,${recipe.text.start})'` : "";
    const tf = path.relative(FONT_DIR, path.join(work, "title.txt")).replace(/\\/g, "/").replace(/:/g, "\\:");
    v.push(`drawtext=fontfile=${FONT}:textfile='${tf}':fontcolor=${recipe.text.color}:fontsize=h*${recipe.text.size / 100}:x=(w-tw)/2:y=${y}:shadowcolor=black@0.55:shadowx=2:shadowy=2${when}`);
  }
  const baseLen = Math.max(0.1, ((t1 ?? info.seconds ?? 5) - t0) / (recipe.speed?.factor ?? 1));
  if (recipe.fade?.in) v.push(`fade=t=in:st=0:d=${recipe.fade.in}`);
  if (recipe.fade?.out) v.push(`fade=t=out:st=${Math.max(0, baseLen - recipe.fade.out).toFixed(2)}:d=${recipe.fade.out}`);

  let graph = `[0:v]${v.length ? v.join(",") : "null"}[v0]`;
  let vout = "v0";
  if (recipe.logo) {
    inputs.push("-i", path.join(dirs.uploads, recipe.logo.upload));
    const [x, y] = POS[recipe.logo.position];
    graph += `;[1:v]format=rgba,colorchannelmixer=aa=${recipe.logo.opacity}[lg];[lg][v0]scale2ref=w=main_w*${recipe.logo.scale}:h=ow/mdar[lg2][vb];[vb][lg2]overlay=${x}:${y}[v1]`;
    vout = "v1";
  }

  // audio
  const hasAudio = spawnHasAudio(src);
  const aParts = [];
  if (recipe.audio?.keepOriginal !== false && hasAudio) {
    const af = [];
    if (recipe.trim) af.push(`atrim=start=${t0}${t1 ? `:end=${t1}` : ""}`, "asetpts=PTS-STARTPTS");
    if (recipe.speed && recipe.speed.factor !== 1) af.push(atempo(recipe.speed.factor));
    af.push(`volume=${recipe.audio?.originalVolume ?? 1}`);
    graph += `;[0:a]${af.join(",")}[a0]`;
    aParts.push("[a0]");
  }
  let idx = inputs.filter((x) => x === "-i").length;
  if (recipe.audio?.music) {
    inputs.push("-stream_loop", "-1", "-i", path.join(dirs.uploads, recipe.audio.music));
    graph += `;[${idx}:a]volume=${recipe.audio.musicVolume},afade=t=out:st=${Math.max(0, baseLen - 1.5).toFixed(2)}:d=1.5[am]`;
    aParts.push("[am]");
    idx++;
  }
  if (recipe.audio?.voiceover) {
    inputs.push("-i", await voiceFile(recipe.audio.voiceover, work));
    graph += `;[${idx}:a]adelay=300|300[av]`;
    aParts.push("[av]");
    idx++;
  }
  let amap = null;
  if (aParts.length === 1) amap = aParts[0];
  else if (aParts.length > 1) {
    graph += `;${aParts.join("")}amix=inputs=${aParts.length}:duration=first:normalize=0[amix]`;
    amap = "[amix]";
  }

  const args = [...inputs, "-filter_complex", graph, "-map", `[${vout}]`];
  if (amap && recipe.export.format !== "gif") args.push("-map", amap);
  args.push("-t", baseLen.toFixed(3));
  if (recipe.export.format === "gif") {
    const pal = path.join(work, "pal.png");
    await ff([...inputs, "-filter_complex", `${graph};[${vout}]fps=15,scale='min(720,iw)':-2:flags=lanczos,palettegen[p]`, "-map", "[p]", "-t", baseLen.toFixed(3), pal]);
    await ff([...inputs, "-i", pal, "-filter_complex", `${graph};[${vout}]fps=15,scale='min(720,iw)':-2:flags=lanczos[g];[g][${inputs.filter((x) => x === "-i").length}:v]paletteuse`, "-t", baseLen.toFixed(3), dest], (s) => onProgress?.(s / baseLen));
  } else {
    await ff([...args, ...fmt.args, dest], (s) => onProgress?.(s / baseLen));
  }
  fs.rmSync(work, { recursive: true, force: true });
  const meta = probeMedia(dest) ?? {};
  const record = { id, jobId, outputIndex, recipe, file: path.basename(dest), seconds: meta.seconds ?? null, w: meta.w ?? null, h: meta.h ?? null, createdAt: Date.now() };
  writeJson(path.join(editsDir, `${id}.json`), record);
  return record;
}

function atempo(f) {
  // atempo accepts 0.5..2 per filter; chain for larger changes
  const parts = [];
  let x = f;
  while (x > 2) {
    parts.push("atempo=2");
    x /= 2;
  }
  while (x < 0.5) {
    parts.push("atempo=0.5");
    x /= 0.5;
  }
  parts.push(`atempo=${x.toFixed(4)}`);
  return parts.join(",");
}

function spawnHasAudio(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file], { encoding: "utf8", windowsHide: true });
  return Boolean((r.stdout ?? "").trim());
}

export function listEdits(jobId) {
  const d = creationFile(jobId, "edits");
  if (!fs.existsSync(d)) return [];
  return fs
    .readdirSync(d)
    .filter((f) => /^edit_.*\.json$/.test(f))
    .map((f) => readJson(path.join(d, f)))
    .filter(Boolean)
    .sort((a, b) => b.createdAt - a.createdAt);
}

// ------------------------------------------------------------------ multi-clip composition
const XFADES = ["fade", "dissolve", "wipeleft", "wiperight", "slideleft", "slideright", "circleopen", "smoothleft", "fadeblack", "fadewhite", "zoomin"];

/**
 * clips: [{ jobId, editId? }] in order. Every clip is scaled/padded to the first clip's frame and fps,
 * then joined with crossfades. Result goes to studio-data/compositions/<id>.mp4.
 */
export async function compose({ clips, transition = "fade", transitionSeconds = 0.6, aspect = null, music = null, musicVolume = 0.7, title = "Composition" }, { onProgress } = {}) {
  if (!Array.isArray(clips) || clips.length < 2) throw new Error("Choose at least two clips.");
  if (clips.length > 20) throw new Error("At most 20 clips.");
  const tr = XFADES.includes(transition) ? transition : "fade";
  const td = num(transitionSeconds, 0, 2, 0.6);
  const files = clips.map((c) => {
    const job = readJob(c.jobId);
    if (!job || job.status !== "completed" || job.outputs[0]?.type !== "video") throw new Error("Every item must be a finished video clip.");
    if (c.editId) {
      const e = listEdits(c.jobId).find((x) => x.id === c.editId);
      if (!e) throw new Error("Unknown edit.");
      return creationFile(c.jobId, path.join("edits", e.file));
    }
    return creationFile(c.jobId, job.outputs[0].file);
  });
  const metas = files.map((f) => probeMedia(f) ?? { seconds: 5, w: 1280, h: 720 });
  let W = metas[0].w || 1280;
  let H = metas[0].h || 720;
  if (aspect && ASPECTS[aspect]) {
    const a = ASPECTS[aspect];
    if (a >= 1) H = Math.round(W / a / 2) * 2;
    else W = Math.round(H * a / 2) * 2;
  }
  W = Math.round(W / 2) * 2;
  H = Math.round(H / 2) * 2;
  const dir = path.join(dirs.creations, "..", "compositions");
  fs.mkdirSync(dir, { recursive: true });
  const id = newId("comp");
  const dest = path.join(dir, `${id}.mp4`);
  const inputs = files.flatMap((f) => ["-i", f]);
  const norm = files.map((_, i) => `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=30,format=yuv420p,setsar=1[n${i}]`);
  let graph = norm.join(";");
  let last = "n0";
  let offset = metas[0].seconds;
  for (let i = 1; i < files.length; i++) {
    offset -= td;
    graph += `;[${last}][n${i}]xfade=transition=${tr}:duration=${td}:offset=${Math.max(0, offset).toFixed(3)}[x${i}]`;
    last = `x${i}`;
    offset += metas[i].seconds;
  }
  const total = offset;
  const args = [...inputs];
  if (music) {
    args.push("-stream_loop", "-1", "-i", path.join(dirs.uploads, describeUpload(music).id));
    graph += `;[${files.length}:a]volume=${num(musicVolume, 0, 2, 0.7)},afade=t=out:st=${Math.max(0, total - 2).toFixed(2)}:d=2[am]`;
  }
  args.push("-filter_complex", graph, "-map", `[${last}]`);
  if (music) args.push("-map", "[am]");
  args.push("-t", total.toFixed(3), ...EXPORTS.mp4.args, dest);
  await ff(args, (s) => onProgress?.(s / total));
  const rec = { id, title: String(title).slice(0, 80), clips, transition: tr, transitionSeconds: td, file: path.basename(dest), seconds: Math.round(total * 100) / 100, w: W, h: H, createdAt: Date.now() };
  writeJson(path.join(dir, `${id}.json`), rec);
  return rec;
}

export function listCompositions() {
  const dir = path.join(dirs.creations, "..", "compositions");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => readJson(path.join(dir, f))).filter(Boolean).sort((a, b) => b.createdAt - a.createdAt);
}

export const compositionFile = (name) => {
  const dir = path.resolve(dirs.creations, "..", "compositions");
  const f = path.resolve(dir, name);
  if (path.relative(dir, f).startsWith("..")) throw new Error("forbidden");
  return f;
};
