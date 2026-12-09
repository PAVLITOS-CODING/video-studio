// Motion design: plan validator, beat-grid placement and the static HTML checks (no browser, no Claude).
//   node --test "studio/test/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validatePlan, placePlan, beatFrameTimes } from "../lib/motion/plan.mjs";
import { checkMotionHtml, extractHtml } from "../lib/motion/htmlcheck.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const EXAMPLE_PLAN = JSON.parse(fs.readFileSync(path.join(ROOT, "studio", "motion", "example.plan.json"), "utf8"));
const EXAMPLE_HTML = fs.readFileSync(path.join(ROOT, "studio", "motion", "example.html"), "utf8");
const clone = (x) => JSON.parse(JSON.stringify(x));
const has = (list, re) => list.some((e) => re.test(e));

// ---------------------------------------------------------------- plan validator
test("the example plan is valid and gets default sounds", () => {
  const { errors, plan } = validatePlan(clone(EXAMPLE_PLAN));
  assert.deepEqual(errors, []);
  assert.ok(plan.states.every((s) => s.actions.every((a) => typeof a.sound === "string")));
});

test("not an object", () => {
  assert.match(validatePlan([]).errors[0], /one JSON object/);
  assert.match(validatePlan(null).errors[0], /one JSON object/);
});

test("unknown keys, bad format and palette are reported exactly", () => {
  const p = clone(EXAMPLE_PLAN);
  p.colour = "red";
  p.format = "4:3";
  p.palette.canvas = "beige";
  p.palette.second = "#ff0000";
  const { errors, plan } = validatePlan(p);
  assert.equal(plan, null);
  assert.ok(has(errors, /Unknown top-level key "colour"/));
  assert.ok(has(errors, /"format" is "4:3"/));
  assert.ok(has(errors, /palette\.canvas must be a #rrggbb/));
  assert.ok(has(errors, /palette\.second is not allowed/));
});

test("states must follow each other without gaps and fill the bars", () => {
  const p = clone(EXAMPLE_PLAN);
  p.states[2].beat += 1; // a gap after state 2
  assert.ok(has(validatePlan(p).errors, /"beat" must be 4/));
  const q = clone(EXAMPLE_PLAN);
  q.bars += 1; // states end before the last bar
  assert.ok(has(validatePlan(q).errors, /add up to 16 beats but 5 bars x 4 = 20/));
});

test("every beat needs an action", () => {
  const p = clone(EXAMPLE_PLAN);
  const s = p.states.find((x) => x.actions.length >= 2 && x.beats >= 2);
  s.actions = s.actions.filter((a) => a.at < 1); // drops the action on the state's second beat
  assert.ok(has(validatePlan(p).errors, new RegExp(`Nothing happens on beat.*\\b${s.beat + 1}\\b`)));
});

test("the loop must end on the first state", () => {
  const p = clone(EXAMPLE_PLAN);
  p.states.at(-1).component = "toast";
  assert.ok(has(validatePlan(p).errors, /last state must be the first state again/));
  const q = clone(EXAMPLE_PLAN);
  q.loop = false;
  q.states.at(-1).component = "toast";
  assert.ok(!has(validatePlan(q).errors, /last state must be the first state/));
});

test("ids unique, actions valid", () => {
  const p = clone(EXAMPLE_PLAN);
  p.states[1].id = p.states[0].id;
  p.states[0].actions[0].do = "dance";
  p.states[0].actions[0].sound = "boing";
  p.states[0].actions[0].at = 0.3;
  const { errors } = validatePlan(p);
  assert.ok(has(errors, /is used twice/));
  assert.ok(has(errors, /"do" is "dance"/));
  assert.ok(has(errors, /"sound" is "boing"/));
  assert.ok(has(errors, /"at" must be from 0/));
});

test("state count limits and the 8-12 target", () => {
  const p = { title: "t", format: "1:1", bars: 1, beatsPerBar: 4, palette: { canvas: "#ffffff", ink: "#000000", paper: "#ffffff", muted: "#888888", accent: null }, loop: false, states: [{ id: "a", component: "button", content: "Go", beat: 0, beats: 4, actions: [0, 1, 2, 3].map((at) => ({ at, do: "hover" })) }] };
  assert.ok(has(validatePlan(p).errors, /There are 1 states; use 3 to 24/));
  const { errors, warnings } = validatePlan(clone(EXAMPLE_PLAN));
  assert.deepEqual(errors, []);
  assert.ok(Array.isArray(warnings));
});

// ---------------------------------------------------------------- beat grid placement
const plan = () => validatePlan(clone(EXAMPLE_PLAN)).plan;

test("a constant grid places states and actions on whole beats", () => {
  const tl = placePlan(plan(), { bpm: 120, downbeat: 0.25, beats: [] });
  assert.equal(tl.period, 0.5);
  assert.equal(tl.musicStart, 0.25);
  assert.equal(tl.duration, 16 * 0.5);
  assert.equal(tl.frames, 480);
  assert.deepEqual([tl.width, tl.height], [1440, 1440]);
  for (const s of tl.states) {
    assert.equal(tl.states.find((x) => x.id === s.id).t0, s.beat * 0.5);
    assert.equal(s.t1, (s.beat + s.beats) * 0.5);
  }
  for (const a of tl.actions) assert.ok(Math.abs(a.t - a.beat * 0.5) < 1e-9, `${a.ref} at ${a.t}`);
  assert.equal(new Set(tl.actions.map((a) => a.ref)).size, tl.actions.length);
});

test("steady measured beats are followed, unsteady ones replaced by a grid", () => {
  const period = 60 / 128;
  const start = 1.0;
  const wobble = (i) => 0.012 * Math.sin(i * 1.7); // up to 12 ms, a real song
  const measured = Array.from({ length: 40 }, (_, i) => start + i * period + wobble(i));
  const tl = placePlan(plan(), { bpm: 128, downbeat: measured[0], beats: measured });
  assert.ok(Math.abs(tl.beats[5] - (measured[5] - measured[0])) < 1e-4);
  const jitter = measured.map((t, i) => t + (i % 2 ? 0.1 : 0)); // 100 ms jumps: not steady
  const tl2 = placePlan(plan(), { bpm: 128, downbeat: jitter[0], beats: jitter });
  assert.ok(Math.abs(tl2.beats[5] - 5 * period) < 1e-4);
  // too short a song for the plan: constant grid too
  const tl3 = placePlan(plan(), { bpm: 128, downbeat: 0, beats: measured.slice(0, 6) });
  assert.ok(Math.abs(tl3.duration - 16 * period) < 1e-4);
});

test("beat stills are taken just after every beat", () => {
  const tl = placePlan(plan(), { bpm: 120, downbeat: 0, beats: [] });
  const times = beatFrameTimes(tl);
  assert.equal(times.length, 16);
  times.forEach(({ beat, t }) => assert.ok(t > tl.beats[beat] && t < tl.beats[beat] + 0.5));
});

// ---------------------------------------------------------------- static HTML checks
test("the worked example passes the static check", () => {
  const { errors } = checkMotionHtml(EXAMPLE_HTML);
  assert.deepEqual(errors, []);
});

const page = (body, css = "") => `<!DOCTYPE html><html><head><style>${css}</style></head><body><div id="stage"><div id="camera"></div></div><script>
window.seek = function (t) { ${body} };
</script></body></html>`;

test("each banned construct is caught with its line", () => {
  const cases = [
    [page("", "#camera { transition: transform 0.3s; }"), /CSS transition/],
    [page("", "#camera { animation: spin 1s; }"), /CSS animation/],
    [page("", "@keyframes spin { to { opacity: 1 } }"), /@keyframes/],
    [page("setTimeout(() => {}, 10);"), /a timer/],
    [page("requestAnimationFrame(() => {});"), /requestAnimationFrame/],
    [page("const n = Date.now();"), /the clock/],
    [page("const n = performance.now();"), /the clock/],
    [page("const r = Math.random();"), /Math\.random/],
    [page("", "#camera { will-change: transform; }"), /will-change/],
    [page("document.body.addEventListener('click', () => {});"), /event listeners/],
    [page("fetch('/x');"), /network loading/],
    [page("", "@import url('https://fonts.example/x.css');"), /from the internet/],
  ];
  for (const [html, re] of cases) {
    const { errors } = checkMotionHtml(html);
    assert.ok(has(errors, re), `expected ${re} in ${JSON.stringify(errors)}`);
    assert.ok(errors.every((e) => /^line \d+:|seek|#stage|#camera/.test(e)));
  }
});

test("comments may mention banned words; the contract parts are required", () => {
  const ok = page("/* no setTimeout here */ // no transition: either\n");
  assert.deepEqual(checkMotionHtml(ok.replace("<style>", "<style>/* transition: none */")).errors, []);
  const noSeek = ok.replace("window.seek = function (t)", "function draw(t)");
  assert.ok(has(checkMotionHtml(noSeek).errors, /No seek function/));
  assert.ok(has(checkMotionHtml(ok.replace('id="stage"', 'id="root"')).errors, /No #stage/));
  assert.ok(has(checkMotionHtml(ok.replace('id="camera"', 'id="cam"')).errors, /No #camera/));
  assert.ok(has(checkMotionHtml(ok.replace("<script>", '<script src="x.js"></script><script>')).errors, /external <script src>/));
  assert.match(checkMotionHtml("<div>").errors[0], /not a complete HTML document/);
});

test("the HTML is pulled out of a fenced reply", () => {
  const html = page("");
  assert.equal(extractHtml("Here it is:\n```html\n" + html + "\n```\nDone."), html);
});
