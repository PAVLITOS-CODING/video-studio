// The online studio (docs/SERVER.md): Cloudflare Access sign-in, who may see what, encrypted keys on Linux,
// the script writer through the Claude API, and photo animations put together without the video engine.
//   node --test "studio/test/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "online-test-"));
process.env.STUDIO_DATA_DIR = path.join(TMP, "studio-data"); // before store.mjs is loaded
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const { serverConfig, checkServerConfig, verifyAccessToken, identify, mayAccess, resetAccessKeysForTests } = await import("../ui/access.mjs");

// ------------------------------------------------------------------ Cloudflare Access tokens
const TEAM = "xflowteam.cloudflareaccess.com";
const AUD = "a".repeat(64);
const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const fakeFetch = async (url) => {
  assert.equal(url, `https://${TEAM}/cdn-cgi/access/certs`);
  return { ok: true, json: async () => ({ keys: [jwk] }) };
};
const b64u = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
function token(claims, { kid = "k1", key = privateKey } = {}) {
  const head = b64u({ alg: "RS256", kid, typ: "JWT" });
  const body = b64u({ aud: [AUD], iss: `https://${TEAM}`, email: "Maria@Example.gr", exp: Math.floor(Date.now() / 1000) + 600, ...claims });
  const sig = crypto.sign("RSA-SHA256", Buffer.from(`${head}.${body}`), key).toString("base64url");
  return `${head}.${body}.${sig}`;
}
const cfg = serverConfig({ STUDIO_SERVER: "1", STUDIO_PUBLIC_HOST: "studio.xflow.gr", CF_ACCESS_TEAM_DOMAIN: TEAM, CF_ACCESS_AUD: AUD, STUDIO_ADMINS: "boss@example.gr" });

test("online mode refuses to start half configured", () => {
  assert.deepEqual(checkServerConfig(serverConfig({})), []); // desktop: nothing needed
  assert.deepEqual(checkServerConfig(cfg), []);
  const missing = checkServerConfig(serverConfig({ STUDIO_SERVER: "1", STUDIO_PUBLIC_HOST: "studio.xflow.gr" }));
  assert.equal(missing.length, 3);
});

test("a valid Access token identifies the person (email lower-cased)", async () => {
  resetAccessKeysForTests();
  const user = await identify({ headers: { "cf-access-jwt-assertion": token({}) } }, cfg, { fetchImpl: fakeFetch });
  assert.deepEqual(user, { email: "maria@example.gr", admin: false, local: false });
  const boss = await identify({ headers: { "cf-access-jwt-assertion": token({ email: "boss@example.gr" }) } }, cfg, { fetchImpl: fakeFetch });
  assert.equal(boss.admin, true);
});

test("forged, foreign, expired or missing tokens are refused", async () => {
  resetAccessKeysForTests();
  const other = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
  const bad = [
    undefined,
    "not-a-token",
    token({}, { key: other }), // signed by someone else
    token({ aud: ["b".repeat(64)] }), // another Access application
    token({ iss: "https://evil.cloudflareaccess.com" }),
    token({ exp: Math.floor(Date.now() / 1000) - 3600 }),
    token({ email: "" }),
    token({}, { kid: "unknown" }),
  ];
  for (const t of bad) assert.equal(await identify({ headers: { "cf-access-jwt-assertion": t } }, cfg, { fetchImpl: fakeFetch }), null, String(t).slice(0, 40));
  // alg "none" is never accepted
  const none = `${b64u({ alg: "none", kid: "k1" })}.${b64u({ aud: [AUD], iss: `https://${TEAM}`, email: "x@y.gr", exp: 9e9 })}.`;
  await assert.rejects(verifyAccessToken(none, cfg, { fetchImpl: fakeFetch }));
});

test("the desktop studio needs no sign-in", async () => {
  assert.deepEqual(await identify({ headers: {} }, serverConfig({})), { email: null, admin: true, local: true });
});

test("people see only their own videos; admins and the desktop see all", () => {
  const maria = { email: "maria@example.gr", admin: false, local: false };
  assert.equal(mayAccess(maria, "maria@example.gr"), true);
  assert.equal(mayAccess(maria, "nikos@example.gr"), false);
  assert.equal(mayAccess(maria, undefined), false); // old desktop jobs
  assert.equal(mayAccess({ email: "boss@example.gr", admin: true }, "maria@example.gr"), true);
  assert.equal(mayAccess({ local: true, admin: true }, undefined), true);
  assert.equal(mayAccess(null, "maria@example.gr"), false);
});

// ------------------------------------------------------------------ keys on Linux
test("API keys are sealed with AES-GCM and old encoded files still open", async () => {
  process.env.STUDIO_SECRET_KEY_FILE = path.join(TMP, "master.key");
  const { sealSecret, openSecret } = await import("../gen/core/secrets.mjs");
  const sealed = sealSecret("sk-ant-test-1234567890");
  assert.match(sealed, /^v1:/);
  assert.ok(!sealed.includes("sk-ant"));
  assert.equal(openSecret(sealed), "sk-ant-test-1234567890");
  assert.equal(openSecret(Buffer.from("old-key-value").toString("base64")), "old-key-value");
  const tampered = sealed.slice(0, -4) + (sealed.endsWith("AAAA") ? "BBBB" : "AAAA");
  assert.throws(() => openSecret(tampered));
  if (process.platform !== "win32") assert.equal(fs.statSync(process.env.STUDIO_SECRET_KEY_FILE).mode & 0o777, 0o600);
});

// ------------------------------------------------------------------ Claude API script writer
test("the script writer sends the prompt (and any photos) to the Claude API and logs the cost per person", async () => {
  const { callClaudeApi, setStudioClientForTests } = await import("../lib/claudeapi.mjs");
  const { readLedger } = await import("../gen/core/store.mjs");
  let sent = null;
  setStudioClientForTests(() => ({
    beta: {
      messages: {
        stream: (params, opts) => {
          sent = { params, opts };
          return { finalMessage: async () => ({ model: params.model, stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: 200 }, content: [{ type: "text", text: '{"ok":true}' }] }) };
        },
      },
    },
  }));
  const dir = fs.mkdtempSync(path.join(TMP, "look-"));
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  fs.writeFileSync(path.join(dir, "photo.png"), png);
  process.env.STUDIO_USER = "maria@example.gr";
  const text = await callClaudeApi("Write the plan", { instruction: "Reply with JSON", args: ["--allowedTools", "Read"], cwd: dir, timeoutMs: 1234 });
  assert.equal(text, '{"ok":true}');
  assert.equal(sent.opts.timeout, 1234);
  assert.equal(sent.params.system[0].text, "Reply with JSON");
  assert.equal(sent.params.fallbacks, "default");
  const content = sent.params.messages[0].content;
  assert.equal(content.at(-1).text, "Write the plan");
  assert.ok(content.some((b) => b.type === "image"), "the photo is sent when Claude may look");
  assert.deepEqual(fs.readdirSync(dir), ["photo.png"], "no temporary files left behind");
  const row = readLedger("claude").at(-1);
  assert.equal(row.purpose, "studio");
  assert.equal(row.user, "maria@example.gr");
  assert.ok(row.cost > 0);
  // without "Read", no images
  await callClaudeApi("No photos", { instruction: "x", cwd: dir });
  assert.ok(!sent.params.messages[0].content.some((b) => b.type === "image"));
  // refusals become a plain message
  setStudioClientForTests(() => ({ beta: { messages: { stream: () => ({ finalMessage: async () => ({ model: "m", stop_reason: "refusal", usage: {}, content: [] }) }) } } }));
  await assert.rejects(callClaudeApi("x", { instruction: "x" }), /declined/);
  setStudioClientForTests(null);
});

// ------------------------------------------------------------------ photo animation without the video engine
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
test("an animated photo is put together with FFmpeg alone", { skip: !hasFfmpeg && "no ffmpeg" }, async () => {
  const { isAnimateOnly, renderAnimateOnly } = await import("../lib/animateonly.mjs");
  assert.equal(isAnimateOnly({ scenes: [{ type: "animate" }], music: false, captions: false }), true);
  assert.equal(isAnimateOnly({ scenes: [{ type: "animate", narration: "Hi" }], music: false, captions: false }), false);
  assert.equal(isAnimateOnly({ scenes: [{ type: "animate" }], music: true, captions: false }), false);
  assert.equal(isAnimateOnly({ scenes: [{ type: "title" }, { type: "animate" }], music: false, captions: false }), false);
  const pub = fs.mkdtempSync(path.join(TMP, "pub-"));
  fs.mkdirSync(path.join(pub, "assets", "_animate"), { recursive: true });
  // a 2 s landscape test clip on a portrait video: the clip is shorter than the scene and is held on its last frame
  const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=30:duration=2", "-pix_fmt", "yuv420p", path.join(pub, "assets", "_animate", "s1.mp4")]);
  assert.equal(r.status, 0);
  const base = path.join(pub, "out");
  const seconds = await renderAnimateOnly({ width: 1080, height: 1920, fps: 30, durationInFrames: 90, scenes: [{ id: "s1", clip: "assets/_animate/s1.mp4" }] }, pub, base);
  assert.equal(seconds, 3);
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height", "-show_entries", "format=duration", "-of", "json", `${base}.mp4`], { encoding: "utf8" });
  const info = JSON.parse(probe.stdout);
  const v = info.streams.find((s) => s.codec_type === "video");
  assert.deepEqual([v.width, v.height], [1080, 1920]);
  assert.ok(info.streams.some((s) => s.codec_type === "audio"), "a silent sound track, so every platform accepts the file");
  assert.ok(Math.abs(Number(info.format.duration) - 3) < 0.1, `duration ${info.format.duration}`);
  assert.ok(fs.existsSync(`${base}.jpg`));
});
