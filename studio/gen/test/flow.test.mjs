// Google Flow provider against a FAKE flow-mcp owner (a local HTTP server that imitates its API).
// Nothing talks to Google, nothing spends credits. Uses its own temporary data folder.
//   node --test studio/gen/test/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawnSync } from "node:child_process";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "xflow-flow-test-"));
const FLOW_DIR = path.join(TMP, "flow-mcp");
const FLOW_HOME = path.join(TMP, ".flow-mcp");
const OUT = path.join(TMP, "flow-out");
const TOKEN = "test-token-123";
fs.mkdirSync(path.join(FLOW_DIR, "dist"), { recursive: true });
fs.writeFileSync(path.join(FLOW_DIR, "dist", "server.js"), "// stub: the fake owner below is already running\n");
fs.mkdirSync(FLOW_HOME, { recursive: true });
fs.writeFileSync(path.join(FLOW_HOME, "token"), TOKEN);
fs.mkdirSync(OUT, { recursive: true });
process.env.STUDIO_DATA_DIR = path.join(TMP, "data");
process.env.FLOW_MCP_DIR = FLOW_DIR;
process.env.FLOW_MCP_HOME = FLOW_HOME;
process.env.FLOW_STUDIO_WINDOW = "off"; // never start or move a real Chrome window in tests
delete process.env.FAL_KEY;
delete process.env.ANTHROPIC_API_KEY;

// ---------------------------------------------------------------- fake flow-mcp owner
const fake = { jobs: new Map(), scenes: [], badToken: 0, n: 0, newProjects: 0, flow: { url: "https://flow.google.com/project/test", signedIn: true, inProject: true } };
const ff = (args, file) => assert.equal(spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args, file]).status, 0, "ffmpeg is needed for the tests");
const server = http.createServer((req, res) => {
  const reply = (code, body) => {
    res.writeHead(code, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (req.method === "GET" && req.url === "/api/health") return reply(200, { name: "flow-mcp", role: "owner" });
  if (req.headers["x-flow-token"] !== TOKEN) return fake.badToken++, reply(401, { error: "bad token" });
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const args = JSON.parse(raw || "{}");
    const method = req.url.replace("/api/", "");
    if (method === "generate") {
      const jobs = args.scenes.map((scene) => {
        fake.scenes.push(scene);
        const id = `job_${++fake.n}`;
        fake.jobs.set(id, { id, status: "queued", scene, polls: 0, files: [], credits: null });
        return { id, status: "queued" };
      });
      return reply(200, { output_dir: OUT, jobs });
    }
    if (method === "status") {
      for (const j of fake.jobs.values()) {
        j.polls++;
        if (j.status === "queued" && j.polls >= 1) j.status = "running";
        else if (j.status === "running" && j.polls >= 2) {
          const file = path.join(OUT, `${j.id}.${j.scene.type === "image" ? "png" : "mp4"}`);
          if (j.scene.type === "image") ff(["-f", "lavfi", "-i", "color=c=0x336699:s=512x512", "-frames:v", "1"], file);
          else ff(["-f", "lavfi", "-i", "testsrc=s=320x180:r=24:d=1", "-pix_fmt", "yuv420p"], file);
          Object.assign(j, { status: "done", files: [file], credits: j.scene.type === "image" ? 0 : Math.min(j.scene.max_credits, 12) });
        }
      }
      return reply(200, { flow: fake.flow, pacing: "next generation in 30 s", jobs: [...fake.jobs.values()].map(({ scene, polls, ...v }) => ({ ...v, prompt: scene.prompt })) });
    }
    if (method === "new_project") {
      fake.newProjects++;
      fake.flow = { url: "https://flow.google.com/project/new", signedIn: true, inProject: true };
      return reply(200, { project: args.title });
    }
    if (method === "cancel") {
      const j = fake.jobs.get(args.job_id);
      if (!j) return reply(400, { error: `No job ${args.job_id}` });
      if (j.status === "queued") j.status = "cancelled";
      return reply(200, { id: j.id, status: j.status });
    }
    return reply(404, { error: "unknown method" });
  });
});

let engine, store, photo;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(id, states, ms = 60000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const j = engine.readJob(id);
    if (states.includes(j.status)) return j;
    await sleep(300);
  }
  throw new Error(`timeout, job is ${engine.readJob(id).status}`);
}

before(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  process.env.FLOW_MCP_PORT = String(server.address().port);
  store = await import("../core/store.mjs");
  engine = await import("../engine.mjs");
  const src = path.join(TMP, "product.png");
  ff(["-f", "lavfi", "-i", "color=c=0x884422:s=640x480", "-frames:v", "1"], src);
  photo = engine.registerUpload(src, "product.png");
  engine.startEngine();
});
after(() => {
  engine.stopEngine();
  server.close();
  fs.rmSync(TMP, { recursive: true, force: true });
});

test("Flow quotes are in credits with Flow's own tiers", () => {
  const q = (modelId, request) => engine.createQuote({ modelId, request: { prompt: "a bottle on glass", ...request } }).estimate;
  const a = q("flow-omni12-i2v", { startImage: photo.id, duration: 4, resolution: "720p", aspectRatio: "16:9" });
  assert.equal(a.currency, "credits");
  assert.equal(a.total, 12, "720p: 3 credits a second up to 10 s");
  assert.equal(q("flow-omni12-t2v", { duration: 10, resolution: "720p" }).total, 30);
  assert.equal(q("flow-omni12-t2v", { duration: 6, resolution: "360p" }).total, 6);
  assert.equal(q("flow-veo31lite-t2v", { duration: 8 }).total, 10);
  assert.equal(q("flow-nanobanana-t2i", {}).total, 0);
});

test("credit budget blocks a clip over the per-generation limit (money budget untouched)", () => {
  const q = engine.createQuote({ modelId: "flow-omni12-t2v", request: { prompt: "long take", duration: 15, resolution: "720p" } });
  assert.equal(q.estimate.total, 60);
  assert.equal(q.budget.ok, false);
  assert.match(q.budget.blocks.join(" "), /credit/i);
  assert.throws(() => engine.approveQuote(q.id), /credit/i);
  assert.equal(fake.scenes.length, 0, "nothing was sent to Flow");
});

test("auto-approve 0 means always ask, even for a 0-credit image", () => {
  const q = engine.createQuote({ modelId: "flow-nanobanana-t2i", request: { prompt: "auto approve check" } });
  assert.equal(q.estimate.total, 0);
  assert.equal(q.budget.autoApprovable, false);
  assert.throws(() => engine.approveQuote(q.id, { by: "auto" }), /needs your approval/);
});

test("approved Flow image: sent once with max_credits, file copied, 0 credits confirmed", async () => {
  const q = engine.createQuote({ modelId: "flow-nanobanana-t2i", request: { prompt: "studio photo of a perfume bottle", aspectRatio: "1:1" } });
  const [job] = engine.approveQuote(q.id);
  const done = await waitFor(job.id, ["completed", "failed", "needs_check"]);
  assert.equal(done.status, "completed", done.error);
  assert.equal(fake.badToken, 0, "the token from FLOW_MCP_HOME was sent");
  assert.equal(fake.scenes.length, 1);
  assert.deepEqual({ type: fake.scenes[0].type, max: fake.scenes[0].max_credits, retries: fake.scenes[0].retries, variants: fake.scenes[0].variants }, { type: "image", max: 0, retries: 0, variants: 1 });
  assert.equal(done.mock, false);
  assert.equal(done.outputs[0].type, "image");
  assert.ok(fs.existsSync(engine.creationFile(done.id, done.outputs[0].file)));
  assert.equal(done.cost.currency, "credits");
  assert.equal(done.cost.confirmed, 0);
});

test("approved Flow clip: start frame passed as a local path, credits confirmed, counted as credits not dollars", async () => {
  const q = engine.createQuote({ modelId: "flow-omni12-i2v", request: { prompt: "slow push-in on the bottle", startImage: photo.id, duration: 4, resolution: "720p", aspectRatio: "16:9" } });
  const [job] = engine.approveQuote(q.id);
  const done = await waitFor(job.id, ["completed", "failed", "needs_check"]);
  assert.equal(done.status, "completed", done.error);
  const scene = fake.scenes.at(-1);
  assert.equal(scene.model, "Omni 1.2 Flash");
  assert.equal(scene.max_credits, 12);
  assert.equal(scene.duration, 4);
  assert.ok(path.isAbsolute(scene.first_frame) && fs.existsSync(scene.first_frame), "first frame is a file on this PC");
  assert.equal(done.cost.confirmed, 12);
  const { creditSummary, spendSummary } = await import("../budget.mjs");
  const jobs = engine.listJobs();
  assert.equal(creditSummary(jobs).used, 12);
  assert.equal(spendSummary(jobs).total, 0, "credits never count as money");
});

test("flow-mcp restarted and forgot the job -> needs_check, never resent", async () => {
  const before = fake.scenes.length;
  const q = engine.createQuote({ modelId: "flow-veo31lite-t2v", request: { prompt: "city at night", duration: 8 } });
  const [job] = engine.approveQuote(q.id);
  const t = Date.now();
  while (fake.scenes.length === before && Date.now() - t < 20000) await sleep(100);
  fake.jobs.clear(); // the owner process restarted: its in-memory queue is gone
  const done = await waitFor(job.id, ["needs_check", "completed", "failed"]);
  assert.equal(done.status, "needs_check");
  await sleep(1500);
  assert.equal(fake.scenes.length, before + 1, "not sent again");
});

test("a square photo in a 16:9 clip is flagged before approval and stops auto-approve", async () => {
  const sq = path.join(TMP, "square.png");
  ff(["-f", "lavfi", "-i", "color=c=0x223344:s=1024x1024", "-frames:v", "1"], sq);
  const up = engine.registerUpload(sq, "square.png");
  const q = engine.createQuote({ modelId: "flow-omni12-i2v", request: { prompt: "push-in", startImage: up.id, duration: 4, resolution: "720p", aspectRatio: "16:9" } });
  assert.equal(q.shapeWarnings.length, 1);
  assert.match(q.shapeWarnings[0], /start photo is 1:1 but the clip is 16:9.*top and bottom/);
  assert.throws(() => engine.approveQuote(q.id, { by: "auto" }), /photo shape/);
  const wide = engine.createQuote({ modelId: "flow-omni12-t2v", request: { prompt: "no photo", duration: 4, resolution: "720p", aspectRatio: "16:9" } });
  assert.deepEqual(wide.shapeWarnings, []);
  const { shapeWarnings } = await import("../shape.mjs");
  assert.deepEqual(shapeWarnings([{ role: "start", w: 1920, h: 1080 }], "16:9"), [], "a 16:9 photo is fine");
  assert.deepEqual(shapeWarnings([{ role: "start", w: 1080, h: 1920 }], "9:16"), []);
  assert.match(shapeWarnings([{ role: "start", w: 1080, h: 1920 }], "16:9", ["16:9", "9:16"])[0], /or choose 9:16/);
});

test("not signed in to Flow: the job fails as 'not sent', nothing reaches Flow", async () => {
  const before = fake.scenes.length;
  fake.flow = { url: "https://flow.google.com/about", signedIn: false, inProject: false };
  const q = engine.createQuote({ modelId: "flow-nanobanana-t2i", request: { prompt: "signed out" } });
  const [job] = engine.approveQuote(q.id);
  const done = await waitFor(job.id, ["failed", "needs_check", "completed"]);
  assert.equal(done.status, "failed");
  assert.match(done.error, /Sign in to Google Flow once/);
  assert.equal(fake.scenes.length, before);
  fake.flow = { url: "https://flow.google.com/project/test", signedIn: true, inProject: true };
});

test("signed in but no project open: the studio opens one itself before sending", async () => {
  fake.flow = { url: "https://flow.google.com/", signedIn: true, inProject: false };
  const q = engine.createQuote({ modelId: "flow-nanobanana-t2i", request: { prompt: "no project yet" } });
  const [job] = engine.approveQuote(q.id);
  const done = await waitFor(job.id, ["failed", "needs_check", "completed"]);
  assert.equal(done.status, "completed", done.error);
  assert.equal(fake.newProjects, 1);
});
