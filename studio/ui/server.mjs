// Local web app for making videos without touching code.   node studio/ui/server.mjs [--open]
// Listens on 127.0.0.1 only. Jobs live in jobs/<id>/ (ignored by git, private to this PC).
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { doctor, JOBS_DIR, ROOT } from "../lib/env.mjs";
import { imageSize } from "../lib/imagesize.mjs";
import { describeMedia, mediaKind } from "../lib/media.mjs";
import { newJobDir, readJson } from "../lib/pipeline.mjs";
import { editorAvailable } from "../lib/editor.mjs";
import { briefPrompt, changePrompt, writeScript } from "../lib/brain.mjs";
import { handleGen } from "../gen/api.mjs";
import { startEngine } from "../gen/engine.mjs";
import { motionRunner, paths as motionPaths, readState as motionState, writeBrief as writeMotionBrief } from "../lib/motion/pipeline.mjs";
import { approveBatch, BATCH_DIR, batchRunner, createBatch, listBatches, readBatch, summaryHtml } from "../lib/motion/batch.mjs";
import { DATA_DIR } from "../lib/motion/reference.mjs";
import { checkServerConfig, identify, mayAccess, serverConfig } from "./access.mjs";

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");
const PORT = Number(process.env.PORT ?? 4173);
fs.mkdirSync(JOBS_DIR, { recursive: true });

// Online mode (studio.xflow.gr, see access.mjs and docs/SERVER.md). Off on the desktop.
const SERVER = serverConfig();
const missingConfig = checkServerConfig(SERVER);
if (missingConfig.length) {
  console.error(`Online mode (STUDIO_SERVER=1) needs these settings in the environment:\n- ${missingConfig.join("\n- ")}`);
  process.exit(1);
}
if (SERVER.on) process.env.STUDIO_CLAUDE = "api"; // other people's videos never run on a personal Claude subscription
const STORY_OFF = "Story videos are not available online yet (they wait for the studio's own video engine). Photo animations and motion design work.";

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".ico": "image/x-icon", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".mov": "video/quicktime", ".m4v": "video/mp4", ".webm": "video/webm", ".mkv": "video/x-matroska", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".aac": "audio/aac", ".ogg": "audio/ogg", ".srt": "text/plain; charset=utf-8", ".json": "application/json", ".ttf": "font/ttf", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".gif": "image/gif" };
const VOICES = { af_heart: "Warm US woman", af_bella: "Bright US woman", af_nicole: "Calm US woman", am_michael: "Friendly US man", am_adam: "Deep US man", bf_emma: "UK woman", bm_george: "UK man" };

let busy = null; // id of the job currently being worked on
const jobFile = (id) => path.join(JOBS_DIR, id, "job.json");

// One video is made at a time (the PC/server has one set of CPU cores); the others wait in line in order.
const line = []; // [{ id, fn }]
const waiting = (id) => line.some((x) => x.id === id);
const inWork = (id) => busy === id || waiting(id);
function tellLine() {
  line.forEach((x, i) => patchJob(x.id, { progress: { stage: "queue", pct: 0, msg: i === 0 ? "Waiting: your video is next" : `Waiting: ${i} videos before yours` } }));
}
function runNext() {
  const next = line.shift();
  if (!next) return;
  busy = next.id;
  tellLine();
  Promise.resolve()
    .then(next.fn)
    .catch((e) => patchJob(next.id, { status: "error", error: e.message, progress: null }))
    .finally(() => {
      busy = null;
      runNext();
    });
}
/** Queues work on a job. `status` is shown while it waits (so the page keeps polling). */
function schedule(id, fn, status) {
  if (inWork(id)) throw Object.assign(new Error("This video is already being made or waiting in line."), { status: 409 });
  line.push({ id, fn });
  if (status) patchJob(id, { status, error: null });
  if (busy) tellLine();
  else runNext();
}
const readJob = (id) => (fs.existsSync(jobFile(id)) ? readJson(jobFile(id)) : null);
const saveJob = (job) => fs.writeFileSync(jobFile(job.id), JSON.stringify(job, null, 1));
function patchJob(id, p) {
  const j = readJob(id) ?? { id };
  Object.assign(j, p);
  saveJob(j);
  return j;
}
const validId = (id) => /^[a-z0-9-]+$/.test(id ?? "") && fs.existsSync(path.join(JOBS_DIR, id));

function runCli(id, cmd, extra = []) {
  return new Promise((resolve, reject) => {
    const owner = readJob(id)?.owner ?? "";
    const p = spawn(process.execPath, [path.join(ROOT, "studio", "cli.mjs"), cmd, path.join(JOBS_DIR, id), ...extra, "--json"], { cwd: ROOT, windowsHide: true, env: { ...process.env, STUDIO_USER: owner } });
    let result = null;
    let errMsg = null;
    let buf = "";
    p.stdout.on("data", (d) => {
      buf += d;
      const lines = buf.split("\n");
      buf = lines.pop();
      for (const l of lines) {
        try {
          const e = JSON.parse(l);
          if (e.event === "progress") patchJob(id, { progress: { stage: e.stage, pct: e.pct, msg: e.msg } });
          else if (e.event === "done") result = e;
          else if (e.event === "error") errMsg = e.message;
        } catch {}
      }
    });
    p.on("close", (code) => (code === 0 && result ? resolve(result) : reject(new Error(errMsg ?? `The ${cmd} step failed (exit ${code}).`))));
  });
}

async function writeAndPreview(id, prompt, force) {
  const dir = path.join(JOBS_DIR, id);
  try {
    patchJob(id, { status: "writing", error: null, progress: { stage: "script", pct: 0, msg: "Claude is writing your script" } });
    const { json, warnings } = await writeScript(prompt, { jobDir: dir, force, onStatus: (m) => patchJob(id, { progress: { stage: "script", pct: 0.5, msg: m } }) });
    fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify(json, null, 2));
    patchJob(id, { title: json.title, status: "previewing", warnings, progress: { stage: "preview", pct: 0, msg: "Drawing the scenes" } });
    const r = await runCli(id, "preview");
    patchJob(id, { status: "review", previews: r.scenes.map((s) => ({ id: s.id, type: s.type })), seconds: r.seconds, progress: null, previewAt: Date.now() });
  } catch (e) {
    patchJob(id, { status: "error", error: e.message, progress: null });
  }
}

const ANIMATE_FORMATS = ["9:16", "16:9", "1:1"];

/** The script of an animation job: one animate scene (no voice, no music). */
function animateScript(photo, a) {
  return {
    title: "Animated photo",
    format: ANIMATE_FORMATS.includes(a.format) ? a.format : "9:16",
    theme: "night",
    music: false,
    captions: false,
    scenes: [{ type: "animate", image: photo, duration: Math.min(20, Math.max(6, Number(a.seconds) || 10)), ...(a.prompt ? { direction: a.prompt } : {}) }],
  };
}

/** Turns a built job into a xFlow timeline project and opens it in xFlow's window (see lib/editor.mjs). */
async function editJob(id) {
  try {
    patchJob(id, { error: null, progress: { stage: "editor", pct: 0, msg: "Preparing the timeline editor" } });
    const r = await runCli(id, "edit");
    patchJob(id, { editor: r.project, progress: null });
  } catch (e) {
    patchJob(id, { editorError: e.message, progress: null });
  }
}

async function buildJob(id) {
  try {
    patchJob(id, { status: "building", error: null, progress: { stage: "voice", pct: 0, msg: "Starting" } });
    const r = await runCli(id, "build");
    const j = readJob(id);
    const outputs = [...(j.outputs ?? []), { video: path.basename(r.video), srt: path.basename(r.srt), thumbnail: path.basename(r.thumbnail), seconds: r.seconds, at: Date.now() }];
    patchJob(id, { status: "done", outputs, progress: null });
  } catch (e) {
    patchJob(id, { status: "error", error: e.message, progress: null });
  }
}

// ------------------------------------------------------------------ motion design (studio/MOTION.md)
const MOTION_STATUS = { "plan-review": "review", "stills-review": "review", done: "done", error: "error" };
/** A motion job's live status, whoever runs it (this server, the command line or a batch): from work/progress.json. */
function motionLive(dir, job) {
  const run = motionRunner(dir);
  if (run) return { status: "motion-working", progress: { stage: run.stage, pct: run.pct, msg: run.msg } };
  if (inWork(job.id)) return { status: "motion-working", progress: job.progress ?? null };
  const s = motionState(dir);
  return { status: MOTION_STATUS[s.stage] ?? "motion-stopped", progress: null, error: s.error ?? job.error ?? null };
}
/** Runs the motion pipeline for a job up to its next approval gate (or the render), in the background. */
async function motionRun(id, extra = []) {
  const dir = path.join(JOBS_DIR, id);
  try {
    patchJob(id, { status: "motion-working", error: null, progress: { stage: "start", pct: 0, msg: "Starting" } });
    await runCli(id, "motion", extra);
    const s = motionState(dir);
    patchJob(id, { status: MOTION_STATUS[s.stage] ?? "motion-working", error: s.error ?? null, progress: null, title: readJob(id).title });
  } catch (e) {
    patchJob(id, { status: "error", error: e.message, progress: null });
  }
}

let batchProc = null; // { id, proc } of the batch being worked on (one at a time, separate from `busy`)
function runBatchProc(id, extra = []) {
  if (batchProc) throw Object.assign(new Error("Another batch is running. Wait for it to finish."), { status: 409 });
  if (batchRunner(readBatch(id))) throw Object.assign(new Error("This batch is already being worked on (from the command line?). Wait for it to finish."), { status: 409 });
  const p = spawn(process.execPath, [path.join(ROOT, "studio", "cli.mjs"), "motion-batch", "--resume", id, ...extra, "--json"], { cwd: ROOT, windowsHide: true });
  batchProc = { id, proc: p };
  p.stdout.on("data", () => {});
  p.stderr.on("data", () => {});
  p.on("close", () => (batchProc = null));
}

/** A batch with each item's job state joined in (for the batch page). */
function batchView(id) {
  const b = readBatch(id);
  const job = (j) => {
    if (!j || !fs.existsSync(path.join(JOBS_DIR, j))) return null;
    const s = motionState(path.join(JOBS_DIR, j));
    const planFile = motionPaths(path.join(JOBS_DIR, j)).plan;
    const plan = fs.existsSync(planFile) ? readJson(planFile) : null;
    return { id: j, stage: s.stage, error: s.error ?? null, stills: (s.stills ?? []).length, output: s.outputs?.at(-1) ?? null, states: plan?.states?.map((x) => x.component) ?? null };
  };
  return { ...b, running: batchProc?.id === id || Boolean(batchRunner(b)), items: b.items.map((it) => ({ ...it, jobState: job(it.job) })), mix: b.mixJob ? job(b.mixJob) : null };
}

// ------------------------------------------------------------------ http helpers
const send = (res, code, body, type = "application/json") => {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let n = 0;
    req.on("data", (c) => {
      n += c.length;
      if (n > 250 * 1024 * 1024) return reject(new Error("Upload too large"));
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
      } catch (e) {
        reject(e);
      }
    });
  });

function serveFile(req, res, file) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, { error: "not found" });
  const size = fs.statSync(file).size;
  const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Number(range[2]) : size - 1;
    res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1 });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes", "Cache-Control": "no-store" });
  fs.createReadStream(file).pipe(res);
}

function safeAssetName(name, used) {
  let base = path.basename(name).toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  if (!mediaKind(base)) base += ".png";
  let out = base;
  for (let i = 2; used.has(out); i++) out = base.replace(/(\.[a-z0-9]+)$/, `-${i}$1`);
  used.add(out);
  return out;
}

const MAX_UPLOAD = 8 * 1024 ** 3; // one file, bytes

/** Streams the request body into jobs/<id>/assets/<name> (videos can be gigabytes: never held in memory). */
function receiveFile(req, dest) {
  return new Promise((resolve, reject) => {
    const tmp = dest + ".part";
    const out = fs.createWriteStream(tmp);
    let n = 0;
    const fail = (e) => {
      out.destroy();
      fs.rmSync(tmp, { force: true });
      reject(e);
    };
    req.on("data", (c) => {
      n += c.length;
      if (n > MAX_UPLOAD) {
        req.destroy();
        fail(new Error("That file is too large (limit 8 GB)."));
      }
    });
    req.on("error", fail);
    req.on("aborted", () => fail(new Error("Upload interrupted.")));
    out.on("error", fail);
    out.on("finish", () => {
      if (n === 0) return fail(new Error("The file is empty."));
      fs.renameSync(tmp, dest);
      resolve(n);
    });
    req.pipe(out);
  });
}

/** Drafts are uploads waiting for a brief; the ones left behind for over a day are removed. */
function sweepDrafts() {
  for (const d of fs.readdirSync(JOBS_DIR)) {
    const j = fs.existsSync(jobFile(d)) ? readJob(d) : null;
    if (j?.status === "draft" && Date.now() - (j.createdAt ?? 0) > 24 * 3600 * 1000) fs.rmSync(path.join(JOBS_DIR, d), { recursive: true, force: true });
  }
}
sweepDrafts();

/** "auto" format: portrait media -> 9:16, square -> 1:1, anything else -> 16:9. */
function autoFormat(files) {
  const f = files.find((x) => x.w && x.h);
  if (!f) return "16:9";
  const r = f.w / f.h;
  return r < 0.85 ? "9:16" : r < 1.18 ? "1:1" : "16:9";
}

function listJobs(user) {
  return fs
    .readdirSync(JOBS_DIR)
    .filter((d) => fs.existsSync(jobFile(d)))
    .map((d) => readJob(d))
    .filter((j) => j && j.id && j.status && j.status !== "draft" && mayAccess(user, j.owner))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
    .map((j) => {
      const outs = j.kind === "motion" ? motionState(path.join(JOBS_DIR, j.id)).outputs : j.outputs;
      const status = j.kind === "motion" ? motionLive(path.join(JOBS_DIR, j.id), j).status : j.status;
      return { id: j.id, kind: j.kind ?? null, title: j.title ?? j.brief?.about?.slice(0, 50) ?? j.id, status, createdAt: j.createdAt, owner: j.owner ?? null, thumb: outs?.length ? outs[outs.length - 1].thumbnail : null };
    });
}

/** The AI engine spends money: only this page may call it (blocks other websites and DNS-rebinding tricks). */
function sameOrigin(req) {
  const host = String(req.headers.host ?? "").toLowerCase();
  const origin = req.headers.origin;
  const online = SERVER.on && host === SERVER.host;
  const hostOk = online || /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const originOk = !origin || (online ? origin.toLowerCase() === `https://${SERVER.host}` : /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) && new URL(origin).port === String(PORT));
  const site = req.headers["sec-fetch-site"];
  return hostOk && originOk && (!site || site === "same-origin" || site === "none");
}

// ------------------------------------------------------------------ routes
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const p = decodeURIComponent(url.pathname);
    const user = await identify(req, SERVER);
    if (!user) return send(res, 401, `<!doctype html><meta charset="utf-8"><title>Sign in</title><p style="font:16px system-ui;margin:40px">Please open <a href="https://${SERVER.host}">https://${SERVER.host}</a> and sign in with your email.</p>`, "text/html; charset=utf-8");
    // changes only from the studio's own page (blocks other websites)
    if (req.method !== "GET" && !sameOrigin(req)) return send(res, 403, { error: "forbidden" });
    const own = (id) => mayAccess(user, readJob(id)?.owner);
    const storyOff = SERVER.on && !SERVER.story;

    if (p.startsWith("/api/gen/") || p.startsWith("/gen-files/") || p.startsWith("/gen-comp/")) {
      if (!sameOrigin(req)) return send(res, 403, { error: "forbidden" });
      // the AI Studio spends the company's money and holds its keys: administrators only when online
      if (!user.admin) return send(res, 403, { error: "The AI Studio is for administrators." });
      try {
        if (await handleGen(req, res, url, { send, readBody, receiveFile, serveFile })) return;
      } catch (e) {
        return send(res, e.status && e.status < 500 ? e.status : 400, { error: e.message, code: e.code ?? null, details: e.details ?? null });
      }
      return send(res, 404, { error: "not found" });
    }

    if (req.method === "GET" && p === "/api/status") return send(res, 200, { checks: doctor(), busy: busy && !own(busy) ? "another video" : busy, waiting: line.filter((x) => own(x.id)).map((x) => x.id), editor: !SERVER.on && editorAvailable(), voices: VOICES, jobs: listJobs(user), online: SERVER.on ? { email: user.email, admin: user.admin, story: SERVER.story } : null });

    if (req.method === "POST" && p === "/api/drafts") {
      const { id } = newJobDir(JOBS_DIR, "new");
      saveJob({ id, status: "draft", createdAt: Date.now(), files: [], owner: user.email });
      return send(res, 200, { id });
    }

    if (req.method === "POST" && p === "/api/jobs") {
      if (storyOff) return send(res, 403, { error: STORY_OFF });
      const b = await readBody(req);
      if (!b.about || String(b.about).trim().length < 8) return send(res, 400, { error: "Please describe what the video is about." });
      const { id, dir } = newJobDir(JOBS_DIR, b.about.split(/\s+/).slice(0, 4).join(" "));
      const used = new Set();
      const files = [];
      for (const f of b.files ?? []) {
        const name = safeAssetName(f.name, used);
        fs.writeFileSync(path.join(dir, "assets", name), Buffer.from(f.data, "base64"));
        const s = imageSize(path.join(dir, "assets", name));
        files.push({ name, role: f.role === "logo" ? "logo (brand logo)" : "screenshot / picture the person provided", isLogo: f.role === "logo", ...(s ? { w: s.w, h: s.h } : {}) });
      }
      const logo = files.find((f) => f.isLogo);
      const brief = {
        about: String(b.about).trim(),
        audience: b.audience ?? "",
        goal: b.goal ?? "",
        kind: b.kind ?? "explainer",
        length: Number(b.length) || 60,
        format: ["16:9", "9:16", "1:1"].includes(b.format) ? b.format : "16:9",
        theme: ["warm-light", "night", "clean-blue", "tsavalos"].includes(b.theme) ? b.theme : "warm-light",
        voice: VOICES[b.voice] ? b.voice : "af_heart",
        brandName: b.brandName ?? "",
        accent: /^#[0-9a-fA-F]{6}$/.test(b.accent ?? "") ? b.accent : "",
        notes: b.notes ?? "",
      };
      saveJob({ id, status: "writing", createdAt: Date.now(), brief, files, title: brief.about.slice(0, 50), owner: user.email });
      const force = {
        top: { format: brief.format, theme: brief.theme, voice: brief.voice, captions: true, music: true, ...(brief.accent ? { accent: brief.accent } : {}) },
        brand: { ...(brief.brandName ? { name: brief.brandName } : {}), ...(logo ? { logo: logo.name } : {}) },
      };
      schedule(id, () => writeAndPreview(id, briefPrompt(brief, files), force), "writing");
      return send(res, 200, { id });
    }

    if (req.method === "POST" && p === "/api/animate") {
      const b = await readBody(req);
      if (!b.data || !b.name) return send(res, 400, { error: "Please choose a photo first." });
      const prompt = String(b.prompt ?? "").trim().slice(0, 600);
      const ext = [".png", ".jpg", ".jpeg", ".webp"].includes(path.extname(String(b.name)).toLowerCase()) ? path.extname(String(b.name)).toLowerCase() : ".jpg";
      const { id, dir } = newJobDir(JOBS_DIR, "animation");
      const photo = `photo${ext}`;
      fs.writeFileSync(path.join(dir, "assets", photo), Buffer.from(b.data, "base64"));
      const animate = { prompt, format: ANIMATE_FORMATS.includes(b.format) ? b.format : "9:16", seconds: Math.min(20, Math.max(6, Number(b.seconds) || 10)), photo };
      fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify(animateScript(photo, animate), null, 2));
      saveJob({ id, kind: "animate", status: "building", createdAt: Date.now(), title: prompt.slice(0, 60) || "Animated photo", animate, owner: user.email });
      schedule(id, () => buildJob(id), "building");
      return send(res, 200, { id });
    }

    if (req.method === "GET" && p === "/api/batches") return send(res, 200, { batches: listBatches().filter((b) => mayAccess(user, b.owner)).map((b) => ({ id: b.id, mode: b.mode, status: b.status, createdAt: b.createdAt, items: b.items.length, running: batchProc?.id === b.id || Boolean(batchRunner(b)) })) });
    const bm = p.match(/^\/api\/batches\/([a-z0-9-]+)(?:\/(\w+))?$/);
    if (bm) {
      const [, bid, action] = bm;
      if (!fs.existsSync(path.join(BATCH_DIR, bid, "batch.json")) || !mayAccess(user, readBatch(bid).owner)) return send(res, 404, { error: "Unknown batch." });
      if (req.method === "GET" && !action) return send(res, 200, batchView(bid));
      if (req.method === "POST" && action === "approve") {
        approveBatch(bid);
        runBatchProc(bid);
        return send(res, 200, { ok: true });
      }
      if (req.method === "GET" && action === "summary") {
        const html = summaryHtml(bid, (kind, x) => (kind === "contact" ? `/ref-files/${x.sha1}/contact.png` : `/files/${encodeURIComponent(x.job)}/output/${encodeURIComponent(x.name)}`));
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        return res.end(html);
      }
      if (req.method === "POST" && action === "resume") {
        runBatchProc(bid);
        return send(res, 200, { ok: true });
      }
    }
    // reference contact sheets and the batch summary: /ref-files/<sha1>/contact.png, /ref-files/batch/<id>/summary.html
    const rf = p.match(/^\/ref-files\/([0-9a-f]{40})\/(contact\.png|keyframes\/k\d\d\.jpg)$/);
    if (req.method === "GET" && rf) return serveFile(req, res, path.join(DATA_DIR, "references", rf[1], rf[2]));

    const m = p.match(/^\/api\/jobs\/([a-z0-9-]+)(?:\/(\w+))?$/);
    if (m) {
      const [, id, action] = m;
      if (!validId(id) || !own(id)) return send(res, 404, { error: "Unknown video." });
      const dir = path.join(JOBS_DIR, id);

      if (req.method === "PUT" && action === "media") {
        const job = readJob(id);
        if (job?.status !== "draft") return send(res, 400, { error: "Files can only be added before the video is started." });
        const orig = String(url.searchParams.get("name") ?? "");
        if (!mediaKind(orig)) return send(res, 400, { error: `"${orig}" is not a supported file. Use photos (png, jpg, webp), videos (mp4, mov, webm, mkv) or music (mp3, wav, m4a).` });
        const used = new Set((job.files ?? []).map((x) => x.name));
        const name = safeAssetName(orig, used);
        const dest = path.join(dir, "assets", name);
        try {
          await receiveFile(req, dest);
        } catch (e) {
          return send(res, 400, { error: e.message });
        }
        const info = describeMedia(dest);
        if (info.kind !== "image" && !info.seconds) {
          fs.rmSync(dest, { force: true });
          return send(res, 400, { error: `"${orig}" could not be read as a ${info.kind}. Is the file damaged?` });
        }
        const entry = { name, original: orig, ...info };
        patchJob(id, { files: [...(job.files ?? []), entry] });
        return send(res, 200, entry);
      }
      if (req.method === "POST" && action === "unmedia") {
        const job = readJob(id);
        if (job?.status !== "draft") return send(res, 400, { error: "Too late to remove files." });
        const b = await readBody(req);
        const name = path.basename(String(b.name ?? ""));
        fs.rmSync(path.join(dir, "assets", name), { force: true });
        patchJob(id, { files: (job.files ?? []).filter((x) => x.name !== name) });
        return send(res, 200, { ok: true });
      }
      if (req.method === "POST" && action === "start") {
        if (storyOff) return send(res, 403, { error: STORY_OFF });
        const job = readJob(id);
        if (job?.status !== "draft") return send(res, 400, { error: "This video was already started." });
        const b = await readBody(req);
        const given = String(b.about ?? "").trim();
        const have = job.files ?? [];
        if (given.length < 8 && !have.length) return send(res, 400, { error: "Describe the video you want, or add photos and videos." });
        // the order the person arranged the files in; the logo is a photo they marked
        const order = Array.isArray(b.order) ? b.order.map(String) : [];
        const pos = (x) => (order.includes(x.name) ? order.indexOf(x.name) : 1e6);
        const logoName = have.find((x) => x.name === b.logo && x.kind === "image")?.name;
        const roles = { image: "photo / picture the person provided", video: "video clip the person provided (use it in a clip scene)", audio: "music the person provided (already set as the background music; do not use it in a scene)" };
        const files = [...have].sort((a, c) => pos(a) - pos(c)).map((x) => ({ ...x, role: x.name === logoName ? "logo (brand logo)" : roles[x.kind], isLogo: x.name === logoName }));
        const music = files.find((x) => x.kind === "audio");
        const visual = files.filter((x) => x.kind !== "audio" && !x.isLogo);
        const about = given.length >= 8 ? given : "A short showcase video made from the photos and clips the person uploaded.";
        const brief = {
          about,
          audience: b.audience ?? "",
          goal: b.goal ?? "",
          kind: b.kind ?? "explainer",
          length: [30, 60, 120].includes(Number(b.length)) ? Number(b.length) : 0,
          format: ["16:9", "9:16", "1:1"].includes(b.format) ? b.format : autoFormat(visual),
          theme: ["warm-light", "night", "clean-blue", "tsavalos"].includes(b.theme) ? b.theme : "night",
          voice: VOICES[b.voice] ? b.voice : "af_heart",
          brandName: b.brandName ?? "",
          accent: /^#[0-9a-fA-F]{6}$/.test(b.accent ?? "") ? b.accent : "",
          notes: b.notes ?? "",
          animate: Boolean(b.animate),
        };
        patchJob(id, { status: "writing", createdAt: Date.now(), brief, files, title: about.slice(0, 50) });
        const force = {
          top: { format: brief.format, theme: brief.theme, voice: brief.voice, captions: true, ...(music ? { music: music.name } : {}), ...(brief.accent ? { accent: brief.accent } : {}) },
          brand: { ...(brief.brandName ? { name: brief.brandName } : {}), ...(logoName ? { logo: logoName } : {}) },
        };
        schedule(id, () => writeAndPreview(id, briefPrompt(brief, files), force), "writing");
        return send(res, 200, { id });
      }

      if (req.method === "POST" && action === "animate") {
        // "Animate a photo" from a draft: one uploaded photo + what should move (no story engine needed)
        const job = readJob(id);
        if (job?.status !== "draft") return send(res, 400, { error: "This video was already started." });
        const b = await readBody(req);
        const photoFile = (job.files ?? []).find((x) => x.kind === "image" && x.name === path.basename(String(b.photo ?? ""))) ?? (job.files ?? []).find((x) => x.kind === "image");
        if (!photoFile) return send(res, 400, { error: "Add a photo to animate first." });
        const prompt = String(b.prompt ?? "").trim().slice(0, 600);
        const format = ANIMATE_FORMATS.includes(b.format) ? b.format : autoFormat([photoFile]);
        const animate = { prompt, format, seconds: Math.min(20, Math.max(6, Number(b.seconds) || 10)), photo: photoFile.name };
        fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify(animateScript(photoFile.name, animate), null, 2));
        patchJob(id, { kind: "animate", status: "building", createdAt: Date.now(), title: prompt.slice(0, 60) || "Animated photo", animate });
        schedule(id, () => buildJob(id), "building");
        return send(res, 200, { id });
      }

      if (req.method === "POST" && action === "motion") {
        // start motion design from a draft: videos are references (bulk), an audio file is the song
        const job = readJob(id);
        if (job?.status !== "draft") return send(res, 400, { error: "This video was already started." });
        const b = await readBody(req);
        const files = job.files ?? [];
        const refs = files.filter((x) => x.kind === "video");
        const song = files.find((x) => x.kind === "audio");
        const opts = {
          about: String(b.about ?? "").trim().slice(0, 1200),
          states: String(b.states ?? "").split(/[,\n>]+/).map((x) => x.trim()).filter(Boolean).slice(0, 24),
          accent: /^#[0-9a-fA-F]{6}$/.test(b.accent ?? "") ? b.accent : null,
          format: ["1:1", "16:9", "9:16"].includes(b.format) ? b.format : "auto",
          mood: ["bright", "calm", "dark"].includes(b.mood) ? b.mood : "bright",
          notes: String(b.notes ?? "").slice(0, 1200),
        };
        if (refs.length) {
          if (batchProc) return send(res, 409, { error: "Another batch is running. Wait for it to finish." });
          const batch = createBatch(refs.map((x) => path.join(dir, "assets", x.name)), { ...opts, owner: user.email, mode: b.mode === "mix" ? "mix" : "each", parallel: Number(b.parallel) === 2 ? 2 : 1, autoApprove: Boolean(b.autoApprove), song: song ? path.join(dir, "assets", song.name) : null });
          fs.rmSync(dir, { recursive: true, force: true }); // the references now live in the batch folder
          runBatchProc(batch.id);
          return send(res, 200, { batch: batch.id });
        }
        if (opts.about.length < 4 && !opts.states.length) return send(res, 400, { error: "Describe the motion video (or list its states), or add reference videos." });
        writeMotionBrief(dir, { ...opts, format: opts.format === "auto" ? "1:1" : opts.format, song: song ? path.join(dir, "assets", song.name) : null });
        patchJob(id, { kind: "motion", status: "motion-working", createdAt: Date.now(), title: (opts.about || opts.states.join(" → ")).slice(0, 60) });
        schedule(id, () => motionRun(id, b.autoApprove ? ["--yes"] : []), "motion-working");
        return send(res, 200, { id });
      }
      if (req.method === "POST" && action === "motionstep") {
        const job = readJob(id);
        if (job?.kind !== "motion") return send(res, 400, { error: "This is not a motion design video." });
        const b = await readBody(req);
        const extra = b.action === "approve" ? ["--approve"] : b.action === "change" ? ["--change", String(b.change ?? "").trim().slice(0, 1200)] : b.action === "again" ? ["--again"] : [];
        if (b.action === "change" && !String(b.change ?? "").trim()) return send(res, 400, { error: "Tell me what to change." });
        schedule(id, () => motionRun(id, extra), "motion-working");
        return send(res, 200, { ok: true });
      }

      if (req.method === "GET" && !action) {
        const job = readJob(id);
        if (job?.kind === "motion") {
          const mp = motionPaths(dir);
          const rj = (f) => (fs.existsSync(f) ? readJson(f) : null);
          const tl = rj(mp.timeline);
          return send(res, 200, { ...job, ...motionLive(dir, job), motion: { brief: rj(mp.brief), state: motionState(dir), plan: rj(mp.plan), timeline: tl && { duration: tl.duration, bpm: tl.bpm, period: tl.period, beats: tl.beats, states: tl.states.map((s) => ({ id: s.id, component: s.component, content: s.content, beat: s.beat, beats: s.beats, t0: s.t0, t1: s.t1 })), actions: tl.actions, width: tl.width, height: tl.height } } });
        }
        const vfile = path.join(dir, "video.json");
        const sfile = path.join(dir, "work", "animate", "s1", "summary.json");
        return send(res, 200, { ...job, script: fs.existsSync(vfile) ? readJson(vfile) : null, plan: job.kind === "animate" && fs.existsSync(sfile) ? readJson(sfile) : null });
      }
      if (req.method === "POST" && action === "reanimate") {
        const job = readJob(id);
        if (job?.kind !== "animate") return send(res, 400, { error: "This is not an animation." });
        const b = await readBody(req);
        const animate = {
          ...job.animate,
          prompt: b.prompt === undefined ? job.animate.prompt : String(b.prompt).trim().slice(0, 600),
          format: ANIMATE_FORMATS.includes(b.format) ? b.format : job.animate.format,
          seconds: Math.min(20, Math.max(6, Number(b.seconds) || job.animate.seconds)),
        };
        fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify(animateScript(animate.photo, animate), null, 2));
        patchJob(id, { animate, title: animate.prompt.slice(0, 60) || "Animated photo" });
        schedule(id, () => buildJob(id), "building");
        return send(res, 200, { ok: true });
      }
      if (req.method === "POST" && action === "revise") {
        if (storyOff) return send(res, 403, { error: STORY_OFF });
        const b = await readBody(req);
        if (!b.change || !String(b.change).trim()) return send(res, 400, { error: "Tell me what to change." });
        const job = readJob(id);
        const logo = (job.files ?? []).find((f) => f.isLogo);
        const change = String(b.change).trim();
        schedule(id, () => writeAndPreview(id, changePrompt(readJson(path.join(dir, "video.json")), change, job.files ?? []), {
          top: { format: job.brief.format, theme: job.brief.theme, voice: job.brief.voice, ...(job.brief.accent ? { accent: job.brief.accent } : {}) },
          brand: { ...(job.brief.brandName ? { name: job.brief.brandName } : {}), ...(logo ? { logo: logo.name } : {}) },
        }), "writing");
        return send(res, 200, { ok: true });
      }
      if (req.method === "POST" && action === "scene") {
        const b = await readBody(req);
        const file = path.join(dir, "video.json");
        const v = readJson(file);
        const sc = v.scenes.find((s, i) => (s.id ?? `s${i + 1}`) === b.sceneId);
        if (!sc) return send(res, 404, { error: "Unknown scene." });
        sc.narration = String(b.narration ?? "").trim();
        if (!sc.narration) delete sc.narration;
        fs.writeFileSync(file, JSON.stringify(v, null, 2));
        return send(res, 200, { ok: true });
      }
      if (req.method === "POST" && action === "build") {
        if (storyOff && readJob(id)?.kind !== "animate") return send(res, 403, { error: STORY_OFF });
        schedule(id, () => buildJob(id), "building");
        return send(res, 200, { ok: true });
      }
      if (req.method === "POST" && action === "editor") {
        if (SERVER.on) return send(res, 400, { error: "The timeline editor (xFlow) is a desktop program; it is not available online. Download the video instead." });
        if (!editorAvailable()) return send(res, 400, { error: "The timeline editor (xFlow) is not installed on this PC." });
        if (!fs.existsSync(path.join(dir, "work", "props.json"))) return send(res, 400, { error: "Make the video first, then open it in the editor." });
        patchJob(id, { editorError: null });
        schedule(id, () => editJob(id));
        return send(res, 200, { ok: true });
      }
      if (req.method === "POST" && action === "open") {
        const out = path.join(dir, "output");
        fs.mkdirSync(out, { recursive: true });
        if (!SERVER.on && process.platform === "win32") spawn("explorer.exe", [out], { detached: true, stdio: "ignore" }).unref();
        return send(res, 200, { ok: true });
      }
      if (req.method === "POST" && action === "delete") {
        if (inWork(id)) return send(res, 409, { error: "This video is being made right now." });
        fs.rmSync(dir, { recursive: true, force: true });
        return send(res, 200, { ok: true });
      }
    }

    // job files: /files/<id>/<relative path>
    const f = p.match(/^\/files\/([a-z0-9-]+)\/(.+)$/);
    if (req.method === "GET" && f && validId(f[1]) && own(f[1])) {
      const base = path.join(JOBS_DIR, f[1]);
      const file = path.resolve(base, f[2]);
      const rel = path.relative(base, file);
      const first = rel.split(path.sep)[0];
      if (rel.startsWith("..") || path.isAbsolute(rel) || !["output", "assets"].includes(first) && !rel.startsWith(path.join("work", "preview")) && !rel.startsWith(path.join("work", "beatcheck"))) return send(res, 403, { error: "forbidden" });
      return serveFile(req, res, file);
    }

    if (req.method === "GET") {
      const name = p === "/" ? "index.html" : p.slice(1);
      const file = path.resolve(PUBLIC, name);
      if (file.startsWith(PUBLIC)) return serveFile(req, res, file);
    }
    send(res, 404, { error: "not found" });
  } catch (e) {
    send(res, e.status ?? 500, { error: e.message });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  const url = `http://localhost:${PORT}`;
  console.log(`Video Studio is running at ${url}  (close this window to stop it)`);
  startEngine();
  if (process.argv.includes("--open") && process.platform === "win32") spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
});
server.on("error", (e) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${PORT} is already in use. Video Studio may already be open at http://localhost:${PORT}` : e.message);
  process.exit(1);
});
