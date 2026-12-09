// Motion runtime: inlined into every motion.html before its own script (see studio/MOTION.md).
// Everything here is a pure function of time t (seconds). No timers, no state between frames.
// The renderer also sets window.MOTION (the timeline: beats, states, actions, palette, size) before this file runs.
(function () {
  "use strict";
  const MO = (window.MOTION = window.MOTION || {});
  const T = () => MO.duration || 0;
  const LOOP = () => MO.loop !== false && T() > 0;

  // ---- springs: closed-form step response of a damped spring, 0 at t<=0, -> 1
  // w = natural frequency (rad/s), z = damping ratio (1 = no overshoot; 0.86 = tiny overshoot, about 0.5%)
  const SPRINGS = {
    snap: { w: 30, z: 0.9 }, // presses, small swaps
    ui: { w: 20, z: 0.86 }, // size, radius, colour morphs
    soft: { w: 13, z: 0.95 }, // big layout changes
    cam: { w: 9, z: 1 }, // camera zoom and pan
    cursor: { w: 15, z: 1 }, // the pointer travelling between targets
    lead: { w: 32, z: 0.85 }, // the leading edge of an indicator/knob
    trail: { w: 14, z: 0.92 }, // the trailing edge
  };
  function sp(p) {
    if (!p) return SPRINGS.ui;
    if (typeof p === "string") {
      if (!SPRINGS[p]) throw new Error(`Unknown spring "${p}". Use one of: ${Object.keys(SPRINGS).join(", ")} or {w, z}.`);
      return SPRINGS[p];
    }
    return p;
  }
  function spring(t, p) {
    if (t <= 0) return 0;
    const { w, z } = sp(p);
    if (z < 1) {
      const wd = w * Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
    }
    if (z === 1) return 1 - Math.exp(-w * t) * (1 + w * t);
    const r1 = -w * (z - Math.sqrt(z * z - 1));
    const r2 = -w * (z + Math.sqrt(z * z - 1));
    return 1 + (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r1 - r2);
  }

  const mod = (t, m) => ((t % m) + m) % m;
  /** t wrapped into [0, duration) when the video loops. */
  const wrap = (t) => (LOOP() ? mod(t, T()) : t);

  /** Sum of springs at time t for changes [[time, delta]]; in a loop the previous cycle's late changes carry over. */
  function springSum(t, changes, p) {
    t = wrap(t);
    let v = 0;
    for (const [ti, d] of changes) {
      v += d * spring(t - ti, p);
      if (LOOP()) v += d * (spring(t - ti + T(), p) - 1); // previous cycle (settled ones add 0)
    }
    return v;
  }

  const isArr = Array.isArray;
  const sub = (a, b) => (isArr(a) ? a.map((x, i) => x - b[i]) : a - b);
  const close = (a, b) => (isArr(a) ? a.every((x, i) => Math.abs(x - b[i]) < 1e-6) : Math.abs(a - b) < 1e-6);
  function checkKeys(name, init, keys) {
    if (!isArr(keys)) throw new Error(`${name}: keys must be an array of [time, value].`);
    for (let i = 1; i < keys.length; i++) if (keys[i][0] < keys[i - 1][0]) throw new Error(`${name}: key times must be in order (key ${i} at ${keys[i][0]} comes before ${keys[i - 1][0]}).`);
    if (LOOP() && keys.length && !close(keys[keys.length - 1][1], init))
      throw new Error(`${name}: the video loops, so the last key must return to the first value (${JSON.stringify(init)}), got ${JSON.stringify(keys[keys.length - 1][1])}.`);
  }

  /**
   * A value that changes target many times: initial + one spring per change. Pure function of t.
   * track(t, 0, [[M.beat(2), 1], [M.beat(6), 0]], "ui"). Values may be numbers or equal-length arrays.
   */
  function track(t, init, keys, p, name = "track") {
    checkKeys(name, init, keys);
    let prev = init;
    const changes = keys.map(([ti, v]) => {
      const d = sub(v, prev);
      prev = v;
      return [ti, d];
    });
    if (!isArr(init)) return init + springSum(t, changes, p);
    return init.map((x, i) => x + springSum(t, changes.map(([ti, d]) => [ti, d[i]]), p));
  }

  /** A whole set of named properties: tracks(t, {w: 280, r: 28}, [[t1, {w: 64, r: 32}], ...], "ui"). Unlisted props keep their last value. */
  function tracks(t, init, keys, p) {
    const out = {};
    for (const k of Object.keys(init)) {
      let last = init[k];
      const kk = keys.map(([ti, o]) => [ti, (last = k in o ? o[k] : last)]);
      out[k] = track(t, init[k], kk, p, `tracks.${k}`);
    }
    return out;
  }

  // ---- colour
  function hex(c) {
    const m = /^#?([0-9a-f]{6})$/i.exec(c);
    if (!m) throw new Error(`Colour "${c}" must be #rrggbb.`);
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgb = (a) => `rgb(${a.map((x) => Math.round(Math.max(0, Math.min(255, x)))).join(",")})`;
  /** Colour that springs between #hex targets: color(t, "#000000", [[t1, "#ffffff"], ...], "ui"). */
  function color(t, init, keys, p) {
    return rgb(track(t, hex(init), keys.map(([ti, c]) => [ti, hex(c)]), p, "color"));
  }

  /**
   * Two edges on different springs (liquid tab indicator, toggle knob): the edge moving in the direction of travel
   * leads, the other trails, so the shape stretches then settles. keys: [[t, [left, right]]]. Returns {l, r, w, c}.
   */
  function edges(t, init, keys, lead = "lead", trail = "trail") {
    checkKeys("edges", init, keys);
    let prev = init;
    const L = [];
    const R = [];
    for (const [ti, v] of keys) {
      const dir = Math.sign(v[0] + v[1] - prev[0] - prev[1]);
      L.push([ti, v[0] - prev[0], dir > 0 ? trail : lead]);
      R.push([ti, v[1] - prev[1], dir < 0 ? trail : lead]);
      prev = v;
    }
    const sum = (list) => list.reduce((acc, [ti, d, p]) => acc + springSum(t, [[ti, d]], p), 0);
    const l = init[0] + sum(L);
    const r = init[1] + sum(R);
    return { l, r, w: r - l, c: (l + r) / 2 };
  }

  // ---- cursor and direct manipulation
  /**
   * The pointer. moves: [[t, {x, y}]] (it starts travelling at t), presses: [[tDown, tUp]].
   * Returns {x, y, down, press} where press springs 0..1 (use it for the pointer's own squash and the pressed control).
   */
  function cursor(t, init, moves, presses = []) {
    const xy = track(t, [init.x, init.y], moves.map(([ti, p]) => [ti, [p.x, p.y]]), "cursor", "cursor");
    const tw = wrap(t);
    const down = presses.some(([a, b]) => tw >= a && tw < b);
    const keys = [];
    for (const [a, b] of presses) keys.push([a, 1], [b, 0]);
    const press = presses.length ? track(t, 0, keys, "snap", "cursor.press") : 0;
    return { x: xy[0], y: xy[1], down, press };
  }

  /**
   * A value the cursor holds. Before tDown and after release it follows base(t); while held it is held(t)
   * (computed from the cursor position); on release it springs back from wherever it was.
   */
  function hold(t, tDown, tUp, held, base, p = "ui") {
    const tw = wrap(t);
    if (tw < tDown) return base(tw);
    if (tw < tUp) return held(tw);
    const gap = held(tUp) - base(tUp);
    return base(tw) + gap * (1 - spring(tw - tUp, p));
  }

  /** Rubber band past a limit: over = how far past, dim = the track length. Returns the visible overshoot. */
  function rubber(over, dim, c = 0.55) {
    if (over <= 0) return over;
    return (1 - 1 / ((over * c) / dim + 1)) * dim;
  }

  // ---- content swaps inside a morphing container
  /**
   * Text/content that swaps inside one slot with a short blur. items: [[t, value]] where the first is the value at t=0.
   * Exits and enters have their own timing so the two never overlap at full strength. Returns the visible layers:
   * [{value, o, blur, y, key}] (usually 1, two during a swap). Draw each in its own absolutely positioned span.
   */
  const EXIT = { w: 44, z: 1 }; // old content leaves fast...
  const ENTER = { w: 26, z: 0.9 }; // ...new content arrives a moment later, a little softer
  function swap(t, items, { delay = 0.06, dist = 10, blur = 8 } = {}) {
    const n = items.length;
    if (!n) return [];
    const loop = LOOP();
    const tw = wrap(t);
    // each shown value with the time it enters and the time it leaves
    let spans;
    if (!loop) spans = items.map(([ti, v], i) => ({ v, key: i, tin: i === 0 ? -Infinity : ti, tout: i + 1 < n ? items[i + 1][0] : Infinity }));
    else if (n === 1) spans = [{ v: items[0][1], key: 0, tin: -Infinity, tout: Infinity }];
    else if (items[n - 1][1] === items[0][1]) {
      // the last value is the first one again: it simply stays on through the loop seam
      spans = items.slice(0, n - 1).map(([ti, v], i) => ({ v, key: i, tin: i === 0 ? items[n - 1][0] - T() : ti, tout: items[i + 1][0] }));
    } else spans = items.map(([ti, v], i) => ({ v, key: i, tin: ti, tout: i + 1 < n ? items[i + 1][0] : T() + items[0][0] }));
    const shifts = loop ? [-T(), 0, T()] : [0];
    const out = [];
    for (const s of spans) {
      let best = null;
      for (const sh of shifts) {
        const tt = tw + sh;
        const a = s.tin === -Infinity ? 1 : spring(tt - s.tin - delay, ENTER);
        const b = s.tout === Infinity ? 0 : spring(tt - s.tout, EXIT);
        const o = clamp(a * (1 - b));
        if (!best || o > best.o) best = { value: s.v, key: s.key, o, blur: blur * (1 - o), y: b > 0.001 ? -dist * b : dist * (1 - a) };
      }
      if (best.o > 0.002) out.push(best);
    }
    return out;
  }

  // ---- beat grid (filled in by the pipeline from the measured song)
  const beat = (n) => {
    const bs = MO.beats || [];
    const i = Math.floor(n);
    if (i >= 0 && i + 1 < bs.length) return bs[i] + (bs[i + 1] - bs[i]) * (n - i);
    return n * (MO.period || 0.5);
  };
  const bar = (n) => beat(n * (MO.beatsPerBar || 4));
  /** Time of a plan action, by "<state>.<name>" or "<state>.<do>" (first match), e.g. M.time("player.play"). */
  function time(ref) {
    const a = (MO.actions || []).find((x) => x.ref === ref || `${x.state}.${x.do}` === ref);
    if (!a) throw new Error(`No action "${ref}" in the plan. Known: ${(MO.actions || []).map((x) => x.ref).join(", ")}`);
    return a.t;
  }
  /** The state that is current at t, and the progress through it. */
  function state(t) {
    const tw = wrap(t);
    const s = (MO.states || []).find((x) => tw >= x.t0 && tw < x.t1) || (MO.states || [])[0];
    return s ? { ...s, u: (tw - s.t0) / (s.t1 - s.t0) } : null;
  }

  // ---- small helpers
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, u) => a + (b - a) * u;
  /** 0 before a, 1 after b, linear between (use for drawing paths, never for UI motion: that is springs). */
  const ramp = (t, a, b) => clamp((wrap(t) - a) / (b - a));
  /** Seeded random numbers (Math.random is not allowed). */
  function rand(seed) {
    let s = seed >>> 0 || 1;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }
  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`No element #${id}`);
    return el;
  };
  /** Sets inline styles from an object; numbers get px where CSS needs a unit. */
  const UNITLESS = new Set(["opacity", "zIndex", "fontWeight", "flexGrow", "scale"]);
  function css(el, o) {
    for (const k in o) {
      const v = o[k];
      el.style[k] = typeof v === "number" && !UNITLESS.has(k) ? `${v}px` : v;
    }
  }
  /** Style for one swap layer. */
  const layer = (L) => `opacity:${L.o.toFixed(4)};filter:blur(${L.blur.toFixed(2)}px);transform:translateY(${L.y.toFixed(2)}px)`;

  window.M = { spring, springs: SPRINGS, track, tracks, color, edges, cursor, hold, rubber, swap, layer, beat, bar, time, state, clamp, lerp, ramp, rand, wrap, $, css };
})();
