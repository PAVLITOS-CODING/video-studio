# Feature parity matrix

Statuses: Not Analyzed · Analyzed · Planned · In Development · Implemented · Partially Verified · Verified · Failed · Blocked · Out of scope.
A feature counts toward parity **only when Verified** (passes its acceptance tests on both renderers in the Comparison Lab).

## Parity score

| Dimension | Verified / in scope | % |
|---|---|---|
| Functional | 24 / 41 (all 24 P0) | 59 % |
| Visual | 24 / 41 (P0 fixtures; studio scenes: Comparison Lab, below) | 59 % |
| Performance | capture, concurrency, encode, bundle (TECHNICAL_DECISIONS.md D1–D5) | — |
| API compatibility (APIs our code uses: 20 `remotion`, 1 google-fonts, 6 transitions, 5 bundler/renderer) | 26 / 32 (transitions: M7) | 81 % |
| Stability | `verify-p0.mjs` fail / cancel / determinism checks pass | — |
| Windows compatibility | all checks run on Windows 11 | — |

The denominator grows as Phase 1 analyses more of Remotion. Today's rows are the features **our app uses**
(priority P0) plus the core features any general engine needs (P1). Full per-feature detail
(behaviour, edge cases, acceptance criteria, test vectors) is in `research/remotion/specs/` (one file per area:
`timing.md`, `animation.md`, `media.md`, `core-render.md`, `transitions.md`, `studio-dx.md`; docs notes in `remotion-docs.md`,
`remotion-docs-p1.md`) and the evidence in `research/remotion/golden/` and `research/remotion/reference/4.0.540/manifest.json`,
`manifest-m3.json`.

Progress (2026-12-10, M6): **all 24 P0 rows Verified** on our engine (`node engine/lab/verify-p0.mjs` → `engine/lab/reports/p0-fixtures.json`, `node --test engine/test/`).
Earlier (2026-12-07, M3): **41 / 41 rows Analyzed** (24 P0, 16 P1, 1 P2; DX-02 and GFX-03 from docs only), 0 implemented,
0 verified. M2 was 27 / 40. Ecosystem scope decisions: `REMOTION_REVERSE_ENGINEERING.md` → "Ecosystem decisions".

## Rows

| ID | Feature | Remotion pkg | Used by us | Prio | Impl. | Verif. | Evidence |
|---|---|---|---|---|---|---|---|
| CORE-01 | Composition registration (id, size, fps, duration, default props) | remotion | yes | P0 | Implemented | Verified | core-render.md · EXP-CORE-01 (FxMeta) · **M6:** p0-fixtures.json meta (36/36 frames) |
| CORE-02 | Dynamic metadata from props (`calculateMetadata`) | remotion | yes | P0 | Implemented | Verified | core-render.md · EXP-CORE-01 · **M6:** p0-fixtures.json meta (800×600, 36 f, 24 fps from props) |
| CORE-03 | Current frame / video config hooks | remotion | yes | P0 | Implemented | Verified | timing.md · EXP-TIME-01 rows 0,8,9 · **M6:** p0-fixtures.json timing (45/45 frames), timing2 (12/12 probes) |
| CORE-04 | Input props passing | renderer | yes | P0 | Implemented | Verified | core-render.md · EXP-CORE-01 · **M6:** p0-fixtures.json meta |
| CORE-05 | Render barrier (`delayRender`/`continueRender`/`cancelRender`, timeouts) | remotion | yes | P0 | Implemented | Verified | core-render.md · EXP-GFX-02, EXP-CORE-02 (failure modes; timeout anomaly open) · **M6:** p0-fixtures.json fail (3/3 rejected, cause named, no file left), media, three |
| CORE-06 | Deterministic rendering (same frame → same pixels, any order) | renderer | yes | P0 | Implemented | Verified | core-render.md · 90/90 frames identical · **M6:** p0-fixtures.json determinism (60/60 + 30/30 frames byte-identical across 1 vs 3 workers, stills match) |
| CORE-07 | Static assets (`staticFile`, public dir) | remotion | yes | P0 | Implemented | Verified | media.md · EXP-MEDIA-01, EXP-MEDIA-02 (spaces, `#`, Greek) · **M6:** p0-fixtures.json media, media2 (spaces, #, Greek names) |
| LAY-01 | Full-frame layer (`AbsoluteFill`) | remotion | yes | P0 | Implemented | Verified | core-render.md · docs · **M6:** p0-fixtures.json visual (SSIM min 0.9966) |
| TIME-01 | Sequence (from, duration, nesting, frame offset, trimBefore, playbackRate, width/height) | remotion | yes | P0 | Implemented | Verified | timing.md · EXP-TIME-01 rows 1–3,5,10,12; EXP-TIME-02 · **M6:** p0-fixtures.json timing, timing2 (rules 1–10 in timing.md) |
| TIME-02 | Freeze | remotion | yes | P0 | Implemented | Verified | timing.md · rows 4,11 · **M6:** p0-fixtures.json timing rows 4, 11; timing2 freezeAbs, seqFreezeProp |
| TIME-03 | Series (incl. offset / overlap) | remotion | no | P1 | Analyzed | — | timing.md · row 6, EXP-TIME-02 serA/serB |
| TIME-04 | Loop (+ `Loop.useLoop`) | remotion | no | P1 | Analyzed | — | timing.md · row 7, EXP-TIME-02 loop7x2 |
| TIME-05 | Premounting (`premountFor`, `setDefaultPremountInSeconds`) | cli/remotion | yes | P1 | Analyzed | — | timing.md · EXP-TIME-02 (no effect while rendering; preview-only) |
| ANIM-01 | `interpolate` (ranges, extrapolation modes, easing) | remotion | yes | P0 | Implemented | Verified | animation.md · golden/math (interpolate) · **M6:** engine/test/math.test.mjs (golden, 1e-9) |
| ANIM-02 | `interpolateColors` | remotion | yes | P0 | Implemented | Verified | animation.md · golden/math · **M6:** engine/test/math.test.mjs (golden) |
| ANIM-03 | `Easing` functions (bezier, in/out/inOut, presets) | remotion | yes | P0 | Implemented | Verified | animation.md · golden/math (Easing.spring: EXP-ANIM-02) · **M6:** engine/test/math.test.mjs (golden) |
| ANIM-04 | `spring` (mass, damping, stiffness, overshootClamping, durationInFrames, delay) | remotion | yes | P0 | Implemented | Verified | animation.md · golden/math · **M6:** engine/test/math.test.mjs (golden, 1e-6) |
| ANIM-05 | Seeded `random` | remotion | yes | P0 | Implemented | Verified | animation.md · golden/math · **M6:** engine/test/math.test.mjs (32/32 seeds; algorithm in animation.md EXP-ANIM-03) |
| ANIM-06 | `measureSpring` | remotion | no | P1 | Analyzed | — | animation.md · golden/math (measureSpring) |
| TRAN-01 | TransitionSeries + timings (linear, spring) | transitions | legacy | P1 | Analyzed | — | transitions.md · EXP-TRAN-01 (duration, mounting, progress) |
| TRAN-02 | Presentations fade / slide / wipe / flip / clockWipe | transitions | legacy | P1 | Analyzed | — | transitions.md · reference frames (manifest-m3) |
| MEDIA-01 | `Img` (load wait, errors) | remotion | yes | P0 | Implemented | Verified | media.md · T5 (errors: EXP-MEDIA-02) · **M6:** p0-fixtures.json media (img tile SSIM 0.99999), fail FailImg |
| MEDIA-02 | Frame-accurate video (`OffthreadVideo`: trim, playbackRate, volume, muted) | remotion | yes | P0 | Implemented | Verified | media.md · EXP-MEDIA-01 5 tiles × 50 f; EXP-MEDIA-02 rule confirmed 3 × 50/50 twice · **M6:** p0-fixtures.json media (5 tiles × 50 f exact), media2 (3 tiles × 50 f exact) |
| MEDIA-03 | `Video` / `Html5Video` (browser-decoded) | remotion | legacy | P1 | Analyzed | — | media.md · EXP-MEDIA-02 (exact when idle, 23/50 wrong under load) |
| MEDIA-04 | `Audio` in compositions, volume curves, mixing | remotion | no (FFmpeg does audio) | P1 | Analyzed | — | media.md · EXP-AUDIO-01 (Goertzel per frame) |
| MEDIA-05 | Google Fonts loading (`loadFont`, weights, subsets incl. Greek) | google-fonts | yes | P0 | Implemented | Verified | media.md · FxVisual · **M6:** p0-fixtures.json visual (Inter/Noto incl. Greek, SSIM min 0.9966) |
| GFX-01 | WebGL / three.js inside a composition | (three) | yes | P0 | Implemented | Verified | core-render.md · EXP-GFX-01 (FxVisual); WebGL: EXP-GFX-02 · **M6:** p0-fixtures.json three (30/30 frames, SSIM 1.0, SwiftShader) |
| GFX-02 | Transparent output (alpha: ProRes 4444 / VP9 / PNG seq) | renderer | no | P1 | Analyzed | — | core-render.md · GFX-02b (FxAlpha) |
| GFX-03 | Shapes (`@remotion/shapes`) | shapes | no | P2 | Analyzed | — | remotion-docs-p1.md (docs only; generic geometry) |
| REND-01 | Bundling an entry point with a public dir | bundler | yes | P0 | Implemented | Verified | core-render.md · EXP-REND-01 · **M6:** p0-fixtures.json (all checks bundle with esbuild); TECHNICAL_DECISIONS.md D3 |
| REND-02 | Browser provisioning (`ensureBrowser`) | renderer | yes | P0 | Implemented | Verified | core-render.md · docs · **M6:** engine/node/browser.mjs findChrome (pinned lock / local lock / $VS_CHROME); Windows run here, Linux same code path not run yet |
| REND-03 | `selectComposition` with props | renderer | yes | P0 | Implemented | Verified | core-render.md · EXP-CORE-01 · **M6:** p0-fixtures.json meta |
| REND-04 | `renderStill` (frame, png, scale) | renderer | yes | P0 | Implemented | Verified | core-render.md · stills · **M6:** p0-fixtures.json determinism (stills match frames) |
| REND-05 | `renderMedia` h264, CRF, jpeg frames, muted, concurrency, progress | renderer | yes | P0 | Implemented | Verified | core-render.md · EXP-REND-01 (+ yuvj420p/pc/bt470bg output) · **M6:** p0-fixtures.json determinism, cancel; TECHNICAL_DECISIONS.md D4/D5 |
| REND-06 | Cancellation | renderer | no | P1 | Analyzed | — | core-render.md · REND-06 (18 ms / 1.5 s, cleans up) |
| REND-07 | Other codecs (h265, vp8/9, prores, gif) and pixel formats; progress events | renderer | no | P1 | Analyzed | — | core-render.md · REND-03 table, REND-07 |
| REND-08 | Frame range / every-nth-frame / scale; speed and memory | renderer | partly | P1 | Analyzed | — | core-render.md · REND-03, REND-08 (720p…4K) |
| REND-09 | Hardware-accelerated encoding | renderer | no | P1 | Analyzed | — | core-render.md · NVIDIA-only, fails on UHD 630; our engine uses `h264_qsv` |
| DX-01 | Live preview studio (play, scrub, frame step, props editor) | studio/cli | yes (manual) | P1 | Analyzed | — | studio-dx.md (function inventory, Craft Anything evidence) |
| DX-02 | Embeddable player (`@remotion/player`) | player | no | P1 | Analyzed | — | remotion-docs-p1.md (props, ref methods, events; docs only) |
| DX-03 | Error overlay / readable render errors | renderer/studio | yes | P1 | Analyzed | — | core-render.md · CORE-05b (error surfaces of 3 failure kinds) |

## Comparison Lab: studio scenes (M5)

Run with `node engine/lab/compare-studio.mjs jobs/<id>`, report in `jobs/<id>/work/lab/report.md`. Thresholds per scene:
SSIM mean ≥ 0.985, lowest frame ≥ 0.97, PSNR mean ≥ 40 dB (TECHNICAL_DECISIONS.md D8). All 19 scene types of
`studio/lib/validate.mjs` are covered.

| Job | Scene types | Frames | Scene SSIM mean (range) | Lowest frame | PSNR mean (range) | Result |
|---|---|---|---|---|---|---|
| `jobs/demo` (copy of `studio/examples/demo`, warm-light, 16:9), native **build** vs. old renderer, real voice timing | title, bullets, stat, steps, image, compare, quote, cta | 1667 | 0.9931–0.9958 | 0.9896 | 46.4–48.5 dB | pass |
| `jobs/demo`, estimated timing (render by the lab) | same 8 | 1796 | 0.9930–0.9957 | 0.9896 | 46.2–48.4 dB | pass |
| `jobs/lab-types` (night theme, 16:9, made-up test assets) | section, checklist, notifications, toggles, graph, word ×5 styles, countdown, clip, logos3d, product | 1695 | 0.9888–0.9988 | 0.9861 | 41.1–54.6 dB | pass |
| `jobs/lab-animate` (copy of a real sign job, 9:16) | animate | 180 | 0.9911 | 0.9884 | 44.9 dB | pass |

Speed on the same demo (i5-10400, 4 workers): old renderer 61 s, our engine 44 s (40.5 frames/s).

## Out of scope (pending the user's confirmation)

| Package | Reason |
|---|---|
| @remotion/lambda, @remotion/cloudrun | Cloud rendering; brief §15 forbids mandatory cloud |
| @remotion/licensing | Remotion's own licence metering; not part of an independent engine |
| @remotion/elevenlabs, @remotion/openai-whisper | Paid-API wrappers; we use Kokoro and local Whisper |
