// Motion design pipeline (studio/MOTION.md). Claude writes only plan.json and motion.html; code does the rest.
//   beats -> plan -> (approve plan) -> html -> beatcheck -> (approve render) -> render
// A job is jobs/<id>/ with motion.json (the brief), work/ (beats, plan, timeline, stills, mix) and output/ (videos).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT, TTS_PY } from "../env.mjs";
import { callClaude, extractJson, MOTION_INSTRUCTIONS, motionFixHtmlPrompt, motionHtmlPrompt, motionPlanChangePrompt, motionPlanPrompt } from "../brain.mjs";
import { validatePlan, placePlan, MOTION_FORMATS } from "./plan.mjs";
import { checkMotionHtml, extractHtml } from "./htmlcheck.mjs";
import { beatCheck, buildPage, renderVideo, runTool, smokeTest } from "./render.mjs";

const noop = () => {};
const PY = path.join(ROOT, "studio", "py");
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8").replace(/^﻿/, ""));
const writeJson = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2));

export const STAGES = ["new", "plan-review", "html", "stills-review", "rendering", "done", "error"];

export function paths(dir) {
  const work = path.join(dir, "work");
  return {
    brief: path.join(dir, "motion.json"),
    html: path.join(dir, "motion.html"),
    work,
    beats: path.join(work, "beats.json"),
    plan: path.join(work, "plan.json"),
    timeline: path.join(work, "timeline.json"),
    page: path.join(work, "page.html"),
    stills: path.join(work, "beatcheck"),
    state: path.join(work, "motion-state.json"),
    output: path.join(dir, "output"),
  };
}

export function loadBrief(dir) {
  const p = paths(dir);
  if (!fs.existsSync(p.brief)) throw new Error(`No motion.json in ${dir}. Make one with: node studio/cli.mjs motion new "<what it shows>"`);
  const m = readJson(p.brief);
  if (m.kind !== "motion") throw new Error(`${p.brief} is not a motion brief (kind must be "motion").`);
  m.format = MOTION_FORMATS[m.format] ? m.format : "1:1";
  return m;
}

export function readState(dir) {
  const f = paths(dir).state;
  return fs.existsSync(f) ? readJson(f) : { stage: "new", approvedPlan: false, approvedRender: false, outputs: [], warnings: [] };
}
function patchState(dir, patch) {
  const s = { ...readState(dir), ...patch, updatedAt: Date.now() };
  fs.mkdirSync(paths(dir).work, { recursive: true });
  writeJson(paths(dir).state, s);
  return s;
}

function py(args, onLine = noop) {
  return new Promise((resolve, reject) => {
    const p = spawn(TTS_PY, ["-I", ...args], { windowsHide: true });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => {
      out += d;
      String(d).split(/\r?\n/).forEach((l) => l && onLine(l));
    });
    p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (c) => (c === 0 ? resolve(out) : reject(new Error(`${path.basename(args[0])} failed: ${(err || out).slice(-800)}`))));
  });
}

/** Creates jobs/<id>/motion.json. `song` is a path to copy into assets (or null = a generated royalty-free song). */
export function writeBrief(dir, m) {
  fs.mkdirSync(path.join(dir, "assets"), { recursive: true });
  const brief = {
    kind: "motion",
    about: String(m.about ?? "").trim(),
    states: Array.isArray(m.states) ? m.states.map(String).filter(Boolean) : [],
    accent: /^#[0-9a-fA-F]{6}$/.test(m.accent ?? "") ? m.accent : null,
    format: MOTION_FORMATS[m.format] ? m.format : "1:1",
    bars: Number.isInteger(m.bars) ? m.bars : null,
    bpm: Number(m.bpm) > 0 ? Number(m.bpm) : 120,
    mood: ["bright", "calm", "dark"].includes(m.mood) ? m.mood : "bright",
    song: null,
    notes: m.notes ?? "",
    ...(m.style ? { style: m.style } : {}),
    ...(m.reference ? { reference: m.reference } : {}),
  };
  if (m.song) {
    const name = `song${path.extname(m.song).toLowerCase() || ".mp3"}`;
    if (path.resolve(m.song) !== path.resolve(dir, "assets", name)) fs.copyFileSync(m.song, path.join(dir, "assets", name));
    brief.song = `assets/${name}`;
  }
  writeJson(paths(dir).brief, brief);
  return brief;
}

// ------------------------------------------------------------------ steps
/** beats: the song's grid (numpy). With no song, a royalty-free song is synthesized at the brief's tempo. */
export async function stepBeats(dir, emit = noop) {
  const m = loadBrief(dir);
  const p = paths(dir);
  fs.mkdirSync(p.work, { recursive: true });
  emit({ stage: "beats", pct: 0, msg: "Finding the beat grid" });
  let beats;
  if (m.song) {
    const song = path.join(dir, m.song);
    if (!fs.existsSync(song)) throw new Error(`The song ${m.song} is missing from the job folder.`);
    await py([path.join(PY, "beats.py"), song, p.beats, "--bpm-hint", String(m.bpm || 120)]);
    beats = readJson(p.beats);
    beats.generated = false;
  } else {
    // generated song: the grid is exact by construction; numpy checks it on a sample render
    const sample = path.join(p.work, "song-sample.wav");
    await py([path.join(PY, "motion_audio.py"), "song", sample, "--bpm", String(m.bpm), "--bars", "4", "--mood", m.mood]);
    await py([path.join(PY, "beats.py"), sample, p.beats, "--bpm-hint", String(m.bpm)]);
    const measured = readJson(p.beats);
    const period = 60 / m.bpm;
    const drift = Math.abs(measured.downbeat - Math.round(measured.downbeat / period) * period);
    beats = { bpm: m.bpm, beat_period: period, downbeat: 0, beats: Array.from({ length: 32 * 4 + 1 }, (_, i) => Math.round(i * period * 1e5) / 1e5), duration: 32 * 4 * period, generated: true, mood: m.mood, measured: { bpm: measured.bpm, downbeat: measured.downbeat, offByMs: Math.round(drift * 1000) } };
    fs.rmSync(sample, { force: true });
  }
  writeJson(p.beats, beats);
  emit({ stage: "beats", pct: 1, msg: `${beats.bpm.toFixed(1)} BPM, starts on the downbeat at ${beats.downbeat.toFixed(3)} s` });
  return beats;
}

/** Asks Claude for a plan (or a change to it), validates, and gives it two chances to fix reported errors. */
export async function stepPlan(dir, emit = noop, { change } = {}) {
  const m = loadBrief(dir);
  const p = paths(dir);
  const beats = fs.existsSync(p.beats) ? readJson(p.beats) : await stepBeats(dir, emit);
  emit({ stage: "plan", pct: 0.1, msg: change ? "Claude is changing the plan" : "Claude is planning the states on the beat grid" });
  let prompt = change && fs.existsSync(p.plan) ? motionPlanChangePrompt(readJson(p.plan), change, beats) : motionPlanPrompt(m, beats, m.style);
  for (let attempt = 0; ; attempt++) {
    const text = await callClaude(prompt, { instruction: MOTION_INSTRUCTIONS.plan, timeoutMs: 300000 });
    let raw = null;
    let r;
    try {
      raw = extractJson(text);
      raw.format = m.format; // decided by the person
      if (m.bars && !change) raw.bars = m.bars;
      r = validatePlan(raw);
    } catch (e) {
      r = { errors: [e.message], warnings: [] };
    }
    if (!r.errors.length) {
      const plan = { ...r.plan, bpm: beats.bpm };
      writeJson(p.plan, plan);
      const timeline = placePlan(plan, beats);
      writeJson(p.timeline, timeline);
      const warnings = [...r.warnings];
      if (!beats.generated && timeline.musicStart + timeline.duration > beats.duration + 0.01) warnings.push(`The song is shorter than the video (${beats.duration.toFixed(1)} s from the downbeat at ${timeline.musicStart.toFixed(2)} s, video ${timeline.duration.toFixed(1)} s): the song repeats.`);
      patchState(dir, { stage: "plan-review", approvedPlan: false, approvedRender: false, planWarnings: warnings, error: null });
      emit({ stage: "plan", pct: 1, msg: `${plan.states.length} states over ${plan.bars} bars (${timeline.duration.toFixed(2)} s)` });
      return { plan, timeline, warnings };
    }
    if (attempt >= 2) throw Object.assign(new Error("Claude's plan had problems that could not be fixed automatically:\n- " + r.errors.join("\n- ")), { errors: r.errors });
    emit({ stage: "plan", pct: 0.3 + attempt * 0.2, msg: `Fixing the plan (attempt ${attempt + 1})` });
    prompt = `${motionPlanPrompt(m, beats, m.style)}\n\n---\nYour previous plan.json had these errors:\n- ${r.errors.join("\n- ")}\n\nPrevious plan:\n${raw ? JSON.stringify(raw) : text.slice(0, 20000)}\n\nReturn the corrected complete plan.json only.`;
  }
}

export function approve(dir, gate = "auto") {
  const s = readState(dir);
  if (gate === "plan" || (gate === "auto" && s.stage === "plan-review")) return patchState(dir, { approvedPlan: true });
  if (gate === "render" || (gate === "auto" && s.stage === "stills-review")) return patchState(dir, { approvedPlan: true, approvedRender: true });
  if (gate === "all") return patchState(dir, { approvedPlan: true, approvedRender: true });
  return s;
}

const exampleFiles = () => ({
  example: fs.readFileSync(path.join(ROOT, "studio", "motion", "example.html"), "utf8"),
  examplePlan: fs.readFileSync(path.join(ROOT, "studio", "motion", "example.plan.json"), "utf8"),
});

/** Checks a page end to end: static rules, a test seek through the video, the beat stills and the loop. */
async function checkPage(dir, html, timeline, emit) {
  const p = paths(dir);
  const st = checkMotionHtml(html);
  if (st.errors.length) return { errors: st.errors, warnings: st.warnings };
  fs.writeFileSync(p.page, buildPage(html, timeline));
  const times = Array.from({ length: 24 }, (_, i) => (i / 24) * timeline.duration).concat([timeline.duration]);
  const smoke = await smokeTest(p.page, timeline, times);
  if (smoke.length) return { errors: smoke, warnings: st.warnings };
  const bc = await beatCheck(p.page, timeline, p.stills, emit);
  return { errors: bc.errors, warnings: [...st.warnings, ...bc.warnings], stills: bc.stills, engine: bc.engine, loop: bc.loop };
}

/** html + beatcheck: Claude writes motion.html (after the plan is approved); code checks it; up to two repair rounds. */
export async function stepHtml(dir, emit = noop, { change } = {}) {
  const m = loadBrief(dir);
  const p = paths(dir);
  const state = readState(dir);
  if (!state.approvedPlan) throw new Error("The plan is not approved yet. Approve it first (node studio/cli.mjs motion <job> --approve).");
  const plan = readJson(p.plan);
  const beats = readJson(p.beats);
  const timeline = placePlan(plan, beats);
  writeJson(p.timeline, timeline);
  patchState(dir, { stage: "html", error: null });
  let html = change && fs.existsSync(p.html) ? fs.readFileSync(p.html, "utf8") : null;
  let problems = change ? [`The person asks for this change: ${change}`] : null;
  let last = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    emit({ stage: "html", pct: attempt / 3, msg: attempt === 0 && !html ? "Claude is writing the animation (a few minutes)" : `Claude is fixing the animation (round ${attempt + 1})` });
    const prompt = html && problems ? motionFixHtmlPrompt(html, problems, plan) : motionHtmlPrompt(plan, timeline, { ...exampleFiles(), style: m.style, notes: m.notes });
    const text = await callClaude(prompt, { instruction: MOTION_INSTRUCTIONS.html, timeoutMs: 900000 });
    try {
      html = extractHtml(text);
    } catch (e) {
      problems = [e.message];
      continue;
    }
    fs.writeFileSync(p.html, html);
    emit({ stage: "beatcheck", pct: 0, msg: "Checking the page and drawing one frame per beat" });
    last = await checkPage(dir, html, timeline, emit);
    if (!last.errors.length) break;
    problems = last.errors;
  }
  if (!last || last.errors.length) {
    const errs = last?.errors ?? problems ?? ["Claude did not return a page."];
    patchState(dir, { stage: "error", error: "The animation still has problems:\n- " + errs.join("\n- "), htmlErrors: errs });
    throw Object.assign(new Error("The animation still has problems after 3 rounds:\n- " + errs.join("\n- ")), { errors: errs });
  }
  return patchState(dir, { stage: "stills-review", approvedRender: false, stills: last.stills, warnings: last.warnings, loop: last.loop, engine: last.engine, error: null });
}

/** Re-runs only the checks on the current motion.html (after a hand edit). */
export async function stepBeatcheck(dir, emit = noop) {
  const p = paths(dir);
  const timeline = placePlan(readJson(p.plan), readJson(p.beats));
  const r = await checkPage(dir, fs.readFileSync(p.html, "utf8"), timeline, emit);
  if (r.errors.length) {
    patchState(dir, { stage: "error", error: "- " + r.errors.join("\n- "), htmlErrors: r.errors });
    throw Object.assign(new Error("The page has problems:\n- " + r.errors.join("\n- ")), { errors: r.errors });
  }
  return patchState(dir, { stage: "stills-review", stills: r.stills, warnings: r.warnings, loop: r.loop, engine: r.engine, error: null });
}

function uniqueBase(outDir, slug) {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  let base = path.join(outDir, `${slug}-${stamp}`);
  for (let i = 2; fs.existsSync(`${base}.mp4`); i++) base = path.join(outDir, `${slug}-${stamp}-${i}`);
  return base;
}

/** The sound: the song (or a generated one) cut on the bar line, the UI sounds placed by their peaks, wrapped for the loop. */
export async function makeMotionAudio(dir, timeline, emit = noop) {
  const m = loadBrief(dir);
  const p = paths(dir);
  const beats = readJson(p.beats);
  const sounds = path.join(p.work, "sounds");
  if (!fs.existsSync(path.join(sounds, "sounds.json"))) await py([path.join(PY, "motion_audio.py"), "sounds", sounds]);
  let music = m.song ? path.join(dir, m.song) : null;
  let musicStart = timeline.musicStart;
  if (!music) {
    music = path.join(p.work, "song.wav");
    emit({ stage: "audio", pct: 0.2, msg: "Making a royalty-free song for this loop" });
    await py([path.join(PY, "motion_audio.py"), "song", music, "--bpm", String(beats.bpm), "--bars", String(Math.ceil((timeline.bars * timeline.beatsPerBar) / 4)), "--mood", beats.mood ?? m.mood]);
    musicStart = 0;
  }
  const spec = path.join(p.work, "mix-spec.json");
  writeJson(spec, { music, musicStart, duration: timeline.duration, sounds, loop: timeline.loop, events: timeline.actions.filter((a) => a.sound !== "none").map((a) => ({ t: a.t, sound: a.sound, gain: a.do === "hover" ? 0.5 : 1 })) });
  const mix = path.join(p.work, "mix.wav");
  emit({ stage: "audio", pct: 0.6, msg: "Placing the UI sounds on the beats" });
  await py([path.join(PY, "motion_audio.py"), "mix", spec, mix]);
  return mix;
}

/** render: the full video (only after the render is approved). Never overwrites an earlier export. */
export async function stepRender(dir, emit = noop) {
  const p = paths(dir);
  const state = readState(dir);
  if (!state.approvedRender) throw new Error("The beat stills are not approved yet. Approve them first (node studio/cli.mjs motion <job> --approve).");
  const plan = readJson(p.plan);
  const timeline = placePlan(plan, readJson(p.beats));
  fs.writeFileSync(p.page, buildPage(fs.readFileSync(p.html, "utf8"), timeline));
  patchState(dir, { stage: "rendering", error: null });
  const mix = await makeMotionAudio(dir, timeline, emit);
  const r = await renderVideo(p.page, timeline, p.work, emit);
  emit({ stage: "finish", pct: 0.2, msg: "Adding the sound" });
  fs.mkdirSync(p.output, { recursive: true });
  const slug = (plan.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "motion").slice(0, 50);
  const base = uniqueBase(p.output, slug);
  const stretch = timeline.duration / r.seconds; // audio follows the whole-frame length of the loop
  const af = Math.abs(stretch - 1) > 1e-6 ? ["-af", `atempo=${stretch.toFixed(6)}`] : [];
  await runTool("ffmpeg", ["-y", "-v", "error", "-i", r.silent, "-i", mix, ...af, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-t", r.seconds.toFixed(4), "-movflags", "+faststart", `${base}.mp4`]);
  const thumbT = timeline.states[Math.min(1, timeline.states.length - 1)].t0 + timeline.period * 0.6;
  await runTool("ffmpeg", ["-y", "-v", "error", "-ss", thumbT.toFixed(3), "-i", `${base}.mp4`, "-frames:v", "1", "-q:v", "3", `${base}.jpg`]).catch(() => {});
  const out = { video: path.basename(`${base}.mp4`), thumbnail: path.basename(`${base}.jpg`), seconds: r.seconds, fps: timeline.fps, size: `${timeline.width}x${timeline.height}`, engine: r.engine, renderSeconds: Math.round(r.renderSeconds), at: Date.now() };
  const s = patchState(dir, { stage: "done", outputs: [...(readState(dir).outputs ?? []), out] });
  emit({ stage: "finish", pct: 1, msg: "Done" });
  return { ...out, video: `${base}.mp4`, thumbnail: `${base}.jpg`, state: s };
}

/**
 * Runs whatever is next for a job and stops at each approval gate (unless approved / yes).
 *   step: "all" (default) | "beats" | "plan" | "html" | "beatcheck" | "render"
 */
/** The process working on a motion job right now (pid from work/progress.json), or null. */
export function motionRunner(dir) {
  const f = path.join(dir, "work", "progress.json");
  if (!fs.existsSync(f)) return null;
  const pr = readJson(f);
  if (!pr.pid) return null;
  try {
    process.kill(pr.pid, 0);
    return pr;
  } catch {
    return null; // closed or crashed: the job can be continued
  }
}

/**
 * Runs a motion job up to its next approval gate. Writes work/progress.json (pid + the latest progress line) so the
 * web UI shows progress for jobs run from the command line or a batch too, and refuses to run one job twice at once.
 */
export async function runMotion(dir, emit = noop, opts = {}) {
  const other = motionRunner(dir);
  if (other && other.pid !== process.pid) throw new Error(`This motion job is already being worked on (process ${other.pid}). Wait for it to finish.`);
  const f = path.join(dir, "work", "progress.json");
  fs.mkdirSync(path.dirname(f), { recursive: true });
  let last = 0;
  const write = (e, pid) => fs.writeFileSync(f, JSON.stringify({ pid, stage: e.stage ?? null, pct: e.pct ?? 0, msg: e.msg ?? "", at: Date.now() }));
  let latest = { stage: "start", pct: 0, msg: "Starting" };
  write(latest, process.pid);
  const tee = (e) => {
    latest = e;
    if (Date.now() - last > 400) {
      last = Date.now();
      write(e, process.pid);
    }
    emit(e);
  };
  try {
    return await runMotionSteps(dir, tee, opts);
  } finally {
    write(latest, null);
  }
}

async function runMotionSteps(dir, emit, { step = "all", approveGate = null, yes = false, change = null, again = false } = {}) {
  const p = paths(dir);
  if (approveGate) approve(dir, approveGate);
  if (yes) approve(dir, "all");
  let s = readState(dir);
  if (step === "beats") return { stage: s.stage, beats: await stepBeats(dir, emit) };
  if (step === "plan" || (change && (s.stage === "plan-review" || s.stage === "new"))) {
    if (!fs.existsSync(p.beats)) await stepBeats(dir, emit);
    await stepPlan(dir, emit, { change });
    if (yes) approve(dir, "all");
    if (step === "plan" || !yes) return readState(dir);
    change = null;
  }
  if (step === "html") return stepHtml(dir, emit, { change });
  if (step === "beatcheck") return stepBeatcheck(dir, emit);
  if (step === "render") return stepRender(dir, emit);
  // all: from where we are to the next gate
  if (!fs.existsSync(p.beats)) await stepBeats(dir, emit);
  s = readState(dir);
  if (!fs.existsSync(p.plan) || s.stage === "new") {
    await stepPlan(dir, emit);
    if (yes) approve(dir, "all");
  }
  s = readState(dir);
  if (!s.approvedPlan) return s; // gate 1: the state list on the beat grid
  if (change || !fs.existsSync(p.html) || !["stills-review", "rendering", "done"].includes(s.stage)) {
    await stepHtml(dir, emit, { change });
    if (yes) approve(dir, "all");
  }
  s = readState(dir);
  if (!s.approvedRender) return s; // gate 2: the beat stills
  if (s.stage === "done" && !again && !change) return s; // already made; --again renders a new version
  await stepRender(dir, emit);
  return readState(dir);
}

export const tmpDir = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `studio-${name}-`));
