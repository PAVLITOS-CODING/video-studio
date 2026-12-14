// The whole video pipeline. Only the script (video.json) needs an AI; everything below is plain code.
//   video.json -> validate -> voice (Kokoro) -> timeline -> mix (ffmpeg) -> render (Remotion) -> mp4 + srt
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { concurrency, DEFAULT_MUSIC, REMOTION_DIR, requireRemotion, TTS_PY, ROOT } from "./env.mjs";
import { prepareAnimations } from "./animate.mjs";
import { isAnimateOnly, renderAnimateOnly } from "./animateonly.mjs";
import { prepareLogos3d } from "./logos3d.mjs";
import { prepareProducts } from "./product.mjs";
import { buildProps, estimateSeconds, toSrt } from "./timeline.mjs";
import { finishAvailable, finishVideo } from "./finish.mjs";
import { generateMusic } from "./music.mjs";
import { validateVideo } from "./validate.mjs";

const noop = () => {};

/**
 * Which renderer draws the story video: "remotion" (default) or "native" (our own engine in engine/, see
 * docs/engine/ENGINE_ARCHITECTURE.md). Chosen per call with { renderer } or for the process with VS_RENDERER.
 */
export function rendererOf(opts = {}) {
  const r = opts.renderer ?? process.env.VS_RENDERER ?? "remotion";
  if (r !== "remotion" && r !== "native") throw new Error(`Unknown renderer "${r}". Use "remotion" or "native".`);
  return r;
}
const nativeEngine = () => import("../../engine/node/studio.mjs");

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
}

/** Loads and validates jobs/<id>/video.json. */
export function loadJob(jobDir) {
  const file = path.join(jobDir, "video.json");
  if (!fs.existsSync(file)) return { errors: [`No video.json in ${jobDir}`], warnings: [], video: null };
  let raw;
  try {
    raw = readJson(file);
  } catch (e) {
    return { errors: [`video.json is not valid JSON: ${e.message}`], warnings: [], video: null };
  }
  return validateVideo(raw, { jobDir });
}

function run(cmd, args, { onLine = noop, cwd } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, windowsHide: true });
    let tail = "";
    const feed = (d) => {
      const s = d.toString();
      tail = (tail + s).slice(-4000);
      s.split(/\r?\n/).forEach((l) => l && onLine(l));
    };
    p.stdout.on("data", feed);
    p.stderr.on("data", feed);
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(tail) : reject(new Error(`${path.basename(cmd)} failed (exit ${code}):\n${tail.slice(-1500)}`))));
  });
}

function prepareWork(jobDir) {
  const work = path.join(jobDir, "work");
  const pub = path.join(work, "public");
  fs.rmSync(pub, { recursive: true, force: true });
  fs.mkdirSync(path.join(pub, "assets"), { recursive: true });
  const assets = path.join(jobDir, "assets");
  if (fs.existsSync(assets)) fs.cpSync(assets, path.join(pub, "assets"), { recursive: true });
  return { work, pub };
}

async function bundleJob(pub, emit, label) {
  const { bundle } = requireRemotion("@remotion/bundler");
  const { ensureBrowser } = requireRemotion("@remotion/renderer");
  emit({ stage: "engine", pct: 0, msg: "Preparing the video engine (first time can take a minute)" });
  await ensureBrowser();
  const serveUrl = await bundle({
    entryPoint: path.join(REMOTION_DIR, "src", "index.ts"),
    publicDir: pub,
    onProgress: (p) => emit({ stage: "engine", pct: p / 100, msg: label }),
  });
  return serveUrl;
}

/** Fast storyboard: one still image per scene using estimated timing. No voice, no audio, nothing slow. */
export async function preview(jobDir, emit = noop, opts = {}) {
  const renderer = rendererOf(opts);
  const { errors, warnings, video } = loadJob(jobDir);
  if (errors.length) throw Object.assign(new Error("The script has problems:\n- " + errors.join("\n- ")), { errors });
  const { work, pub } = prepareWork(jobDir);
  const est = {};
  for (const s of video.scenes) if (s.narration) est[s.id] = estimateSeconds(s.narration, video.speed);
  const props = buildProps(video, est, { jobDir });
  await prepareAnimations(props, jobDir, pub, emit, { mode: "preview" });
  await prepareLogos3d(props, jobDir, pub, emit);
  await prepareProducts(props, jobDir, pub, emit);
  const outDir = path.join(work, "preview");
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const stills = props.scenes.map((s) => {
    // a logo flight is best shown mid-flight, with the pieces swirling in
    const local = s.type === "logos3d" ? Math.round(s.durationFrames * 0.6) : Math.min(s.durationFrames - 12, Math.round(s.leadFrames + Math.max(30, s.voiceFrames * 0.85)));
    return { frame: s.startFrame + local, output: path.join(outDir, `${s.id}.png`) };
  });
  const files = stills.map((s) => s.output);
  if (renderer === "native") {
    emit({ stage: "engine", pct: 0, msg: "Preparing the video engine" });
    const { renderStudioStills } = await nativeEngine();
    await renderStudioStills({ publicDir: pub, props, stills, scale: 0.5, onProgress: ({ done, total }) => emit({ stage: "preview", pct: done / total, msg: `Scene ${done} of ${total}` }) });
  } else {
    const serveUrl = await bundleJob(pub, emit, "Preparing the video engine");
    const { selectComposition, renderStill } = requireRemotion("@remotion/renderer");
    const composition = await selectComposition({ serveUrl, id: "StudioVideo", inputProps: props });
    for (let i = 0; i < stills.length; i++) {
      await renderStill({ composition, serveUrl, output: stills[i].output, frame: stills[i].frame, inputProps: props, imageFormat: "png", scale: 0.5 });
      emit({ stage: "preview", pct: (i + 1) / stills.length, msg: `Scene ${i + 1} of ${stills.length}` });
    }
  }
  return { warnings, scenes: props.scenes.map((s, i) => ({ id: s.id, type: s.type, image: files[i] })), seconds: props.durationInFrames / props.fps };
}

/** Voice for every scene; only re-speaks lines whose text/voice/speed changed. Returns { [id]: seconds }. */
async function makeVoice(video, work, emit) {
  const dir = path.join(work, "voice");
  fs.mkdirSync(dir, { recursive: true });
  const mfile = path.join(dir, "manifest.json");
  const manifest = fs.existsSync(mfile) ? readJson(mfile) : {};
  const lines = video.scenes.filter((s) => s.narration);
  const hash = (s) => crypto.createHash("sha1").update(`${video.voice}|${video.speed}|${s.narration}`).digest("hex");
  const todo = lines.filter((s) => manifest[s.id]?.hash !== hash(s) || !fs.existsSync(path.join(dir, `${s.id}.wav`)));
  if (todo.length) {
    const spec = path.join(work, "tts-spec.json");
    fs.writeFileSync(spec, JSON.stringify({ voice: video.voice, speed: video.speed, lines: todo.map((s) => ({ id: s.id, text: s.narration })) }));
    let done = 0;
    const out = await run(TTS_PY, ["-I", path.join(ROOT, "studio", "py", "tts.py"), spec, dir], {
      onLine: (l) => {
        if (l.startsWith("voice ")) emit({ stage: "voice", pct: ++done / todo.length, msg: `Recording narration ${done} of ${todo.length}` });
      },
    });
    const m = out.match(/DURATIONS (\{.*\})/);
    if (!m) throw new Error("The voice engine did not report any timings.");
    const durs = JSON.parse(m[1]);
    for (const s of todo) manifest[s.id] = { hash: hash(s), seconds: durs[s.id] };
    fs.writeFileSync(mfile, JSON.stringify(manifest, null, 1));
  } else emit({ stage: "voice", pct: 1, msg: "Narration unchanged, reusing it" });
  return Object.fromEntries(lines.map((s) => [s.id, manifest[s.id].seconds]));
}

async function makeAudio(video, props, voiceSeconds, work, jobDir, emit) {
  emit({ stage: "audio", pct: 0, msg: "Mixing voice and music" });
  const total = props.durationInFrames / props.fps;
  const layout = path.join(work, "voice-layout.json");
  fs.writeFileSync(
    layout,
    JSON.stringify({
      total,
      items: props.scenes.filter((s) => voiceSeconds[s.id]).map((s) => ({ file: path.join(work, "voice", `${s.id}.wav`), start: (s.startFrame + s.leadFrames) / props.fps })),
    }),
  );
  const voiceWav = path.join(work, "voice.wav");
  await run(TTS_PY, ["-I", path.join(ROOT, "studio", "py", "voice_track.py"), layout, voiceWav]);

  let music = null;
  if (video.music === true && fs.existsSync(DEFAULT_MUSIC)) music = DEFAULT_MUSIC;
  else if (typeof video.music === "string") music = path.join(jobDir, "assets", video.music);
  else if (video.music && typeof video.music === "object") {
    try {
      music = await generateMusic(video.music, total, work, emit);
    } catch (e) {
      emit({ stage: "music", pct: 1, msg: `Music could not be composed, using the default music instead (${e.message.split("\n")[0]})` });
      music = fs.existsSync(DEFAULT_MUSIC) ? DEFAULT_MUSIC : null;
    }
    emit({ stage: "audio", pct: 0.5, msg: "Mixing voice and music" });
  }

  const T = total.toFixed(2);
  const voiceChain = "aformat=sample_rates=48000:channel_layouts=mono,highpass=f=75,acompressor=threshold=0.09:ratio=3:attack=6:release=140:makeup=2,equalizer=f=3200:t=q:w=1.0:g=2";
  const out = path.join(work, "mix.m4a");
  const args = ["-y", "-v", "error", "-i", voiceWav];
  let flt;
  if (music) {
    args.push("-stream_loop", "-1", "-i", music);
    flt =
      `[1:a]atrim=0:${T},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,volume=0.5,afade=t=in:st=0:d=1.5,afade=t=out:st=${Math.max(0, total - 3).toFixed(2)}:d=3[m];` +
      `[0:a]${voiceChain},pan=stereo|c0=c0|c1=c0,asplit=2[v1][v2];` +
      `[m][v2]sidechaincompress=threshold=0.03:ratio=6:attack=18:release=500:makeup=1[md];` +
      `[md][v1]amix=inputs=2:normalize=0:duration=longest,loudnorm=I=-16:TP=-1.5:LRA=11,atrim=0:${T}[out]`;
  } else {
    flt = `[0:a]${voiceChain},pan=stereo|c0=c0|c1=c0,loudnorm=I=-16:TP=-1.5:LRA=11,apad,atrim=0:${T}[out]`;
  }
  args.push("-filter_complex", flt, "-map", "[out]", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", out);
  await run("ffmpeg", args);
  emit({ stage: "audio", pct: 1, msg: "Audio ready" });
  return out;
}

/** jobs/<id>/output/<title-slug>-<yyyymmddhhmm> (a new name per build, so finished exports are never overwritten). */
function outputBase(jobDir, video) {
  const slug = (video.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "video").slice(0, 50);
  const outDir = path.join(jobDir, "output");
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  return path.join(outDir, `${slug}-${stamp}`);
}

export async function build(jobDir, emit = noop, opts = {}) {
  const renderer = rendererOf(opts);
  const { errors, warnings, video } = loadJob(jobDir);
  if (errors.length) throw Object.assign(new Error("The script has problems:\n- " + errors.join("\n- ")), { errors });
  const { work, pub } = prepareWork(jobDir);

  const voiceSeconds = await makeVoice(video, work, emit);
  const props = buildProps(video, voiceSeconds, { jobDir });
  await prepareAnimations(props, jobDir, pub, emit, { mode: "build" });
  await prepareLogos3d(props, jobDir, pub, emit);
  await prepareProducts(props, jobDir, pub, emit);
  fs.writeFileSync(path.join(work, "props.json"), JSON.stringify(props, null, 1));
  if (isAnimateOnly(video)) {
    // only an animated photo: FFmpeg puts it together, no video engine needed (see animateonly.mjs)
    const base = outputBase(jobDir, video);
    const seconds = await renderAnimateOnly(props, pub, base, emit);
    emit({ stage: "finish", pct: 1, msg: "Done" });
    return { video: `${base}.mp4`, srt: `${base}.srt`, thumbnail: `${base}.jpg`, seconds, warnings };
  }
  const mix = await makeAudio(video, props, voiceSeconds, work, jobDir, emit);

  const silent = path.join(work, "silent.mp4");
  const onRender = (progress) => emit({ stage: "render", pct: progress, msg: `Rendering video ${Math.round(progress * 100)}%` });
  if (renderer === "native") {
    emit({ stage: "engine", pct: 0, msg: "Preparing the video engine" });
    const { renderStudioVideo } = await nativeEngine();
    await renderStudioVideo({ publicDir: pub, props, output: silent, concurrency: concurrency(), onProgress: onRender });
  } else {
    const serveUrl = await bundleJob(pub, emit, "Preparing the video engine");
    const { selectComposition, renderMedia } = requireRemotion("@remotion/renderer");
    const composition = await selectComposition({ serveUrl, id: "StudioVideo", inputProps: props });
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: silent,
      inputProps: props,
      crf: 16,
      imageFormat: "jpeg",
      muted: true,
      concurrency: concurrency(),
      onProgress: ({ progress }) => onRender(progress),
    });
  }

  // Optional polish through xFlow (60 fps, grain, glow...). Its output is already broadcast range.
  let finished = null;
  if (video.finish) {
    if (!finishAvailable()) warnings.push(`"finish": "${video.finish}" was skipped because xFlow is not installed (see studio/AUTHORING.md).`);
    else {
      try {
        finished = await finishVideo({ input: silent, output: path.join(work, "finished.mp4"), workDir: path.join(work, "finish"), preset: video.finish, emit });
      } catch (e) {
        warnings.push(`"finish" failed and was skipped: ${e.message}`);
      }
    }
  }

  emit({ stage: "finish", pct: 0, msg: "Finishing the file" });
  const base = outputBase(jobDir, video);
  // Remotion's JPEG frames are full-range; convert to broadcast range so colours match everywhere.
  // The native engine already writes broadcast range (BT.709 TV), so its picture is only muxed with the audio.
  if (finished || renderer === "native") {
    await run("ffmpeg", ["-y", "-v", "error", "-i", finished ?? silent, "-i", mix, "-c:v", "copy", "-c:a", "copy", "-movflags", "+faststart", "-shortest", `${base}.mp4`]);
  } else {
    await run("ffmpeg", [
      "-y", "-v", "error", "-i", silent, "-i", mix,
      "-vf", "scale=in_range=pc:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p",
      "-c:v", "libx264", "-crf", "16", "-preset", "medium",
      "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
      "-c:a", "copy", "-movflags", "+faststart", "-shortest", `${base}.mp4`,
    ]);
  }
  fs.writeFileSync(`${base}.srt`, toSrt(props));
  await run("ffmpeg", ["-y", "-v", "error", "-ss", "2", "-i", `${base}.mp4`, "-frames:v", "1", "-q:v", "3", `${base}.jpg`]).catch(() => {});
  emit({ stage: "finish", pct: 1, msg: "Done" });
  return { video: `${base}.mp4`, srt: `${base}.srt`, thumbnail: `${base}.jpg`, seconds: props.durationInFrames / props.fps, warnings };
}

/**
 * The picture without burned-in captions, for editing in xFlow (where captions are real, restylable layers).
 * Reuses the last build's props, voice and cached animations; only the Remotion render runs again.
 */
export async function renderEditorPicture(jobDir, emit = noop, opts = {}) {
  const file = path.join(jobDir, "work", "props.json");
  if (!fs.existsSync(file)) throw new Error("Build the video first (there is nothing to edit yet).");
  const props = { ...readJson(file), captions: false };
  const { work, pub } = prepareWork(jobDir);
  await prepareAnimations(props, jobDir, pub, emit, { mode: "build" });
  await prepareLogos3d(props, jobDir, pub, emit);
  await prepareProducts(props, jobDir, pub, emit);
  const output = path.join(work, "silent-nocaptions.mp4");
  if (rendererOf(opts) === "native") {
    const { renderStudioVideo } = await nativeEngine();
    await renderStudioVideo({ publicDir: pub, props, output, concurrency: concurrency(), onProgress: (progress) => emit({ stage: "editor", pct: progress * 0.9, msg: `Rendering the editable picture ${Math.round(progress * 100)}%` }) });
    return output;
  }
  const serveUrl = await bundleJob(pub, emit, "Preparing the video engine");
  const { selectComposition, renderMedia } = requireRemotion("@remotion/renderer");
  const composition = await selectComposition({ serveUrl, id: "StudioVideo", inputProps: props });
  await renderMedia({
    composition, serveUrl, codec: "h264", outputLocation: output, inputProps: props, crf: 16, imageFormat: "jpeg", muted: true, concurrency: concurrency(),
    onProgress: ({ progress }) => emit({ stage: "editor", pct: progress * 0.9, msg: `Rendering the editable picture ${Math.round(progress * 100)}%` }),
  });
  return output;
}

export function newJobDir(jobsDir, name = "video") {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "video";
  const id = `${new Date().toISOString().slice(0, 10)}-${slug}-${crypto.randomBytes(2).toString("hex")}`;
  const dir = path.join(jobsDir, id);
  fs.mkdirSync(path.join(dir, "assets"), { recursive: true });
  return { id, dir };
}

export const tmpBrainDir = () => {
  const d = path.join(os.tmpdir(), "studio-brain");
  fs.mkdirSync(d, { recursive: true });
  return d;
};
