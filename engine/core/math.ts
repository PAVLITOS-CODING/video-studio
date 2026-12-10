// Animation maths of the engine: tweening between ranges, colour mixing, easing curves, springs and seeded noise.
// Written from the behaviour specs in research/remotion/specs/animation.md and checked against the black-box
// samples in research/remotion/golden/ (engine/test/math.test.mjs). Pure functions, no DOM: runs in Node and the page.
// Only erasable TypeScript syntax, so Node can import this file directly in tests.

export type Edge = "extend" | "clamp" | "identity" | "wrap";
export type Curve = (t: number) => number;
export type TweenOptions = { easing?: Curve; extrapolateLeft?: Edge; extrapolateRight?: Edge };

function assertRange(name: string, r: readonly number[]) {
  for (const v of r) if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${name}: every value must be a finite number (got [${r.join(",")}])`);
}

/** Maps `x` from `inRange` to `outRange` piece by piece, with an optional curve per piece and edge behaviour. */
export function tween(x: number, inRange: readonly number[], outRange: readonly (number | string)[], opts: TweenOptions = {}): number {
  if (typeof x !== "number") throw new TypeError("tween: the input must be a number");
  if (inRange.length !== outRange.length) throw new Error(`tween: ${inRange.length} input points but ${outRange.length} output points`);
  if (inRange.length === 0) throw new Error("tween: the ranges are empty");
  assertRange("tween input range", inRange);
  const out = outRange.map(Number);
  assertRange("tween output range", out);
  for (let i = 1; i < inRange.length; i++) if (!(inRange[i] > inRange[i - 1])) throw new Error(`tween: the input range must rise strictly (got [${inRange.join(",")}])`);
  if (inRange.length === 1) return out[0];
  // "wrap" folds the input back into the whole range before a piece is picked
  const first = inRange[0], last = inRange[inRange.length - 1];
  if ((x < first && opts.extrapolateLeft === "wrap") || (x > last && opts.extrapolateRight === "wrap")) x = wrap(x, first, last);
  // pick the piece: the last one whose start is <= x (the first piece for anything left of the range)
  let i = 1;
  while (i < inRange.length - 1 && x >= inRange[i]) i++;
  return piece(x, inRange[i - 1], inRange[i], out[i - 1], out[i], opts);
}

function piece(x: number, a: number, b: number, oa: number, ob: number, opts: TweenOptions): number {
  const easing = opts.easing ?? ((t: number) => t);
  const left = opts.extrapolateLeft ?? "extend";
  const right = opts.extrapolateRight ?? "extend";
  let v = x;
  if (v < a) {
    if (left === "identity") return v;
    if (left === "clamp") v = a;
    else if (left === "wrap") v = wrap(v, a, b);
  }
  if (v > b) {
    if (right === "identity") return v;
    if (right === "clamp") v = b;
    else if (right === "wrap") v = wrap(v, a, b);
  }
  if (oa === ob) return oa;
  const t = easing((v - a) / (b - a));
  return oa + t * (ob - oa);
}

const wrap = (v: number, a: number, b: number) => {
  const len = b - a;
  return ((((v - a) % len) + len) % len) + a;
};

// ------------------------------------------------------------------------------------------------ colours

const NAMED: Record<string, string> = {
  transparent: "#00000000", black: "#000000", white: "#ffffff", red: "#ff0000", lime: "#00ff00", green: "#008000", blue: "#0000ff",
  yellow: "#ffff00", cyan: "#00ffff", aqua: "#00ffff", magenta: "#ff00ff", fuchsia: "#ff00ff", gray: "#808080", grey: "#808080",
  silver: "#c0c0c0", maroon: "#800000", olive: "#808000", purple: "#800080", teal: "#008080", navy: "#000080", orange: "#ffa500",
  pink: "#ffc0cb", brown: "#a52a2a", gold: "#ffd700", indigo: "#4b0082", violet: "#ee82ee", coral: "#ff7f50", salmon: "#fa8072",
  tomato: "#ff6347", crimson: "#dc143c", khaki: "#f0e68c", beige: "#f5f5dc", ivory: "#fffff0", lavender: "#e6e6fa", tan: "#d2b48c",
  turquoise: "#40e0d0", chocolate: "#d2691e", plum: "#dda0dd", orchid: "#da70d6", skyblue: "#87ceeb", steelblue: "#4682b4",
  royalblue: "#4169e1", slategray: "#708090", darkgray: "#a9a9a9", lightgray: "#d3d3d3", whitesmoke: "#f5f5f5", hotpink: "#ff69b4",
  deeppink: "#ff1493", darkblue: "#00008b", darkgreen: "#006400", darkred: "#8b0000", limegreen: "#32cd32", seagreen: "#2e8b57",
  forestgreen: "#228b22", midnightblue: "#191970", rebeccapurple: "#663399", firebrick: "#b22222", goldenrod: "#daa520",
};

type RGBA = [number, number, number, number]; // 0..255 each, alpha too

function hue(p: number, q: number, t: number) {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

/** Parses a CSS colour (hex 3/4/6/8, rgb(a), hsl(a), a few names) into 0..255 channels. */
export function parseColor(input: string): RGBA {
  const s = String(input).trim().toLowerCase();
  const hex = NAMED[s] ?? s;
  let m: RegExpMatchArray | null;
  if ((m = hex.match(/^#([0-9a-f]{3,8})$/))) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
    if (h.length === 6) h += "ff";
    if (h.length === 8) return [0, 2, 4, 6].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGBA;
  }
  const num = (v: string) => parseFloat(v);
  if ((m = s.match(/^rgba?\(([^)]+)\)$/))) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean);
    if (p.length >= 3) {
      const ch = (v: string) => (v.endsWith("%") ? (num(v) / 100) * 255 : num(v));
      const a = p[3] === undefined ? 1 : p[3].endsWith("%") ? num(p[3]) / 100 : num(p[3]);
      return [ch(p[0]), ch(p[1]), ch(p[2]), a * 255].map((v) => Math.max(0, Math.min(255, Math.round(v)))) as RGBA;
    }
  }
  if ((m = s.match(/^hsla?\(([^)]+)\)$/))) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean);
    if (p.length >= 3) {
      const h = (((num(p[0]) % 360) + 360) % 360) / 360, sat = num(p[1]) / 100, l = num(p[2]) / 100;
      const a = p[3] === undefined ? 1 : p[3].endsWith("%") ? num(p[3]) / 100 : num(p[3]);
      const q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat, pp = 2 * l - q;
      const rgb = sat === 0 ? [l, l, l] : [hue(pp, q, h + 1 / 3), hue(pp, q, h), hue(pp, q, h - 1 / 3)];
      return [...rgb.map((v) => Math.round(v * 255)), Math.round(a * 255)] as RGBA;
    }
  }
  throw new Error(`mixColors: "${input}" is not a colour`);
}

/** Mixes colours along a range. Always holds the edge colours outside the range. Returns `rgba(r, g, b, a)`. */
export function mixColors(x: number, inRange: readonly number[], colors: readonly string[]): string {
  if (inRange.length !== colors.length) throw new TypeError(`mixColors: ${inRange.length} input points but ${colors.length} colours`);
  const c = colors.map(parseColor);
  const ch = (k: number) => tween(x, inRange, c.map((v) => v[k]), { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const r = Math.round(ch(0)), g = Math.round(ch(1)), b = Math.round(ch(2));
  const a = Math.round((ch(3) / 255) * 1000) / 1000;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

// ------------------------------------------------------------------------------------------------ easing

function cubicBezier(x1: number, y1: number, x2: number, y2: number): Curve {
  if (!(x1 >= 0 && x1 <= 1 && x2 >= 0 && x2 <= 1)) throw new Error("curve: the x control points must lie between 0 and 1");
  if (x1 === y1 && x2 === y2) return (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t);
  const A = (a1: number, a2: number) => 1 - 3 * a2 + 3 * a1;
  const B = (a1: number, a2: number) => 3 * a2 - 6 * a1;
  const C = (a1: number) => 3 * a1;
  const at = (t: number, a1: number, a2: number) => ((A(a1, a2) * t + B(a1, a2)) * t + C(a1)) * t;
  const slope = (t: number, a1: number, a2: number) => 3 * A(a1, a2) * t * t + 2 * B(a1, a2) * t + C(a1);
  const tForX = (x: number) => {
    // Newton first, bisection if the slope is too flat
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = at(t, x1, x2) - x;
      if (Math.abs(err) < 1e-12) return t;
      const d = slope(t, x1, x2);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0, hi = 1;
    t = x;
    for (let i = 0; i < 60; i++) {
      const v = at(t, x1, x2);
      if (Math.abs(v - x) < 1e-12) break;
      if (v < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return t;
  };
  return (x) => (x <= 0 ? 0 : x >= 1 ? 1 : at(tForX(x), y1, y2));
}

function bounce(t: number) {
  if (t < 1 / 2.75) return 7.5625 * t * t;
  if (t < 2 / 2.75) { const u = t - 1.5 / 2.75; return 7.5625 * u * u + 0.75; }
  if (t < 2.5 / 2.75) { const u = t - 2.25 / 2.75; return 7.5625 * u * u + 0.9375; }
  const u = t - 2.625 / 2.75;
  return 7.5625 * u * u + 0.984375;
}

/** Easing curves. `in`/`out`/`inOut` turn a curve into its entering, leaving or symmetric form. */
export const Ease = {
  step0: (t: number) => (t > 0 ? 1 : 0),
  step1: (t: number) => (t >= 1 ? 1 : 0),
  linear: (t: number) => t,
  ease: (t: number) => EASE(t),
  quad: (t: number) => t * t,
  cubic: (t: number) => t * t * t,
  poly: (n: number): Curve => (t) => Math.pow(t, n),
  sin: (t: number) => 1 - Math.cos((t * Math.PI) / 2),
  circle: (t: number) => 1 - Math.sqrt(1 - t * t),
  exp: (t: number) => Math.pow(2, 10 * (t - 1)),
  elastic: (bounciness = 1): Curve => {
    const p = bounciness * Math.PI;
    return (t) => 1 - Math.pow(Math.cos((t * Math.PI) / 2), 3) * Math.cos(t * p);
  },
  back: (s = 1.70158): Curve => (t) => t * t * ((s + 1) * t - s),
  bounce,
  bezier: cubicBezier,
  in: (f: Curve): Curve => f,
  out: (f: Curve): Curve => (t) => 1 - f(1 - t),
  inOut: (f: Curve): Curve => (t) => (t < 0.5 ? f(t * 2) / 2 : 1 - f((1 - t) * 2) / 2),
};
const EASE = cubicBezier(0.42, 0, 1, 1);

// ------------------------------------------------------------------------------------------------ springs

export type SpringConfig = { mass: number; damping: number; stiffness: number; overshootClamping: boolean };
export const SPRING_DEFAULTS: SpringConfig = { mass: 1, damping: 10, stiffness: 100, overshootClamping: false };

/** Position of a spring released from 0 towards 1 with no initial speed, `t` seconds later (exact solution). */
function springAt(t: number, c: SpringConfig): number {
  if (t <= 0) return 0;
  const { mass: m, damping: d, stiffness: k } = c;
  const w0 = Math.sqrt(k / m);
  const zeta = d / (2 * Math.sqrt(k * m));
  let x: number; // distance still to go (starts at 1)
  if (zeta < 1) {
    const w1 = w0 * Math.sqrt(1 - zeta * zeta);
    x = Math.exp(-zeta * w0 * t) * (Math.cos(w1 * t) + ((zeta * w0) / w1) * Math.sin(w1 * t));
  } else {
    // measured (golden samples, "damping 200"): any spring at or above critical damping follows the critical curve
    x = Math.exp(-w0 * t) * (1 + w0 * t);
  }
  return 1 - x;
}

export type SpringOptions = {
  frame: number;
  fps: number;
  config?: Partial<SpringConfig>;
  from?: number;
  to?: number;
  delay?: number;
  durationInFrames?: number;
  durationRestThreshold?: number;
  reverse?: boolean;
};

/** Frames a spring needs until it stays within `threshold` of its target for good. */
export function springLength({ fps, config = {}, threshold = 0.005 }: { fps: number; config?: Partial<SpringConfig>; threshold?: number }): number {
  const c = { ...SPRING_DEFAULTS, ...config };
  if (!(fps > 0)) throw new TypeError(`springLength: fps must be above 0 (got ${fps})`);
  if (!(c.damping > 0)) throw new Error("springLength: damping must be above 0, or the spring never comes to rest");
  // walk forward until the value is within threshold, then keep walking while it leaves the band again
  let frame = 0;
  // measured: overshoot clamping does not shorten the measured length (the free spring is measured)
  const off = (f: number) => Math.abs(1 - springAt(f / fps, c));
  while (off(frame) >= threshold) frame++;
  // make sure it never leaves the band again within a generous look-ahead
  for (let ahead = frame; ahead < frame + fps * 20; ahead++) if (off(ahead) >= threshold) frame = ahead + 1;
  return frame;
}

function progress(frame: number, fps: number, c: SpringConfig): number {
  let v = springAt(frame / fps, c);
  if (c.overshootClamping && v > 1) v = 1;
  return v;
}

/** Value of a spring animation at `frame`: starts at `from`, settles at `to`. */
export function springValue(o: SpringOptions): number {
  const { fps, from = 0, to = 1, delay = 0, reverse = false } = o;
  const c = { ...SPRING_DEFAULTS, ...(o.config ?? {}) };
  if (!(fps > 0)) throw new TypeError(`springValue: fps must be above 0 (got ${fps})`);
  if (!(c.damping > 0)) throw new Error("springValue: damping must be above 0, or the spring never comes to rest");
  if (o.durationInFrames !== undefined && !(o.durationInFrames > 0)) throw new TypeError(`springValue: durationInFrames must be above 0 (got ${o.durationInFrames})`);
  if (!Number.isFinite(o.frame)) throw new RangeError(`springValue: frame ${o.frame} is not a finite number`);
  let f = o.frame - delay;
  let stretch = 1;
  if (o.durationInFrames !== undefined) {
    const natural = springLength({ fps, config: c, threshold: o.durationRestThreshold });
    stretch = natural / o.durationInFrames;
  }
  if (reverse) f = (o.durationInFrames ?? springLength({ fps, config: c, threshold: o.durationRestThreshold })) - f;
  // measured: with a fixed length the spring is exactly at its target once that length has passed
  const p = f < 0 ? 0 : o.durationInFrames !== undefined && f > o.durationInFrames ? 1 : progress(f * stretch, fps, c);
  return from + (to - from) * p;
}

// ------------------------------------------------------------------------------------------------ seeded noise

/** Deterministic number in [0, 1) for a number or string seed; `null` gives a fresh unseeded value. */
export function seeded(seed: number | string | null): number {
  if (seed === null) return Math.random();
  let x: number;
  if (typeof seed === "string") {
    x = 0;
    for (let i = 0; i < seed.length; i++) x = ((x << 5) - x + seed.charCodeAt(i)) | 0;
  } else if (typeof seed === "number") x = seed * 1e10;
  else throw new Error("seeded: the seed must be a number, a string or null");
  let a = (x + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
