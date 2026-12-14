// Composed music in video.json ("music": {"style", "bpm", "seed"}): validation only (no ACE-Step run).
//   node --test "studio/test/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { validateVideo } from "../lib/validate.mjs";
import { estimateMusicSeconds } from "../lib/music.mjs";

const base = { title: "t", scenes: [{ type: "title", title: "Hi", duration: 3 }] };
const musicErrors = (music) => validateVideo({ ...base, music }).errors.filter((e) => e.includes("music"));

test("music still accepts true, false and a file name", () => {
  for (const m of [true, false, "song.mp3"]) assert.deepEqual(musicErrors(m), []);
});

test("composed music: style and optional bpm/seed", () => {
  assert.deepEqual(musicErrors({ style: "upbeat light electronic", bpm: 120, seed: 7 }), []);
  assert.deepEqual(musicErrors({ style: "calm piano" }), []);
});

test("composed music: clear errors", () => {
  assert.match(musicErrors({ bpm: 120 })[0], /music\.style/);
  assert.match(musicErrors({ style: "upbeat", bpm: 300 })[0], /music\.bpm/);
  assert.match(musicErrors({ style: "upbeat", bpm: 120.5 })[0], /music\.bpm/);
  assert.match(musicErrors({ style: "upbeat", seed: -1 })[0], /music\.seed/);
  assert.match(musicErrors({ style: "upbeat", tempo: 120 })[0], /unknown: tempo/);
  assert.match(musicErrors([1])[0], /compose new music/);
});

test("time estimate grows with length", () => {
  assert.ok(estimateMusicSeconds(60) > estimateMusicSeconds(30));
  assert.equal(estimateMusicSeconds(30), 290);
});
