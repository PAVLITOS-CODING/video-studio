// AC-ANIM-1: our maths reproduces every black-box sample in research/remotion/golden/math-4.0.540.json.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Ease, mixColors, seeded, springLength, springValue, tween } from "../core/math.ts";

const G = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../../research/remotion/golden/math-4.0.540.json"), "utf8"));
const close = (a, b, tol, msg) => {
  if (Number.isNaN(b)) return assert.ok(Number.isNaN(a), msg);
  if (!Number.isFinite(b)) return assert.equal(a, b, msg);
  assert.ok(Math.abs(a - b) <= tol, `${msg}: got ${a}, want ${b} (diff ${Math.abs(a - b)})`);
};
const num = (v) => (v === "NaN" ? NaN : v === "Infinity" ? Infinity : v === "-Infinity" ? -Infinity : v);

// "Easing.in(Easing.quad)" / "in(quad)" / "bezier(0.1,0.2,0.3,0.4)" / "elastic()" -> curve
function curve(expr) {
  const e = expr.replace(/Easing\./g, "");
  const m = e.match(/^(\w+)\((.*)\)$/);
  if (!m) return Ease[e];
  const [, fn, arg] = m;
  if (["in", "out", "inOut"].includes(fn)) return Ease[fn](curve(arg));
  const args = arg === "" ? [] : arg.split(",").map(Number);
  return Ease[fn](...args);
}

test("tween matches every sampled case", () => {
  let n = 0;
  for (const c of G.interpolate.cases) {
    const opts = { extrapolateLeft: c.extrapolateLeft, extrapolateRight: c.extrapolateRight, ...(c.easing ? { easing: curve(c.easing) } : {}) };
    for (const r of c.results) {
      close(tween(r.x, c.inputRange, c.outputRange, opts), num(r.value), 1e-9, `${c.name} ${c.extrapolateLeft}/${c.extrapolateRight} x=${r.x}`);
      n++;
    }
  }
  assert.ok(n > 3000);
});

test("tween edge cases throw (or not) like the samples", () => {
  const E = G.interpolate.edge;
  const cases = {
    "length mismatch": () => tween(1, [0, 1, 2], [0, 1]),
    "non-monotonic input": () => tween(1, [0, 2, 1], [0, 1, 2]),
    "equal input points": () => tween(1, [0, 0], [0, 1]),
    "single point": () => tween(5, [3], [0]),
    "empty ranges": () => tween(1, [], []),
    "NaN input": () => tween(NaN, [0, 1], [0, 1]),
    "Infinity input": () => tween(Infinity, [0, 1], [0, 1]),
    "-Infinity input clamp": () => tween(-Infinity, [0, 1], [0, 1], { extrapolateLeft: "clamp" }),
    "string input": () => tween("1", [0, 1], [0, 1]),
    "Infinity in inputRange": () => tween(1, [0, Infinity], [0, 1]),
    "-Infinity..Infinity input range": () => tween(1, [-Infinity, Infinity], [0, 1]),
    "NaN in outputRange": () => tween(1, [0, 1], [0, NaN]),
    "string in outputRange": () => tween(0.5, [0, 1], [0, "1"]),
    "unknown extrapolate mode": () => tween(15, [0, 10], [0, 1], { extrapolateRight: "bogus" }),
    "equal output points": () => tween(4, [0, 10], [3, 3]),
    "huge numbers": () => tween(5e20, [0, 1e21], [0, 1]),
  };
  for (const [name, fn] of Object.entries(cases)) {
    const want = E[name];
    assert.ok(want, `no sample for ${name}`);
    if (want.throws) assert.throws(fn, globalThis[want.error], name);
    else close(fn(), Number(num(want.value)), 1e-9, name);
  }
});

test("mixColors matches every sampled case", () => {
  for (const c of G.interpolateColors.cases) for (const r of c.results) assert.equal(mixColors(r.x, c.inp, c.out), r.value, `${c.out.join("→")} x=${r.x}`);
  assert.throws(() => mixColors(1, [0, 1], ["notacolor", "red"]), Error);
  assert.throws(() => mixColors(1, [0, 1], ["red"]), TypeError);
});

test("easing curves match every sample", () => {
  for (const [name, samples] of Object.entries(G.Easing.samples)) {
    const f = curve(name);
    assert.ok(f, `missing curve ${name}`);
    for (const s of samples) close(f(s.t), s.value, 1e-9, `${name} t=${s.t}`);
  }
  for (const m of G.Easing.members) assert.ok(m === "spring" || Ease[m], `member ${m}`);
  assert.throws(() => Ease.bezier(-0.1, 0, 1, 1), Error);
  assert.throws(() => Ease.bezier(0, 0, 1.2, 1), Error);
  close(Ease.linear(-0.5), -0.5, 1e-12, "linear extrapolates");
  close(Ease.quad(1.5), 2.25, 1e-12, "quad extrapolates");
  close(Ease.bezier(0.42, 0, 0.58, 1)(-0.5), 0, 0, "bezier clamps low");
  close(Ease.bezier(0.42, 0, 0.58, 1)(1.5), 1, 0, "bezier clamps high");
});

test("springs match every sample", () => {
  for (const c of G.spring.cases) {
    for (const v of c.values) {
      const o = { frame: v.frame, fps: c.fps, ...(c.config ? { config: c.config } : {}), ...(c.opts ?? {}) };
      close(springValue(o), v.value, 1e-6, `${c.label}@${c.fps} f=${v.frame}`);
    }
  }
  for (const v of G.spring.fractionalFrames) close(springValue({ frame: v.frame, fps: 30 }), v.value, 1e-6, `fractional ${v.frame}`);
});

test("spring edge cases", () => {
  close(springValue({ frame: -3, fps: 30 }), 0, 0, "negative frame");
  assert.throws(() => springValue({ frame: 1, fps: 0 }), TypeError);
  assert.ok(Number.isNaN(springValue({ frame: 5, fps: 30, config: { mass: 0 } })));
  assert.throws(() => springValue({ frame: 1, fps: 30, config: { damping: 0 } }), Error);
  assert.throws(() => springValue({ frame: 1, fps: 30, durationInFrames: 0 }), TypeError);
  assert.throws(() => springValue({ frame: NaN, fps: 30 }), RangeError);
  close(springValue({ frame: 1e7, fps: 30 }), 1, 1e-12, "huge frame");
});

test("springLength matches every sample", () => {
  const labels = Object.fromEntries(G.spring.cases.filter((c) => c.config).map((c) => [c.label, c.config]));
  for (const m of G.spring.measureSpring) {
    const [label, thr] = m.label.split(" threshold ");
    assert.equal(springLength({ fps: m.fps, config: labels[label], ...(thr ? { threshold: Number(thr) } : {}) }), m.value, `${m.label}@${m.fps}`);
  }
});

test("seeded matches every sample", () => {
  for (const c of G.random.cases) assert.equal(seeded(c.seed), c.value, `seed ${JSON.stringify(c.seed)}`);
  assert.notEqual(seeded(null), seeded(null));
  assert.throws(() => seeded(undefined));
  assert.throws(() => seeded({}));
});
