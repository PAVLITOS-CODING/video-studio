// Black-box probe of Remotion's public animation math (interpolate, interpolateColors, Easing, spring,
// measureSpring, random). Calls the installed package as a user would and records inputs -> outputs.
// It never reads Remotion's source. Output: research/remotion/golden/math-<version>.json
// Usage: node research/remotion/probes/probe-math.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../..");
const req = createRequire(path.join(ROOT, "video-projects/remotion-studio/package.json"));
const R = req("remotion");
const version = req("remotion/package.json").version;
const { interpolate, interpolateColors, Easing, spring, measureSpring, random } = R;

/** Runs fn and records either the value or that it threw (error class + message). */
function attempt(fn) {
  try {
    const v = fn();
    return { value: typeof v === "number" && !Number.isFinite(v) ? String(v) : v };
  } catch (e) {
    return { throws: true, error: e?.constructor?.name, message: String(e?.message).slice(0, 200) };
  }
}
const range = (a, b, step) => {
  const out = [];
  for (let x = a; x <= b + 1e-9; x += step) out.push(Math.round(x * 1e6) / 1e6);
  return out;
};

// ---------- interpolate ----------
const MODES = ["extend", "clamp", "identity", "wrap"];
const interpCases = [];
const inputs = range(-5, 15, 0.5);
const ranges = [
  { name: "linear 0-10 -> 0-100", inp: [0, 10], out: [0, 100] },
  { name: "descending output", inp: [0, 10], out: [100, 0] },
  { name: "offset range 2-6 -> -1..1", inp: [2, 6], out: [-1, 1] },
  { name: "three-point peak", inp: [0, 5, 10], out: [0, 1, 0] },
  { name: "four-point uneven", inp: [0, 1, 7, 10], out: [0, 50, 60, 200] },
];
for (const r of ranges)
  for (const left of MODES)
    for (const right of MODES)
      interpCases.push({
        name: r.name, inputRange: r.inp, outputRange: r.out, extrapolateLeft: left, extrapolateRight: right,
        results: inputs.map((x) => ({ x, ...attempt(() => interpolate(x, r.inp, r.out, { extrapolateLeft: left, extrapolateRight: right })) })),
      });
// easing option
const easingsForInterp = {
  "Easing.in(Easing.quad)": Easing.in(Easing.quad),
  "Easing.out(Easing.cubic)": Easing.out(Easing.cubic),
  "Easing.inOut(Easing.sin)": Easing.inOut(Easing.sin),
  "Easing.bezier(0.17,0.67,0.83,0.67)": Easing.bezier(0.17, 0.67, 0.83, 0.67),
  "Easing.bezier(0.68,-0.6,0.32,1.6)": Easing.bezier(0.68, -0.6, 0.32, 1.6),
};
for (const [name, fn] of Object.entries(easingsForInterp)) {
  for (const r of [ranges[0], ranges[3]])
    interpCases.push({
      name: `${r.name} with ${name}`, inputRange: r.inp, outputRange: r.out, easing: name, extrapolateLeft: "clamp", extrapolateRight: "clamp",
      results: range(-1, 11, 0.25).map((x) => ({ x, ...attempt(() => interpolate(x, r.inp, r.out, { easing: fn, extrapolateLeft: "clamp", extrapolateRight: "clamp" })) })),
    });
}
// default options (no options object)
interpCases.push({ name: "defaults (no options)", inputRange: [0, 10], outputRange: [0, 100], results: inputs.map((x) => ({ x, ...attempt(() => interpolate(x, [0, 10], [0, 100])) })) });

const interpEdge = {
  "length mismatch": attempt(() => interpolate(1, [0, 1, 2], [0, 1])),
  "non-monotonic input": attempt(() => interpolate(1, [0, 2, 1], [0, 1, 2])),
  "equal input points": attempt(() => interpolate(1, [0, 0], [0, 1])),
  "single point": attempt(() => interpolate(1, [0], [0])),
  "empty ranges": attempt(() => interpolate(1, [], [])),
  "NaN input": attempt(() => interpolate(NaN, [0, 1], [0, 1])),
  "Infinity input": attempt(() => interpolate(Infinity, [0, 1], [0, 1])),
  "-Infinity input clamp": attempt(() => interpolate(-Infinity, [0, 1], [0, 1], { extrapolateLeft: "clamp" })),
  "string input": attempt(() => interpolate("5", [0, 10], [0, 100])),
  "Infinity in inputRange": attempt(() => interpolate(5, [0, Infinity], [0, 1])),
  "-Infinity..Infinity input range": attempt(() => interpolate(5, [-Infinity, Infinity], [0, 1])),
  "NaN in outputRange": attempt(() => interpolate(5, [0, 10], [0, NaN])),
  "string in outputRange": attempt(() => interpolate(5, [0, 10], [0, "1"])),
  "unknown extrapolate mode": attempt(() => interpolate(15, [0, 10], [0, 1], { extrapolateRight: "bogus" })),
  "equal output points": attempt(() => interpolate(5, [0, 10], [3, 3])),
  "huge numbers": attempt(() => interpolate(5e15, [0, 1e16], [0, 1])),
};

// ---------- interpolateColors ----------
const colorCases = [
  { inp: [0, 10], out: ["#ff0000", "#0000ff"] },
  { inp: [0, 10], out: ["red", "blue"] },
  { inp: [0, 10], out: ["rgba(255,0,0,0)", "rgba(0,0,255,1)"] },
  { inp: [0, 10], out: ["hsl(0, 100%, 50%)", "hsl(240, 100%, 50%)"] },
  { inp: [0, 5, 10], out: ["#000", "#fff", "#f80"] },
  { inp: [0, 10], out: ["#11223344", "#aabbccdd"] },
  { inp: [0, 10], out: ["transparent", "white"] },
].map((c) => ({ ...c, results: range(-2, 12, 1).map((x) => ({ x, ...attempt(() => interpolateColors(x, c.inp, c.out)) })) }));
const colorEdge = {
  "invalid color": attempt(() => interpolateColors(5, [0, 10], ["#ff0000", "notacolor"])),
  "length mismatch": attempt(() => interpolateColors(5, [0, 10], ["#ff0000"])),
};

// ---------- Easing ----------
const ts = range(0, 1, 0.05);
const sample = (fn) => ts.map((t) => ({ t, ...attempt(() => fn(t)) }));
const easingMembers = Object.getOwnPropertyNames(Easing).filter((k) => typeof Easing[k] === "function" && !["length", "name", "prototype"].includes(k));
const easingSamples = {};
const unary = ["linear", "ease", "quad", "cubic", "sin", "circle", "exp", "bounce", "step0", "step1"];
for (const k of unary) if (Easing[k]) {
  easingSamples[k] = sample(Easing[k]);
  easingSamples[`in(${k})`] = sample(Easing.in(Easing[k]));
  easingSamples[`out(${k})`] = sample(Easing.out(Easing[k]));
  easingSamples[`inOut(${k})`] = sample(Easing.inOut(Easing[k]));
}
for (const n of [0.5, 2, 3, 4, 5]) easingSamples[`poly(${n})`] = sample(Easing.poly(n));
for (const b of [0, 1, 2]) easingSamples[`elastic(${b})`] = sample(Easing.elastic(b));
easingSamples["elastic()"] = sample(Easing.elastic());
for (const s of [1.70158, 3]) easingSamples[`back(${s})`] = sample(Easing.back(s));
easingSamples["back()"] = sample(Easing.back());
for (const bz of [[0.25, 0.1, 0.25, 1], [0.42, 0, 1, 1], [0, 0, 0.58, 1], [0.42, 0, 0.58, 1], [0.68, -0.6, 0.32, 1.6], [0, 0, 1, 1]])
  easingSamples[`bezier(${bz.join(",")})`] = sample(Easing.bezier(...bz));
const easingEdge = {
  "bezier x1 out of [0,1]": attempt(() => Easing.bezier(-0.1, 0, 0.5, 1)(0.5)),
  "bezier x2 out of [0,1]": attempt(() => Easing.bezier(0.1, 0, 1.5, 1)(0.5)),
  "linear at t=-0.5": attempt(() => Easing.linear(-0.5)),
  "quad at t=1.5": attempt(() => Easing.quad(1.5)),
  "bezier(0.42,0,0.58,1) at t=-0.5": attempt(() => Easing.bezier(0.42, 0, 0.58, 1)(-0.5)),
  "bezier(0.42,0,0.58,1) at t=1.5": attempt(() => Easing.bezier(0.42, 0, 0.58, 1)(1.5)),
};

// ---------- spring ----------
const springConfigs = [
  { label: "default", config: {} },
  { label: "damping 200 (no bounce)", config: { damping: 200 } },
  { label: "stiff", config: { stiffness: 300, damping: 12 } },
  { label: "heavy", config: { mass: 3, damping: 10 } },
  { label: "underdamped clamp", config: { damping: 5, overshootClamping: true } },
  { label: "critical-ish", config: { mass: 1, stiffness: 100, damping: 20 } },
];
const springCases = [];
for (const fps of [30, 60])
  for (const sc of springConfigs)
    springCases.push({ fps, ...sc, values: range(0, 90, 1).map((frame) => ({ frame, ...attempt(() => spring({ frame, fps, config: sc.config })) })) });
const springOpts = [
  { label: "from 10 to -10", opts: { from: 10, to: -10 } },
  { label: "delay 15", opts: { delay: 15 } },
  { label: "durationInFrames 20", opts: { durationInFrames: 20 } },
  { label: "durationInFrames 20 + damping 200", opts: { durationInFrames: 20, config: { damping: 200 } } },
  { label: "reverse", opts: { reverse: true } },
  { label: "reverse + durationInFrames 30", opts: { reverse: true, durationInFrames: 30 } },
  { label: "durationRestThreshold 0.1 + durationInFrames 20", opts: { durationRestThreshold: 0.1, durationInFrames: 20 } },
  { label: "delay 10 + durationInFrames 20", opts: { delay: 10, durationInFrames: 20 } },
];
for (const so of springOpts)
  springCases.push({ fps: 30, ...so, values: range(-5, 60, 1).map((frame) => ({ frame, ...attempt(() => spring({ frame, fps: 30, ...so.opts })) })) });
const springFractional = range(0, 10, 0.25).map((frame) => ({ frame, ...attempt(() => spring({ frame, fps: 30 })) }));
const springEdge = {
  "negative frame": attempt(() => spring({ frame: -10, fps: 30 })),
  "fps 0": attempt(() => spring({ frame: 10, fps: 0 })),
  "mass 0": attempt(() => spring({ frame: 10, fps: 30, config: { mass: 0 } })),
  "damping 0": attempt(() => spring({ frame: 10, fps: 30, config: { damping: 0 } })),
  "durationInFrames 0": attempt(() => spring({ frame: 10, fps: 30, durationInFrames: 0 })),
  "NaN frame": attempt(() => spring({ frame: NaN, fps: 30 })),
  "huge frame": attempt(() => spring({ frame: 100000, fps: 30 })),
};
const measure = [];
for (const fps of [24, 30, 60])
  for (const sc of springConfigs) {
    measure.push({ fps, label: sc.label, ...attempt(() => measureSpring({ fps, config: sc.config })) });
    measure.push({ fps, label: `${sc.label} threshold 0.05`, ...attempt(() => measureSpring({ fps, config: sc.config, threshold: 0.05 })) });
  }

// ---------- random ----------
const randomCases = [
  ...range(0, 20, 1).map((seed) => ({ seed, ...attempt(() => random(seed)) })),
  ...["a", "b", "hello", "hello-1", "x-0", "", "🎬"].map((seed) => ({ seed, ...attempt(() => random(seed)) })),
  ...[0.5, -1, 1e9, 123456789].map((seed) => ({ seed, ...attempt(() => random(seed)) })),
];
const randomEdge = {
  "null seed (2 calls, should differ)": [attempt(() => random(null)), attempt(() => random(null))],
  "undefined seed": attempt(() => random(undefined)),
  "object seed": attempt(() => random({})),
};

const out = {
  meta: { package: "remotion", version, node: process.version, date: new Date().toISOString(), method: "black-box calls of public API; no source read" },
  interpolate: { cases: interpCases, edge: interpEdge },
  interpolateColors: { cases: colorCases, edge: colorEdge },
  Easing: { members: easingMembers, samples: easingSamples, edge: easingEdge },
  spring: { cases: springCases, fractionalFrames: springFractional, edge: springEdge, measureSpring: measure },
  random: { cases: randomCases, edge: randomEdge },
};
const dir = path.join(ROOT, "research/remotion/golden");
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `math-${version}.json`);
fs.writeFileSync(file, JSON.stringify(out));
const count = (o) => JSON.stringify(o).match(/"x":|"t":|"frame":|"seed":/g)?.length ?? 0;
console.log(`wrote ${path.relative(ROOT, file)} (${(fs.statSync(file).size / 1024).toFixed(0)} KB, ~${count(out)} samples)`);
