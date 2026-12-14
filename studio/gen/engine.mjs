// Generation engine: quotes, approvals, an asynchronous job queue that survives restarts, downloads, confirmed charges.
//
// Life of a job:
//   quote (estimate + budget check, nothing sent) --approve--> pending --> submitting --> queued --> processing
//   --> downloading --> completed          (or failed / cancelled / needs_check)
// Money rules:
//   * nothing is sent to a paid provider without an approved quote (a click, or a preset auto-approve limit);
//   * a quote can be used once (double clicks / duplicate requests cannot create two paid jobs);
//   * the submit call is made once. If its answer is lost, the job becomes "needs_check" and is NOT resent;
//   * polling, result fetching and downloads are free and are retried;
//   * the estimate and the charge confirmed by the provider are stored separately.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { shapeWarnings } from "./shape.mjs";
import { dirs, readJson, writeJson, newId, sha256, stableStringify, fileHash, appendLedger, TENANT, getSettings } from "./core/store.mjs";
import { getModel, loadCatalog } from "./catalog/catalog.mjs";
import { buildInput } from "./catalog/capabilities.mjs";
import { estimateCost } from "./pricing.mjs";
import { applyPresets } from "./presets.mjs";
import { checkBudget } from "./budget.mjs";
import { getProvider } from "./providers/index.mjs";
import { probeMedia, mediaKind } from "../lib/media.mjs";
import { imageSize } from "../lib/imagesize.mjs";

const QUOTE_TTL = 15 * 60 * 1000;
const QUOTES_FILE = path.join(dirs.cache, "quotes.json");
const UPLOAD_URLS = path.join(dirs.cache, "upload-urls.json");
const MAX_ACTIVE = 2; // jobs being submitted/generated at the same time
const ACTIVE = new Set(["submitting", "queued", "processing", "downloading", "cancel_requested"]);
export const STATUS_GROUP = { pending: "Pending", submitting: "Processing", queued: "Processing", processing: "Processing", downloading: "Processing", cancel_requested: "Processing", completed: "Completed", failed: "Failed", cancelled: "Cancelled", needs_check: "Needs checking" };

// ------------------------------------------------------------------ job records
const jobDir = (id) => path.join(dirs.creations, id);
const jobFile = (id) => path.join(jobDir(id), "job.json");
export const readJob = (id) => (/^gen_[a-z0-9]+$/.test(id ?? "") ? readJson(jobFile(id)) : null);

function saveJob(job) {
  job.updatedAt = Date.now();
  writeJson(jobFile(job.id), job);
  return job;
}

function setStatus(job, status, msg = null, extra = {}) {
  Object.assign(job, extra, { status });
  job.history = [...(job.history ?? []), { at: Date.now(), status, ...(msg ? { msg } : {}) }].slice(-40);
  saveJob(job);
  appendLedger("generations", { event: `job.${status}`, jobId: job.id, model: job.modelId, provider: job.provider.id, requestId: job.provider.requestId ?? null, estimated: job.cost?.estimated ?? null, mock: job.mock, ...(msg ? { msg } : {}) });
  return job;
}

export function listJobs() {
  if (!fs.existsSync(dirs.creations)) return [];
  return fs
    .readdirSync(dirs.creations)
    .map((d) => readJson(path.join(dirs.creations, d, "job.json")))
    .filter(Boolean)
    .sort((a, b) => b.createdAt - a.createdAt);
}

// ------------------------------------------------------------------ uploads (local inputs)
/** Stores an input file under its content hash (same photo twice = one file). Returns its descriptor. */
export function registerUpload(srcFile, originalName) {
  const kind = mediaKind(originalName);
  if (!kind) throw new Error("Use a photo (png, jpg, webp), a video (mp4, mov, webm) or audio (mp3, wav, m4a).");
  const id = `${fileHash(srcFile).slice(0, 24)}${path.extname(originalName).toLowerCase()}`;
  const dest = path.join(dirs.uploads, id);
  if (!fs.existsSync(dest)) fs.renameSync(srcFile, dest);
  else fs.rmSync(srcFile, { force: true });
  return describeUpload(id, originalName);
}

export function describeUpload(id, originalName = null) {
  if (!/^[a-f0-9]{24}\.[a-z0-9]+$/.test(id ?? "")) throw new Error("Unknown upload.");
  const file = path.join(dirs.uploads, id);
  if (!fs.existsSync(file)) throw new Error("That uploaded file is no longer on this PC. Add it again.");
  const kind = mediaKind(id);
  const info = kind === "image" ? imageSize(file) ?? {} : probeMedia(file) ?? {};
  return { id, kind, name: originalName ?? id, w: info.w ?? null, h: info.h ?? null, seconds: info.seconds ? Math.round(info.seconds * 10) / 10 : null };
}

const uploadPath = (id) => path.join(dirs.uploads, describeUpload(id).id);
const FILE_ROLES = ["startImage", "endImage", "sourceVideo"];
const LIST_ROLES = ["middleImages", "referenceImages", "referenceVideos", "referenceAudio"];

/** Replace upload ids by provider URLs (uploads are free; URLs are cached so files are not sent twice). */
async function resolveFiles(provider, req) {
  const cache = readJson(UPLOAD_URLS, {});
  const days = getSettings().retention.cdnDays || 30;
  const one = async (id) => {
    const key = `${provider.id}:${id}`;
    const hit = cache[key];
    if (hit && Date.now() - hit.at < (days - 1) * 86400000) return hit.url;
    const url = await provider.uploadFile(uploadPath(id));
    cache[key] = { url, at: Date.now() };
    writeJson(UPLOAD_URLS, cache);
    return url;
  };
  const out = { ...req };
  for (const k of FILE_ROLES) if (req[k]) out[k] = await one(req[k]);
  for (const k of LIST_ROLES) if (req[k]?.length) out[k] = await Promise.all(req[k].map(one));
  return out;
}

function placeholderFiles(req) {
  const out = { ...req };
  for (const k of FILE_ROLES) if (req[k]) out[k] = `upload://${req[k]}`;
  for (const k of LIST_ROLES) if (req[k]?.length) out[k] = req[k].map((x) => `upload://${x}`);
  return out;
}

// ------------------------------------------------------------------ quotes
const loadQuotes = () => readJson(QUOTES_FILE, {});
function saveQuotes(q) {
  const now = Date.now();
  for (const [k, v] of Object.entries(q)) if (now - v.createdAt > 24 * 3600 * 1000) delete q[k];
  writeJson(QUOTES_FILE, q);
}

const cleanRequest = (r) => {
  const keep = ["prompt", "negativePrompt", "startImage", "endImage", "middleImages", "referenceImages", "referenceVideos", "sourceVideo", "referenceAudio", "duration", "resolution", "aspectRatio", "audio", "seed", "cameraMotion", "draft", "hdr", "numImages", "task"];
  const out = {};
  for (const k of keep) if (r[k] !== undefined && r[k] !== null && r[k] !== "" && !(Array.isArray(r[k]) && !r[k].length)) out[k] = r[k];
  return out;
};

/**
 * Estimate + budget check + capability check. Sends nothing to any provider.
 * spec: { modelId, request, presets: {camera, effects[], look, productGuard}, count, projectId, test (use mock provider), parentId, title }
 */
export function createQuote(spec) {
  const model = getModel(spec.modelId);
  if (!model) throw new Error("Choose a model.");
  if (!model.available) throw new Error(model.problem ?? `${model.name} is not available right now.`);
  const test = Boolean(spec.test);
  const settings = getSettings();
  if (!test && !settings.providers[model.provider]?.enabled) throw new Error(`${model.provider} is turned off in Settings.`);
  // Google Flow runs on its owner's personal subscription (docs/LEGAL-COMPLIANCE.md B9): never on the shared online studio
  if (!test && model.provider === "flow" && process.env.STUDIO_SERVER === "1") throw new Error("Google Flow is personal and works only in the desktop studio, not online. Choose a fal.ai model.");
  if (!test && model.priceStale) throw new Error(model.problem);
  const providerId = test ? "mock" : model.provider;
  const provider = getProvider(providerId);
  const ready = provider.ready();
  if (!ready.ok) throw new Error(ready.reason);

  const base = cleanRequest(spec.request ?? {});
  for (const k of [...FILE_ROLES, ...LIST_ROLES]) for (const id of [base[k]].flat().filter(Boolean)) describeUpload(id); // exists?
  const { request, applied } = applyPresets(model, base, spec.presets ?? {});
  if (!request.prompt && model.profile.roles.prompt?.required) throw new Error("Describe what should happen in the clip.");
  // capability check now (with placeholder URLs) so unsupported options fail before approval
  const nativePreview = buildInput(model.profile, placeholderFiles(request));
  const refVideoSeconds = (request.referenceVideos ?? []).reduce((a, id) => a + (describeUpload(id).seconds ?? 0), 0);
  const count = Math.max(1, Math.min(8, Math.trunc(Number(spec.count) || 1)));
  const estimate = estimateCost(model, { ...request, referenceVideoSeconds: refVideoSeconds, count });
  const jobs = listJobs();
  const budget = checkBudget(jobs, { perGeneration: estimate.perGeneration, total: estimate.total, projectId: spec.projectId ?? null, mock: test, currency: estimate.currency });

  const fileHashes = {};
  for (const k of [...FILE_ROLES, ...LIST_ROLES]) if (request[k]) fileHashes[k] = request[k]; // upload ids are content hashes
  // an explicit "variation" is intentional: it gets its own hash (models without a seed give a new result anyway)
  const inputHash = sha256(stableStringify({ provider: providerId, endpoint: model.endpoint, input: nativePreview, files: fileHashes, ...(spec.variation ? { variation: newId("v") } : {}) }));
  const duplicates = jobs.filter((j) => j.inputHash === inputHash && !["failed", "cancelled"].includes(j.status)).map((j) => ({ id: j.id, status: j.status, createdAt: j.createdAt }));
  const quote = {
    id: newId("q"),
    createdAt: Date.now(),
    expiresAt: Date.now() + QUOTE_TTL,
    used: false,
    test,
    title: String(spec.title ?? request.prompt ?? model.name).slice(0, 80),
    modelId: model.id,
    modelName: model.name,
    providerId,
    providerLabel: provider.label,
    endpoint: model.endpoint,
    kind: model.kind,
    mode: model.mode,
    request,
    presets: spec.presets ?? {},
    applied,
    projectId: spec.projectId ?? null,
    parentId: spec.parentId ?? null,
    count,
    estimate: test ? { ...estimate, realWouldBe: estimate.total, perGeneration: 0, total: 0, lines: [...estimate.lines, "Test mode: mock provider, $0 (a real run would cost the amount above)"] } : estimate,
    budget,
    inputHash,
    duplicates,
    shapeWarnings: shapeWarnings(
      [["start", request.startImage], ["end", request.endImage]].filter(([, id]) => id && describeUpload(id).kind === "image").map(([role, id]) => ({ role, ...describeUpload(id) })),
      model.kind === "video" ? request.aspectRatio : null,
      model.profile.aspectRatios ?? [],
    ),
    nativeInput: nativePreview,
  };
  const all = loadQuotes();
  all[quote.id] = quote;
  saveQuotes(all);
  return quote;
}

/** Turns an approved quote into jobs. approval: { by: "user" | "auto", acceptDuplicate } */
export function approveQuote(quoteId, { by = "user", acceptDuplicate = false } = {}) {
  const all = loadQuotes();
  const q = all[quoteId];
  if (!q) throw new Error("This estimate is no longer valid. Press Estimate again.");
  if (q.used) throw new Error("This estimate was already used (the generation is already in your queue).");
  if (Date.now() > q.expiresAt) throw new Error("This estimate expired (prices and budgets may have changed). Press Estimate again.");
  if (q.duplicates.length && !acceptDuplicate) throw new Error("You already made exactly this generation. Confirm that you want to pay for it again, or create a variation.");
  // budgets may have changed since the quote (another job finished, settings edited)
  const budget = checkBudget(listJobs(), { perGeneration: q.estimate.perGeneration, total: q.estimate.total, projectId: q.projectId, mock: q.test, currency: q.estimate.currency });
  if (!budget.ok) throw new Error(budget.blocks.join(" "));
  if (by === "auto" && (q.shapeWarnings ?? []).length) throw new Error("This generation needs your approval (photo shape).");
  if (by === "auto" && !budget.autoApprovable) throw new Error("This generation needs your approval.");
  q.used = true;
  q.usedAt = Date.now();
  saveQuotes(all);
  const model = getModel(q.modelId);
  const jobs = [];
  for (let i = 0; i < q.count; i++) {
    const request = { ...q.request };
    // several generations of one quote = variations: give each its own seed where the model has one
    if (q.count > 1 && model.profile.supports.seed && request.seed === undefined) request.seed = Math.floor(Math.random() * 2 ** 31);
    const job = {
      id: newId("gen"),
      ...TENANT,
      title: q.title,
      kind: q.kind,
      mode: q.mode,
      modelId: q.modelId,
      modelName: q.modelName,
      mock: q.test,
      provider: { id: q.providerId, endpoint: q.endpoint },
      request,
      presets: q.presets,
      applied: q.applied,
      projectId: q.projectId,
      parentId: q.parentId,
      inputHash: q.inputHash,
      quoteId: q.id,
      approval: { by, at: Date.now(), acceptDuplicate },
      cost: { estimated: q.estimate.perGeneration, estimateLines: q.estimate.lines, confirmed: null, currency: q.estimate.currency ?? "USD" },
      outputs: [],
      favorite: false,
      createdAt: Date.now(),
      history: [],
    };
    fs.mkdirSync(jobDir(job.id), { recursive: true });
    setStatus(job, "pending", by === "auto" ? "Approved automatically (under your auto-approve limit)" : "Approved");
    jobs.push(job);
  }
  kick();
  return jobs;
}

// ------------------------------------------------------------------ worker
const busy = new Set(); // job ids with an operation in flight (in this process)
const nextPoll = new Map();
let timer = null;
let started = false;

export function startEngine() {
  if (started) return;
  started = true;
  // Recovery after a restart or crash.
  for (const job of listJobs()) {
    if (job.status === "submitting" && !job.provider.requestId) setStatus(job, "needs_check", "The app stopped while sending this job. It was NOT sent again automatically: check your provider dashboard before retrying, so you do not pay twice.");
  }
  timer = setInterval(tick, 1500);
  timer.unref?.();
  kick();
}

export function stopEngine() {
  clearInterval(timer);
  started = false;
}

function kick() {
  if (started) setImmediate(tick);
}

let ticking = false;
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const jobs = listJobs();
    // running at the provider + being uploaded/sent right now
    const active = jobs.filter((j) => ACTIVE.has(j.status) || (j.status === "pending" && busy.has(j.id))).length;
    let slots = MAX_ACTIVE - active;
    for (const job of jobs.slice().reverse()) {
      if (busy.has(job.id)) continue;
      if (job.status === "pending" && slots > 0) {
        slots--;
        run(job.id, submitJob);
      } else if (["queued", "processing", "cancel_requested"].includes(job.status) && (nextPoll.get(job.id) ?? 0) <= Date.now()) {
        run(job.id, pollJob);
      } else if (job.status === "downloading" && (nextPoll.get(job.id) ?? 0) <= Date.now()) {
        run(job.id, collectJob);
      } else if (job.status === "completed" && !job.mock && job.cost.confirmed === null && (job.billingCheckAt ?? 0) <= Date.now() && (job.billingTries ?? 0) < 6) {
        run(job.id, confirmCharge);
      }
    }
  } finally {
    ticking = false;
  }
}

function run(id, fn) {
  busy.add(id);
  fn(readJob(id))
    .catch((e) => {
      const job = readJob(id);
      if (job && !["completed", "failed", "cancelled", "needs_check"].includes(job.status)) {
        job.lastError = e.message;
        saveJob(job);
      }
    })
    .finally(() => busy.delete(id));
}

async function submitJob(job) {
  const model = getModel(job.modelId);
  const provider = getProvider(job.provider.id);
  // last budget gate before money moves (other jobs may have finished meanwhile)
  if (!job.mock) {
    const others = listJobs().filter((j) => j.id !== job.id);
    const b = checkBudget(others, { perGeneration: job.cost.estimated, total: job.cost.estimated, projectId: job.projectId, currency: job.cost.currency });
    if (!b.ok) return setStatus(job, "failed", `Not sent: ${b.blocks.join(" ")}`, { error: b.blocks.join(" "), charged: false });
  }
  let input;
  try {
    if (provider.prepare) await provider.prepare(); // e.g. Google Flow: start its window, open the project; sends nothing
    const withUrls = await resolveFiles(provider, job.request);
    input = buildInput(model.profile, withUrls);
  } catch (e) {
    return setStatus(job, "failed", `Not sent: ${e.message}`, { error: e.message, charged: false });
  }
  setStatus(job, "submitting", "Sending to the provider");
  try {
    const r = await provider.submit({ endpoint: job.provider.endpoint, input, kind: job.kind, seconds: job.request.duration, aspect: job.request.aspectRatio, job });
    job.provider = { ...job.provider, ...r, submittedAt: Date.now() };
    job.nativeInput = input;
    setStatus(job, "queued", r.queuePosition ? `In the provider's queue (position ${r.queuePosition})` : "In the provider's queue", { queuePosition: r.queuePosition });
    nextPoll.set(job.id, Date.now() + 2000);
  } catch (e) {
    if (e.accepted === false) return setStatus(job, "failed", `Not accepted: ${e.message}`, { error: e.message, charged: false });
    return setStatus(job, "needs_check", `The answer from the provider was lost (${e.message}). It was NOT resent automatically: check your provider dashboard before retrying.`, { error: e.message });
  }
}

async function pollJob(job) {
  const provider = getProvider(job.provider.id);
  let st;
  try {
    st = await provider.status(job);
  } catch (e) {
    nextPoll.set(job.id, Date.now() + 15000);
    job.lastError = e.message;
    saveJob(job);
    return;
  }
  job.logs = st.logs ?? job.logs;
  if (st.state === "lost") return setStatus(job, "needs_check", st.error, { error: st.error });
  if (st.state === "queued" || st.state === "processing") {
    const status = job.status === "cancel_requested" ? "cancel_requested" : st.state;
    if (status !== job.status) setStatus(job, status, st.state === "processing" ? "Generating" : null, { queuePosition: st.queuePosition ?? null });
    else saveJob(Object.assign(job, { queuePosition: st.queuePosition ?? null }));
    nextPoll.set(job.id, Date.now() + (st.state === "queued" ? 4000 : 5000));
    return;
  }
  if (st.state === "failed") {
    if (job.status === "cancel_requested") return setStatus(job, "cancelled", "Stopped by the provider after your cancel request. A charge is still possible; see the confirmed charge.", { cancelOutcome: "cancellation_requested" });
    return setStatus(job, "failed", st.error ?? "The provider reported a failure.", { error: st.error, charged: "unknown" });
  }
  setStatus(job, "downloading", job.status === "cancel_requested" ? "Finished before the cancel took effect; saving the result." : "Finished; saving the result to this PC");
  await collectJob(readJob(job.id));
}

async function collectJob(job) {
  const provider = getProvider(job.provider.id);
  try {
    const res = await provider.result(job);
    const outputs = [];
    let i = 0;
    for (const o of res.outputs) {
      i++;
      const ext = o.type === "image" ? (/png/.test(o.contentType ?? o.url) ? ".png" : /webp/.test(o.contentType ?? "") ? ".webp" : ".jpg") : o.type === "audio" ? ".mp3" : /quicktime|\.mov/.test(o.contentType ?? o.url) ? ".mov" : ".mp4";
      const name = `output-${i}${ext}`;
      const dest = path.join(jobDir(job.id), name);
      if (!fs.existsSync(dest)) await provider.download(o.url, dest);
      const info = o.type === "image" ? imageSize(dest) ?? {} : probeMedia(dest) ?? {};
      outputs.push({ file: name, type: o.type, w: info.w ?? o.width, h: info.h ?? o.height, seconds: info.seconds ? Math.round(info.seconds * 100) / 100 : null, sourceUrl: o.url });
    }
    const thumb = makeThumb(job.id, outputs[0]);
    // Google Flow: flow-mcp measured the credits actually taken (balance before and after), so it is confirmed now
    if (!job.mock && job.cost.currency === "credits" && typeof res.credits === "number") {
      Object.assign(job.cost, { confirmed: res.credits, confirmedAt: Date.now(), confirmedBy: "provider" });
      appendLedger("generations", { event: "billing.confirmed", jobId: job.id, requestId: job.provider.requestId, confirmed: res.credits, estimated: job.cost.estimated, currency: "credits" });
    }
    setStatus(job, "completed", job.mock ? "Done (MOCK result, not AI generated)" : "Done", { outputs, thumb, seed: res.seed ?? job.request.seed ?? null, completedAt: Date.now(), billingCheckAt: Date.now() + 60000, billingTries: 0 });
  } catch (e) {
    job.lastError = e.message;
    job.collectTries = (job.collectTries ?? 0) + 1;
    saveJob(job);
    nextPoll.set(job.id, Date.now() + Math.min(300000, 10000 * job.collectTries));
  }
}

function makeThumb(id, out) {
  if (!out) return null;
  const src = path.join(jobDir(id), out.file);
  const dest = path.join(jobDir(id), "thumb.jpg");
  const args = out.type === "video" ? ["-y", "-ss", "0.5", "-i", src, "-frames:v", "1", "-vf", "scale=480:-2", dest] : ["-y", "-i", src, "-vf", "scale=480:-2", dest];
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", ...args], { windowsHide: true });
  return r.status === 0 && fs.existsSync(dest) ? "thumb.jpg" : null;
}

async function confirmCharge(job) {
  const provider = getProvider(job.provider.id);
  const tries = (job.billingTries ?? 0) + 1;
  try {
    const events = await provider.billing([job.provider.requestId], new Date(job.createdAt - 86400000).toISOString());
    const mine = events.filter((e) => e.requestId === job.provider.requestId);
    if (mine.length) {
      const total = Math.round(mine.reduce((a, e) => a + (e.costTotal ?? 0), 0) * 10000) / 10000;
      job.cost.confirmed = total;
      job.cost.confirmedAt = Date.now();
      job.cost.confirmedDetail = mine;
      saveJob(job);
      appendLedger("generations", { event: "billing.confirmed", jobId: job.id, requestId: job.provider.requestId, confirmed: total, estimated: job.cost.estimated });
      return;
    }
    Object.assign(job, { billingTries: tries, billingCheckAt: Date.now() + [60, 300, 1800, 3600, 6 * 3600, 24 * 3600][Math.min(tries, 5)] * 1000 });
  } catch (e) {
    // e.g. the key has no billing permission: stop asking, show why
    Object.assign(job, { billingTries: 6, billingNote: e.message });
  }
  saveJob(job);
}

// ------------------------------------------------------------------ actions from the UI
export async function cancelJob(id) {
  const job = readJob(id);
  if (!job) throw new Error("Unknown generation.");
  if (job.status === "pending") return setStatus(job, "cancelled", "Cancelled before it was sent. Nothing was charged.", { cancelOutcome: "not_sent" });
  if (!["queued", "processing"].includes(job.status)) throw new Error(`A ${STATUS_GROUP[job.status]?.toLowerCase() ?? job.status} generation cannot be cancelled.`);
  const r = await getProvider(job.provider.id).cancel(job);
  if (r.result === "removed_from_queue") return setStatus(job, "cancelled", "Removed from the provider's queue before it started.", { cancelOutcome: r.result });
  if (r.result === "cancellation_requested") return setStatus(job, "cancel_requested", "Cancel requested. The model was already running, so this may still be charged (cancelling is not a refund).", { cancelOutcome: r.result });
  if (r.result === "already_completed") {
    setStatus(job, "downloading", "It had already finished; saving the result.");
    return job;
  }
  return setStatus(job, "needs_check", "The provider does not know this request any more.", { cancelOutcome: r.result });
}

/** The person checked their dashboard: "it was not charged / it never ran" -> failed (they may generate again). */
export function resolveNeedsCheck(id, { charged }) {
  const job = readJob(id);
  if (job?.status !== "needs_check") throw new Error("Nothing to resolve.");
  return setStatus(job, "failed", charged ? "Marked by you: the provider charged it but there is no result here." : "Marked by you: the provider has no such job; nothing charged.", { charged: Boolean(charged), ...(charged ? { cost: { ...job.cost, confirmed: job.cost.estimated, confirmedBy: "user" } } : {}) });
}

export function updateJob(id, patch) {
  const job = readJob(id);
  if (!job) throw new Error("Unknown generation.");
  if (patch.favorite !== undefined) job.favorite = Boolean(patch.favorite);
  if (patch.projectId !== undefined) job.projectId = patch.projectId || null;
  if (patch.title !== undefined) job.title = String(patch.title).slice(0, 120);
  return saveJob(job);
}

/** Spec for a new quote: the same settings again (regenerate) or a new seed (variation). */
export function respecFromJob(id, { variation = false } = {}) {
  const job = readJob(id);
  if (!job) throw new Error("Unknown generation.");
  const request = { ...job.request };
  // prompt already contains the preset wording; send presets empty so they are not added twice
  if (variation) request.seed = getModel(job.modelId)?.profile?.supports?.seed ? Math.floor(Math.random() * 2 ** 31) : undefined;
  return { modelId: job.modelId, request, presets: {}, projectId: job.projectId, test: job.mock, parentId: job.id, title: job.title, variation };
}

export function deleteJob(id) {
  const job = readJob(id);
  if (!job) throw new Error("Unknown generation.");
  if (ACTIVE.has(job.status) || busy.has(id)) throw new Error("This generation is still running.");
  // keep a tombstone in the ledger (money history is never deleted)
  appendLedger("generations", { event: "job.deleted", jobId: id, confirmed: job.cost?.confirmed ?? null, estimated: job.cost?.estimated ?? null });
  fs.rmSync(jobDir(id), { recursive: true, force: true });
}

export const creationFile = (id, name) => {
  const base = jobDir(id);
  const file = path.resolve(base, name);
  if (path.relative(base, file).startsWith("..")) throw new Error("forbidden");
  return file;
};

export function catalogForUi() {
  return loadCatalog().models.map(({ pricing, ...m }) => ({ ...m, pricing: { ...pricing } }));
}
