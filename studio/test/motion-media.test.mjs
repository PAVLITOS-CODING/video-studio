// Motion design with real tools: beats.py on a click train, the loop check in the browser, the reference cache.
// Each test skips itself when its tool is missing (no voice venv, no browser, no ffmpeg).
//   node --test "studio/test/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "motion-test-"));
process.env.STUDIO_DATA_DIR = path.join(TMP, "studio-data"); // before reference.mjs is loaded
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const { TTS_PY } = await import("../lib/env.mjs");
const { placePlan } = await import("../lib/motion/plan.mjs");
const { buildPage, beatCheck } = await import("../lib/motion/render.mjs");
const { playwrightInstalled, pinnedChromiumOk, remotionChrome } = await import("../lib/motion/browser.mjs");
const R = await import("../lib/motion/reference.mjs");

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const hasPy = fs.existsSync(TTS_PY);
const hasBrowser = (playwrightInstalled() && pinnedChromiumOk()) || Boolean(remotionChrome());
const ffmpeg = (args) => {
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args]);
  if (r.status !== 0) throw new Error(String(r.stderr));
};

// ---------------------------------------------------------------- beats.py
test("beats.py finds a 120 BPM click train within 10 ms", { skip: !(hasPy && hasFfmpeg) && "needs tools/tts-venv and ffmpeg" }, () => {
  const wav = path.join(TMP, "clicks.wav");
  // a short 2 kHz click every 0.5 s from 0.5 s, accented every 4th (a downbeat at 0.5 s)
  ffmpeg(["-f", "lavfi", "-i", "aevalsrc='(1+gte(mod(t-0.5+0.001\\,2)\\,0)*lt(mod(t-0.5+0.001\\,2)\\,0.01))*0.4*sin(2*PI*2000*t)*lt(mod(t-0.5+0.001\\,0.5)\\,0.008)*gte(t\\,0.499)':s=22050:d=12", wav]);
  const out = path.join(TMP, "clicks.json");
  const r = spawnSync(TTS_PY, [path.join(ROOT, "studio", "py", "beats.py"), wav, out, "--bpm-hint", "120"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const b = JSON.parse(fs.readFileSync(out, "utf8"));
  assert.ok(Math.abs(b.bpm - 120) < 0.5, `bpm ${b.bpm}`);
  const inside = b.beats.filter((t) => t > 0.4 && t < 11.5);
  assert.ok(inside.length >= 20, `${inside.length} beats`);
  for (const t of inside) {
    const off = Math.abs(t - 0.5 - Math.round((t - 0.5) / 0.5) * 0.5);
    assert.ok(off < 0.01, `beat ${t.toFixed(3)} is ${(off * 1000).toFixed(1)} ms off the grid`);
  }
});

// ---------------------------------------------------------------- the loop check (browser)
const tinyPlan = {
  title: "loop test",
  format: "1:1",
  bars: 1,
  beatsPerBar: 4,
  palette: { canvas: "#e9e6e1", ink: "#111111", paper: "#ffffff", muted: "#8a8a8a", accent: null },
  states: ["a", "b", "c", "d"].map((id, i) => ({ id, component: "dot", content: "dot", beat: i, beats: 1, actions: [{ at: 0, do: "hover" }] })),
};
const tinyPage = (left) => `<!DOCTYPE html><html><head><style>
#stage { position: relative; width: 1440px; height: 1440px; background: #e9e6e1; overflow: hidden; }
#dot { position: absolute; top: 620px; width: 200px; height: 200px; border-radius: 100px; background: #111; }
</style></head><body><div id="stage"><div id="camera"><div id="dot"></div></div></div><script>
const T = window.MOTION.duration;
window.seek = function (t) { document.getElementById("dot").style.left = (${left}) + "px"; };
</script></body></html>`;

async function loopCheck(left) {
  const tl = placePlan(tinyPlan, { bpm: 120, downbeat: 0, beats: [] });
  const dir = fs.mkdtempSync(path.join(TMP, "page-"));
  const file = path.join(dir, "page.html");
  fs.writeFileSync(file, buildPage(tinyPage(left), tl));
  return beatCheck(file, tl, path.join(dir, "beatcheck"));
}

test("a page whose motion wraps with the loop passes the loop check", { skip: !hasBrowser && "no Chromium (run: node studio/cli.mjs motion-setup)", timeout: 120_000 }, async () => {
  const r = await loopCheck("620 + 400 * Math.sin(2 * Math.PI * t / T)");
  assert.deepEqual(r.errors, []);
  assert.equal(r.loop.ok, true);
  assert.deepEqual(r.stills.map((s) => s.file), ["beat-00.png", "beat-01.png", "beat-02.png", "beat-03.png"]);
  assert.deepEqual(r.stills.map((s) => s.state), ["a", "b", "c", "d"]);
});

test("a page that drifts on raw time fails the loop check", { skip: !hasBrowser && "no Chromium (run: node studio/cli.mjs motion-setup)", timeout: 120_000 }, async () => {
  const r = await loopCheck("200 + 300 * t");
  assert.equal(r.loop.ok, false);
  assert.ok(r.errors.some((e) => /The loop does not close/.test(e)), JSON.stringify(r.errors));
});

// ---------------------------------------------------------------- reference cache
test("a reference is analysed once and then read from the cache", { skip: !hasFfmpeg && "needs ffmpeg", timeout: 300_000 }, async () => {
  const clip = path.join(TMP, "ref.mp4");
  // 4 s, 320x180, a square that moves on a 120 BPM click (made here, nobody's footage)
  ffmpeg(["-f", "lavfi", "-i", "color=c=0xE9E6E1:s=320x180:r=30:d=4", "-f", "lavfi", "-i", "aevalsrc='0.5*sin(2*PI*1600*t)*exp(-70*mod(t\\,0.5))':s=48000:d=4", "-vf", "format=rgb24,geq=r='if(between(X\\,40+100*mod(floor(T*2)\\,3)\\,90+100*mod(floor(T*2)\\,3))*between(Y\\,60\\,110)\\,20\\,233)':g='if(between(X\\,40+100*mod(floor(T*2)\\,3)\\,90+100*mod(floor(T*2)\\,3))*between(Y\\,60\\,110)\\,20\\,230)':b='if(between(X\\,40+100*mod(floor(T*2)\\,3)\\,90+100*mod(floor(T*2)\\,3))*between(Y\\,60\\,110)\\,20\\,225)',format=yuv420p", "-c:v", "libx264", "-c:a", "aac", "-shortest", clip]);
  const first = await R.analyzeReference(clip, () => {}, { speech: false });
  assert.equal(first.cached, false);
  assert.equal(first.sha1, await R.sha1File(clip));
  assert.ok(first.dir.startsWith(path.join(TMP, "studio-data", "references")));
  const a = first.analysis;
  assert.equal(a.width, 320);
  assert.equal(a.format, "16:9");
  assert.ok(Math.abs(a.duration - 4) < 0.2);
  assert.ok(a.keyframes.length >= 12 && a.keyframes.length <= 24);
  assert.ok(fs.existsSync(path.join(first.dir, "contact.png")));
  assert.ok(a.palette.length >= 2 && a.palette.every((p) => /^#[0-9a-f]{6}$/.test(p.hex)));
  assert.ok(a.motionPerSecond.some((x) => x > 0), "the square moves");
  if (hasPy) assert.ok(Math.abs(a.audio.bpm - 120) < 2, `bpm ${a.audio.bpm}`);
  // nothing of the reference's sound is kept
  assert.ok(!fs.readdirSync(first.dir).some((f) => /\.(wav|mp3|aac|m4a)$/i.test(f)));
  const t0 = Date.now();
  const second = await R.analyzeReference(clip, () => {}, { speech: false });
  assert.equal(second.cached, true);
  assert.ok(Date.now() - t0 < 2000);
  assert.deepEqual(second.analysis, first.analysis);
  // the same bytes under another name hit the same cache entry
  const copy = path.join(TMP, "renamed.mp4");
  fs.copyFileSync(clip, copy);
  assert.equal((await R.analyzeReference(copy, () => {}, { speech: false })).cached, true);
});
