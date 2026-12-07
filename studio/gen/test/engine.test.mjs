// Functional tests of the generation engine with the mock provider (no network, no cost).
//   node --test studio/gen/test/
// Uses its own temporary data folder, never the real studio-data.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "xflow-gen-test-"));
process.env.STUDIO_DATA_DIR = TMP;
delete process.env.FAL_KEY;
delete process.env.ANTHROPIC_API_KEY;

const store = await import("../core/store.mjs");
const engine = await import("../engine.mjs");
const { getModel, loadCatalog } = await import("../catalog/catalog.mjs");
const { buildInput } = await import("../catalog/capabilities.mjs");
const { estimateCost, compareModels } = await import("../pricing.mjs");
const { applyPresets } = await import("../presets.mjs");
const { checkBudget, jobCharge } = await import("../budget.mjs");

let photo;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(id, states, ms = 40000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const j = engine.readJob(id);
    if (states.includes(j.status)) return j;
    await sleep(300);
  }
  throw new Error(`timeout, job is ${engine.readJob(id).status}`);
}

before(() => {
  const src = path.join(TMP, "product.png");
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "color=c=0x884422:s=640x480", "-frames:v", "1", src]);
  assert.equal(r.status, 0, "ffmpeg is needed for the tests");
  photo = engine.registerUpload(src, "product.png");
  engine.startEngine();
});
after(() => {
  engine.stopEngine();
  fs.rmSync(TMP, { recursive: true, force: true });
});

test("catalog loads every curated model with a schema", () => {
  const models = loadCatalog().models;
  assert.ok(models.length >= 10);
  for (const m of models) assert.ok(m.available, `${m.id}: ${m.problem}`);
});

test("one request maps to each model's own field names", () => {
  const req = { prompt: "a bottle", startImage: "https://x/a.png", duration: 6, resolution: "720p" };
  assert.equal(buildInput(getModel("seedance-25-flash-i2v").profile, req).image_url, "https://x/a.png");
  assert.equal(buildInput(getModel("seedance-25-flash-i2v").profile, req).duration, "6");
  assert.equal(buildInput(getModel("kling-v4-i2v").profile, req).start_image_url, "https://x/a.png");
  assert.equal(buildInput(getModel("kling-v4-i2v").profile, req).duration, 6);
  const veo = buildInput(getModel("veo31-fast-i2v").profile, { ...req, duration: 6 });
  assert.equal(veo.duration, "6s");
});

test("unsupported options are refused, not silently dropped", () => {
  assert.throws(() => buildInput(getModel("kling-v4-flash-i2v").profile, { prompt: "x", startImage: "u", endImage: "v", duration: 5 }), /does not support: End frame/);
  assert.throws(() => buildInput(getModel("veo31-fast-i2v").profile, { prompt: "x", startImage: "u", duration: 5 }), /cannot make a 5 s clip/);
  assert.throws(() => buildInput(getModel("seedance-25-flash-i2v").profile, { prompt: "x", startImage: "u", duration: 5, resolution: "1080p" }), /not available/);
});

test("cost estimates follow the published tables", () => {
  const veo = getModel("veo31-fast-i2v");
  assert.equal(estimateCost(veo, { duration: 8, resolution: "1080p", audio: true }).perGeneration, 1.2);
  assert.equal(estimateCost(veo, { duration: 8, resolution: "1080p", audio: false }).perGeneration, 0.8);
  const kling = getModel("kling-v4-i2v");
  assert.equal(estimateCost(kling, { duration: 5, resolution: "4k", hdr: true }).perGeneration, 3.135); // page example
  assert.equal(estimateCost(kling, { duration: 5, resolution: "4k", count: 3 }).total, 8.235);
  const sd = getModel("seedream-55-edit");
  assert.equal(estimateCost(sd, { resolution: "auto_2K", referenceImages: ["a", "b"] }).perGeneration, 0.0765); // page example
  assert.throws(() => estimateCost(veo, { resolution: "720p" }), /duration/);
  const cmp = compareModels(loadCatalog().models.filter((m) => m.mode === "image-to-video"), { duration: 5, resolution: "720p" });
  assert.ok(cmp[0].cost <= cmp[1].cost);
});

test("camera presets: native where the model has the control, prompt otherwise", () => {
  const ltx = applyPresets(getModel("ltx-25-fast-i2v"), { prompt: "p" }, { camera: "dolly-in" });
  assert.equal(ltx.request.cameraMotion, "dolly_in");
  assert.equal(ltx.applied[0].how, "native");
  const kling = applyPresets(getModel("kling-v4-i2v"), { prompt: "p" }, { camera: "dolly-in", effects: ["particles"] });
  assert.equal(kling.request.cameraMotion, undefined);
  assert.match(kling.request.prompt, /dolly-in/);
  assert.ok(kling.applied.every((a) => a.how === "prompt"));
});

test("budgets block over-limit generations and count pending jobs", () => {
  store.saveSettings({ budgets: { perGeneration: 2, monthly: 5, autoApproveUnder: 0 } });
  const now = Date.now();
  const fake = (status, est, extra = {}) => ({ id: "x", status, createdAt: now, mock: false, cost: { estimated: est, confirmed: null }, ...extra });
  assert.equal(checkBudget([], { perGeneration: 2.5, total: 2.5 }).ok, false);
  assert.equal(checkBudget([fake("completed", 4)], { perGeneration: 1.5, total: 1.5 }).ok, false);
  assert.equal(checkBudget([fake("pending", 4)], { perGeneration: 1.5, total: 1.5 }).ok, false, "approved-but-pending jobs count");
  assert.equal(checkBudget([fake("failed", 4)], { perGeneration: 1.5, total: 1.5 }).ok, true, "failed jobs are free");
  assert.equal(jobCharge(fake("completed", 4, { cost: { estimated: 4, confirmed: 3.1 } })), 3.1, "confirmed charge wins");
  assert.equal(checkBudget([], { perGeneration: 1, total: 1 }).autoApprovable, false, "auto-approve is off by default");
});

test("real provider without a key is refused before anything is sent", () => {
  assert.throws(() => engine.createQuote({ modelId: "seedance-25-flash-i2v", request: { prompt: "x", startImage: photo.id, duration: 5, resolution: "480p" } }), /No fal.ai key/);
});

test("mock generation: quote -> approve -> completed, file saved, $0", async () => {
  const q = engine.createQuote({ modelId: "seedance-25-flash-i2v", test: true, request: { prompt: "perfume bottle on black glass", startImage: photo.id, duration: 4, resolution: "480p", aspectRatio: "16:9" }, presets: { camera: "orbit" } });
  assert.equal(q.estimate.total, 0);
  assert.ok(q.estimate.realWouldBe > 0, "shows what a real run would cost");
  const [job] = engine.approveQuote(q.id);
  assert.throws(() => engine.approveQuote(q.id), /already used/, "a quote is single-use (no double charge on double click)");
  const done = await waitFor(job.id, ["completed", "failed"]);
  assert.equal(done.status, "completed", done.error);
  assert.equal(done.mock, true);
  assert.ok(fs.existsSync(engine.creationFile(done.id, done.outputs[0].file)));
  assert.ok(done.outputs[0].seconds >= 3.5);
});

test("identical request is flagged as a duplicate and needs explicit confirmation", () => {
  const spec = { modelId: "seedance-25-flash-i2v", test: true, request: { prompt: "perfume bottle on black glass", startImage: photo.id, duration: 4, resolution: "480p", aspectRatio: "16:9" }, presets: { camera: "orbit" } };
  const q = engine.createQuote(spec);
  assert.ok(q.duplicates.length >= 1);
  assert.throws(() => engine.approveQuote(q.id), /already made exactly this/);
  const v = engine.createQuote(engine.respecFromJob(q.duplicates[0].id, { variation: true }));
  assert.equal(v.duplicates.length, 0, "a variation is not a duplicate");
});

test("provider failure -> failed, not retried", async () => {
  const q = engine.createQuote({ modelId: "kling-v4-flash-i2v", test: true, request: { prompt: "x [mock-fail]", startImage: photo.id, duration: 3 } });
  const [job] = engine.approveQuote(q.id);
  const done = await waitFor(job.id, ["completed", "failed"]);
  assert.equal(done.status, "failed");
  assert.equal(done.history.filter((h) => h.status === "submitting").length, 1);
});

test("lost submit answer -> needs_check, never resent", async () => {
  const q = engine.createQuote({ modelId: "kling-v4-flash-i2v", test: true, request: { prompt: "y [mock-lost]", startImage: photo.id, duration: 3 } });
  const [job] = engine.approveQuote(q.id);
  const done = await waitFor(job.id, ["needs_check", "failed", "completed"]);
  assert.equal(done.status, "needs_check");
  await sleep(3000);
  assert.equal(engine.readJob(job.id).history.filter((h) => h.status === "submitting").length, 1);
  engine.resolveNeedsCheck(job.id, { charged: false });
  assert.equal(engine.readJob(job.id).status, "failed");
});

test("cancel a queued job", async () => {
  const q = engine.createQuote({ modelId: "kling-v4-flash-i2v", test: true, request: { prompt: "z [mock-slow]", startImage: photo.id, duration: 3 } });
  const [job] = engine.approveQuote(q.id);
  await waitFor(job.id, ["queued", "processing"]);
  const c = await engine.cancelJob(job.id);
  assert.ok(["cancelled", "cancel_requested"].includes(c.status));
});

test("crash while sending -> needs_check on restart (no blind resend)", () => {
  const id = "gen_crashtest01";
  fs.mkdirSync(path.join(store.dirs.creations, id), { recursive: true });
  store.writeJson(path.join(store.dirs.creations, id, "job.json"), { id, status: "submitting", provider: { id: "fal", endpoint: "x" }, modelId: "kling-v4-i2v", mock: false, request: {}, cost: { estimated: 1, confirmed: null }, history: [], createdAt: Date.now() });
  engine.stopEngine();
  engine.startEngine();
  assert.equal(engine.readJob(id).status, "needs_check");
});

// ------------------------------------------------------------------ post-production
const post = await import("../post.mjs");

test("post-production: non-destructive edit (trim, crop, speed, grade, text, logo, fade) and GIF export", async () => {
  const q = engine.createQuote({ modelId: "veo31-fast-i2v", test: true, request: { prompt: "post test", startImage: photo.id, duration: 4, resolution: "720p", aspectRatio: "16:9" } });
  const [job] = engine.approveQuote(q.id);
  const done = await waitFor(job.id, ["completed", "failed"]);
  assert.equal(done.status, "completed");
  const original = fs.statSync(engine.creationFile(done.id, done.outputs[0].file)).mtimeMs;
  const e = await post.renderEdit(done.id, { trim: { start: 0.5, end: 3.5 }, crop: { aspect: "9:16" }, speed: { factor: 1.5 }, grade: { preset: "teal-orange" }, text: { text: "Summer drop: it's \"here\"", position: "bottom" }, logo: { upload: photo.id, position: "top-right", scale: 0.2 }, fade: { in: 0.3, out: 0.3 } });
  assert.ok(e.seconds > 1.7 && e.seconds < 2.3, `length ${e.seconds}`);
  assert.ok(e.h > e.w, "cropped to portrait");
  assert.equal(fs.statSync(engine.creationFile(done.id, done.outputs[0].file)).mtimeMs, original, "original untouched");
  const g = await post.renderEdit(done.id, { trim: { start: 0, end: 1 }, export: { format: "gif" } });
  assert.match(g.file, /\.gif$/);
  assert.equal(post.listEdits(done.id).length, 2);
  globalThis.__postJob = done.id;
});

test("post-production: multi-clip composition with crossfade", async () => {
  const clips = engine.listJobs().filter((j) => j.status === "completed" && j.outputs[0]?.type === "video").slice(0, 2);
  assert.equal(clips.length, 2);
  const c = await post.compose({ clips: clips.map((j) => ({ jobId: j.id })), transition: "dissolve", transitionSeconds: 0.5 });
  const expected = clips.reduce((a, j) => a + j.outputs[0].seconds, 0) - 0.5;
  assert.ok(Math.abs(c.seconds - expected) < 0.3, `${c.seconds} vs ${expected}`);
  assert.ok(fs.existsSync(post.compositionFile(c.file)));
});

// ------------------------------------------------------------------ Creative Director (fake Claude client)
const director = await import("../director.mjs");
const secrets = await import("../core/secrets.mjs");

test("director: structured answer parsed, usage and cost logged separately", async () => {
  let seen = null;
  director.setClientFactoryForTests(() => ({
    beta: {
      messages: {
        create: async (body) => {
          seen = body;
          return { model: "claude-opus-5-5", stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 2000, cache_creation_input_tokens: 0 }, content: [{ type: "text", text: JSON.stringify({ prompt: "A perfume bottle on wet black stone", negativePrompt: "", changes: ["more visual"], warnings: [] }) }] };
        },
      },
    },
  }));
  const r = await director.enhancePrompt({ modelId: "veo31-fast-i2v", prompt: "perfume ad", uploads: [photo.id] });
  assert.equal(r.data.prompt, "A perfume bottle on wet black stone");
  assert.equal(seen.model, "claude-opus-5-5");
  assert.equal(seen.output_config.format.type, "json_schema");
  assert.equal(seen.fallbacks, "default");
  assert.ok(seen.system[0].cache_control, "system prompt is cached");
  assert.equal(seen.messages[0].content[0].type, "image");
  // 1000*4 + 500*20 + 2000*0.2 per 1M = 0.0144
  assert.equal(r.usage.cost, 0.0144);
  const { claudeSpend } = await import("../budget.mjs");
  assert.equal(claudeSpend().calls, 1);
  assert.equal(claudeSpend().cost, 0.0144);
});

test("director: refusal and missing key are reported clearly", async () => {
  director.setClientFactoryForTests(() => ({ beta: { messages: { create: async () => ({ model: "claude-opus-5-5", stop_reason: "refusal", stop_details: { explanation: "not allowed" }, usage: {}, content: [] }) } } }));
  await assert.rejects(director.planConcepts({ brief: "x" }), /declined/);
  director.setClientFactoryForTests(null);
  assert.equal(secrets.secretStatus().anthropic.set, false);
  await assert.rejects(director.planConcepts({ brief: "x" }), /Claude API key/);
});
