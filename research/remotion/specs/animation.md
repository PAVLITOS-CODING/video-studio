# Animation specs (ANIM-01 … ANIM-06)

Evidence: experiment **EXP-ANIM-01** = `probes/probe-math.mjs`, which calls the installed `remotion` 4.0.540 public
functions in Node and stores ~6,800 input→output samples in `golden/math-4.0.540.json` (committed). These samples are
the **golden test vectors** for our implementation. Doc references: `remotion-docs.md`.

Tolerance for our engine: |ours − golden| ≤ 1e-9 for interpolate / Easing / random; ≤ 1e-6 for spring (numeric
integration may differ in the last bits; tightened if we match exactly).

## ANIM-01 `interpolate(input, inputRange, outputRange, options?)`
Observed:
- Piecewise linear between consecutive points; multi-segment ranges work (`[0,5,10]→[0,1,0]`).
- `extrapolateLeft` / `extrapolateRight`, default **extend** on both sides:
  - `extend`: continue the edge segment's slope (−5 → −50 for 0–10→0–100).
  - `clamp`: hold the edge output value.
  - `identity`: return the **input** unchanged (−5 → −5, 15 → 15).
  - `wrap`: wrap the input into the range (−2.5 → 75, 12.5 → 25, 15 → 50).
- `easing` applies to the progress within the segment (samples for quad/cubic/sin/bezier with clamp).
- Validation (throws): lengths differ; input range not strictly increasing (also for equal points); empty range;
  non-finite numbers in inputRange or outputRange; input that is not a number (TypeError).
- Does **not** throw: one-point ranges (returns that output), NaN input (→ NaN), ±Infinity input (extend → ±Infinity,
  clamp → edge value), an unknown extrapolate string (behaves like extend), numeric strings inside outputRange
  (coerced: "1" works).
- Equal output points → constant.

## ANIM-02 `interpolateColors(input, inputRange, outputColors)`
- Output is a string `rgba(r, g, b, a)` with integer channels (`rgba(230, 0, 26, 1)` at 1/10 between red and blue).
- **Always clamps** outside the input range (x = −2 → first colour).
- Accepts hex (3/6/8 digits), `rgb()/rgba()`, `hsl()`, named colours incl. `transparent`.
- Throws on an invalid colour string and on length mismatch (TypeError).
- Interpolation space and rounding: to be fixed exactly by the golden samples (7 colour pairs × 15 inputs).

## ANIM-03 `Easing`
- Members observed: `step0, step1, linear, ease, quad, cubic, poly, sin, circle, exp, elastic, back, spring, bounce,
  bezier, in, out, inOut`.
- `in(f)` = f, `out(f)` = 1 − f(1 − t), `inOut(f)` = symmetric pair; verified by samples for every unary member.
- `poly(n)`, `elastic(bounciness)`, `back(s)` parametric; defaults recorded (`elastic()`, `back()`).
- `bezier(x1,y1,x2,y2)`: throws when x1 or x2 is outside [0,1]; for t outside [0,1] the curve returns 0 / 1
  (clamped), whereas `linear`/`quad` extrapolate (−0.5 → −0.5, 1.5 → 2.25).
- `step0`: 0 at t=0, 1 for t>0. `step1`: 0 for t<1, 1 at t=1.
- `Easing.spring` exists; not sampled yet (EXP-ANIM-02).

## ANIM-04 `spring({ frame, fps, config?, from?, to?, delay?, durationInFrames?, durationRestThreshold?, reverse? })`
- **Time-based**, not frame-based: at 60 fps frame 2 equals 30 fps frame 1 (0.0494 both).
- Default config overshoots: max 1.1629 around frame 10 at 30 fps; settles to 1.0000 by frame ~60.
- Negative frame → `from` (0 by default); fractional frames are continuous (0.25 → 0.0034).
- `from`/`to` scale the output (10 → −10 overshoots to −13.1).
- `delay`: shifts start (value stays `from` until frame = delay).
- `durationInFrames`: time-stretches the curve so it settles in that many frames (default config: 1.104 at 10, 0.997 at 20).
- `overshootClamping: true`: output never exceeds `to` (max exactly 1).
- `reverse`: plays from `to` back to `from` over the natural (or given) duration; reaches 0 at the end (frame 30 → 0).
- Throws: fps ≤ 0 (TypeError); damping 0; durationInFrames 0 (TypeError); NaN frame (RangeError).
  `mass: 0` → NaN (no throw). Huge frame → 1 (within float error).
- `measureSpring({ fps, config, threshold? })` returns an integer frame count; recorded for 6 configs × 3 fps × 2
  thresholds (e.g. default: 23 @24, 28 @30, 56 @60).

## ANIM-05 `random(seed)`
- Deterministic for number and string seeds (`random(1)` = 0.07301638228818774 every run); values in [0,1).
- `null` seed → non-deterministic (two calls differ); `undefined` or objects throw.
- Seeds sampled: integers 0–20, fractional, negative, large, strings incl. empty and emoji (golden file).

## Acceptance criteria
- AC-ANIM-1: our `interpolate`, `interpolateColors`, `Easing.*`, `spring`, `measureSpring`, `random` reproduce **every**
  sample in `golden/math-4.0.540.json` within tolerance, including throw / no-throw.
- AC-ANIM-2: error messages are our own wording (not copied); only the *fact* of throwing and the error class must match.
- AC-ANIM-3: `FxVisual` (uses interpolate, Easing, spring, interpolateColors, random) renders with SSIM ≥ 0.99 per frame
  vs reference (threshold to be calibrated in the Comparison Lab).
