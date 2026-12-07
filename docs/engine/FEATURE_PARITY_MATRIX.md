# Feature parity matrix

Statuses: Not Analyzed · Analyzed · Planned · In Development · Implemented · Partially Verified · Verified · Failed · Blocked · Out of scope.
A feature counts toward parity **only when Verified** (passes its acceptance tests on both renderers in the Comparison Lab).

## Parity score

| Dimension | Verified / in scope | % |
|---|---|---|
| Functional | 0 / 40 | 0 % |
| Visual | 0 / 40 | 0 % |
| Performance | 0 benchmarks | — |
| API compatibility (APIs our code uses: 20 `remotion`, 1 google-fonts, 6 transitions, 5 bundler/renderer) | 0 / 32 | 0 % |
| Stability | not measured | — |
| Windows compatibility | not measured | — |

The denominator grows as Phase 1 analyses more of Remotion. Today's rows are the features **our app uses**
(priority P0) plus the core features any general engine needs (P1). Full per-feature detail
(behaviour, edge cases, acceptance criteria, test vectors) is in `research/remotion/specs/` (one file per area:
`timing.md`, `animation.md`, `media.md`, `core-render.md`; docs notes in `remotion-docs.md`) and the evidence in
`research/remotion/golden/` and `research/remotion/reference/4.0.540/manifest.json`.

Progress (2026-12-07, M2): **27 / 40 rows Analyzed** (all 24 P0 rows + P1 rows TIME-03, TIME-04, ANIM-06), 0 implemented, 0 verified.

## Rows

| ID | Feature | Remotion pkg | Used by us | Prio | Impl. | Verif. | Evidence |
|---|---|---|---|---|---|---|---|
| CORE-01 | Composition registration (id, size, fps, duration, default props) | remotion | yes | P0 | Analyzed | — | core-render.md · EXP-CORE-01 (FxMeta) |
| CORE-02 | Dynamic metadata from props (`calculateMetadata`) | remotion | yes | P0 | Analyzed | — | core-render.md · EXP-CORE-01 |
| CORE-03 | Current frame / video config hooks | remotion | yes | P0 | Analyzed | — | timing.md · EXP-TIME-01 rows 0,8,9 |
| CORE-04 | Input props passing | renderer | yes | P0 | Analyzed | — | core-render.md · EXP-CORE-01 |
| CORE-05 | Render barrier (`delayRender`/`continueRender`/`cancelRender`, timeouts) | remotion | yes | P0 | Analyzed | — | core-render.md · EXP-GFX-02 (timeout path: EXP-CORE-02) |
| CORE-06 | Deterministic rendering (same frame → same pixels, any order) | renderer | yes | P0 | Analyzed | — | core-render.md · 90/90 frames identical |
| CORE-07 | Static assets (`staticFile`, public dir) | remotion | yes | P0 | Analyzed | — | media.md · EXP-MEDIA-01 (encoding: EXP-MEDIA-02) |
| LAY-01 | Full-frame layer (`AbsoluteFill`) | remotion | yes | P0 | Analyzed | — | core-render.md · docs |
| TIME-01 | Sequence (from, duration, nesting, frame offset) | remotion | yes | P0 | Analyzed | — | timing.md · EXP-TIME-01 rows 1–3,5,10,12 |
| TIME-02 | Freeze | remotion | yes | P0 | Analyzed | — | timing.md · rows 4,11 |
| TIME-03 | Series | remotion | no | P1 | Analyzed | — | timing.md · row 6 |
| TIME-04 | Loop | remotion | no | P1 | Analyzed | — | timing.md · row 7 |
| TIME-05 | Premounting (`setDefaultPremountInSeconds`) | cli/remotion | yes | P1 | Not Analyzed | — | remotion.config.ts |
| ANIM-01 | `interpolate` (ranges, extrapolation modes, easing) | remotion | yes | P0 | Analyzed | — | animation.md · golden/math (interpolate) |
| ANIM-02 | `interpolateColors` | remotion | yes | P0 | Analyzed | — | animation.md · golden/math |
| ANIM-03 | `Easing` functions (bezier, in/out/inOut, presets) | remotion | yes | P0 | Analyzed | — | animation.md · golden/math (Easing.spring: EXP-ANIM-02) |
| ANIM-04 | `spring` (mass, damping, stiffness, overshootClamping, durationInFrames, delay) | remotion | yes | P0 | Analyzed | — | animation.md · golden/math |
| ANIM-05 | Seeded `random` | remotion | yes | P0 | Analyzed | — | animation.md · golden/math |
| ANIM-06 | `measureSpring` | remotion | no | P1 | Analyzed | — | animation.md · golden/math (measureSpring) |
| TRAN-01 | TransitionSeries + timings (linear, spring) | transitions | legacy | P1 | Not Analyzed | — | explainer* |
| TRAN-02 | Presentations fade / slide / wipe / flip / clockWipe | transitions | legacy | P1 | Not Analyzed | — | explainer* |
| MEDIA-01 | `Img` (load wait, errors) | remotion | yes | P0 | Analyzed | — | media.md · T5 (errors: EXP-MEDIA-02) |
| MEDIA-02 | Frame-accurate video (`OffthreadVideo`: trim, playbackRate, volume, muted) | remotion | yes | P0 | Analyzed | — | media.md · EXP-MEDIA-01 5 tiles × 50 f |
| MEDIA-03 | `Video` (browser-decoded) | remotion | legacy | P1 | Not Analyzed | — | 1 use |
| MEDIA-04 | `Audio` in compositions, volume curves, mixing | remotion | no (FFmpeg does audio) | P1 | Not Analyzed | — | — |
| MEDIA-05 | Google Fonts loading (`loadFont`, weights, subsets incl. Greek) | google-fonts | yes | P0 | Analyzed | — | media.md · FxVisual |
| GFX-01 | WebGL / three.js inside a composition | (three) | yes | P0 | Analyzed | — | core-render.md · EXP-GFX-01 (FxVisual); WebGL: EXP-GFX-02 |
| GFX-02 | Transparent output (alpha: ProRes 4444 / VP9 / PNG seq) | renderer | no | P1 | Not Analyzed | — | — |
| GFX-03 | Shapes (`@remotion/shapes`) | shapes | no | P2 | Not Analyzed | — | — |
| REND-01 | Bundling an entry point with a public dir | bundler | yes | P0 | Analyzed | — | core-render.md · EXP-REND-01 |
| REND-02 | Browser provisioning (`ensureBrowser`) | renderer | yes | P0 | Analyzed | — | core-render.md · docs |
| REND-03 | `selectComposition` with props | renderer | yes | P0 | Analyzed | — | core-render.md · EXP-CORE-01 |
| REND-04 | `renderStill` (frame, png, scale) | renderer | yes | P0 | Analyzed | — | core-render.md · stills |
| REND-05 | `renderMedia` h264, CRF, jpeg frames, muted, concurrency, progress | renderer | yes | P0 | Analyzed | — | core-render.md · EXP-REND-01 (+ yuvj420p/pc/bt470bg output) |
| REND-06 | Cancellation | renderer | no | P1 | Not Analyzed | — | — |
| REND-07 | Other codecs (h265, vp8/9, prores, gif) and pixel formats | renderer | no | P1 | Not Analyzed | — | — |
| REND-08 | Frame range / every-nth-frame / scale | renderer | partly | P1 | Not Analyzed | — | — |
| DX-01 | Live preview studio (play, scrub, frame step, props editor) | studio/cli | yes (manual) | P1 | Not Analyzed | — | `npm run dev` |
| DX-02 | Embeddable player (`@remotion/player`) | player | no | P1 | Not Analyzed | — | — |
| DX-03 | Error overlay / readable render errors | renderer/studio | yes | P1 | Not Analyzed | — | — |

## Out of scope (pending the user's confirmation)

| Package | Reason |
|---|---|
| @remotion/lambda, @remotion/cloudrun | Cloud rendering; brief §15 forbids mandatory cloud |
| @remotion/licensing | Remotion's own licence metering; not part of an independent engine |
| @remotion/elevenlabs, @remotion/openai-whisper | Paid-API wrappers; we use Kokoro and local Whisper |
