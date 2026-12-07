// HTTP API of the AI studio, through the real server (mock provider only, temp data folder, own port).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "gen-api-"));
const PORT = 4300 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;
let server;

test.before(async () => {
  server = spawn(process.execPath, [path.join(ROOT, "studio", "ui", "server.mjs")], { env: { ...process.env, PORT: String(PORT), STUDIO_DATA_DIR: DATA, FAL_KEY: "", ANTHROPIC_API_KEY: "" }, stdio: "pipe", windowsHide: true });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${BASE}/api/gen/bootstrap`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("server did not start");
});
test.after(() => {
  server?.kill();
  fs.rmSync(DATA, { recursive: true, force: true });
});

const post = (p, body, headers = {}) => fetch(BASE + p, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

test("bootstrap never contains a key and reports test mode", async () => {
  const b = await (await fetch(`${BASE}/api/gen/bootstrap`)).json();
  assert.equal(b.secrets.fal.set, false);
  assert.equal(b.providers.find((p) => p.id === "fal").ok, false);
  assert.ok(b.catalog.length >= 10);
  assert.ok(!JSON.stringify(b).match(/Key [A-Za-z0-9]/));
});

test("other websites cannot call the money endpoints", async () => {
  const r = await post("/api/gen/settings", { budgets: { monthly: 9999 } }, { Origin: "http://evil.example" });
  assert.equal(r.status, 403);
  const r2 = await fetch(`${BASE}/api/gen/bootstrap`, { headers: { "Sec-Fetch-Site": "cross-site" } });
  assert.equal(r2.status, 403);
});

test("a real (non-test) quote is refused without a key; a test quote runs end to end", async () => {
  const img = path.join(DATA, "p.png");
  spawnSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "color=c=navy:s=640x640", "-frames:v", "1", img], { windowsHide: true });
  const up = await (await fetch(`${BASE}/api/gen/uploads?name=p.png`, { method: "PUT", body: fs.readFileSync(img) })).json();
  assert.match(up.id, /^[a-f0-9]{24}\.png$/);
  const spec = { modelId: "kling-v4-i2v", request: { prompt: "bottle on stone", startImage: up.id, duration: 5, resolution: "720p" }, presets: { camera: "orbit" } };
  const real = await post("/api/gen/quote", spec);
  assert.equal(real.status, 400);
  assert.match((await real.json()).error, /fal\.ai key/);
  const q = await (await post("/api/gen/quote", { ...spec, test: true })).json();
  assert.equal(q.estimate.total, 0);
  assert.ok(q.estimate.realWouldBe > 0);
  const { jobs } = await (await post("/api/gen/approve", { quoteId: q.id })).json();
  const again = await post("/api/gen/approve", { quoteId: q.id });
  assert.equal(again.status, 400, "a quote is single-use");
  let j;
  for (let i = 0; i < 60; i++) {
    j = await (await fetch(`${BASE}/api/gen/jobs/${jobs[0].id}`)).json();
    if (["completed", "failed"].includes(j.status)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.equal(j.status, "completed");
  assert.equal(j.mock, true);
  const file = await fetch(`${BASE}/gen-files/${j.id}/${j.outputs[0].file}`);
  assert.equal(file.status, 200);
  const trav = await fetch(`${BASE}/gen-files/${j.id}/..%2F..%2Fsettings.json`);
  assert.notEqual(trav.status, 200);
});
