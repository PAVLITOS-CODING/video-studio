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
(input, output, edge cases, acceptance criteria, test cases) is written in `research/remotion/specs/<ID>.md`
when a row moves to "Analyzed".

## Rows

| ID | Feature | Remotion pkg | Used by us | Prio | Impl. | Verif. | Evidence |
|---|---|---|---|---|---|---|---|
| CORE-01 | Composition registration (id, size, fps, duration, default props) | remotion | yes | P0 | Not Analyzed | — | Root.tsx |
| CORE-02 | Dynamic metadata from props (`calculateMetadata`) | remotion | yes | P0 | Not Analyzed | — | Root.tsx |
| CORE-03 | Current frame / video config hooks | remotion | yes | P0 | Not Analyzed | — | 67 + 20 uses |
| CORE-04 | Input props passing | renderer | yes | P0 | Not Analyzed | — | pipeline.mjs |
| CORE-05 | Render barrier (`delayRender`/`continueRender`/`cancelRender`, timeouts) | remotion | yes | P0 | Not Analyzed | — | Product3D, Logos3D |
| CORE-06 | Deterministic rendering (same frame → same pixels, any order) | renderer | yes | P0 | Not Analyzed | — | — |
| CORE-07 | Static assets (`staticFile`, public dir) | remotion | yes | P0 | Not Analyzed | — | 24 uses |
| LAY-01 | Full-frame layer (`AbsoluteFill`) | remotion | yes | P0 | Not Analyzed | — | 301 uses |
| TIME-01 | Sequence (from, duration, nesting, frame offset) | remotion | yes | P0 | Not Analyzed | — | StudioVideo |
| TIME-02 | Freeze | remotion | yes | P0 | Not Analyzed | — | blocks.tsx |
| TIME-03 | Series | remotion | no | P1 | Not Analyzed | — | — |
| TIME-04 | Loop | remotion | no | P1 | Not Analyzed | — | — |
| TIME-05 | Premounting (`setDefaultPremountInSeconds`) | cli/remotion | yes | P1 | Not Analyzed | — | remotion.config.ts |
| ANIM-01 | `interpolate` (ranges, extrapolation modes, easing) | remotion | yes | P0 | Not Analyzed | — | 43 uses |
| ANIM-02 | `interpolateColors` | remotion | yes | P0 | Not Analyzed | — | effects.tsx |
| ANIM-03 | `Easing` functions (bezier, in/out/inOut, presets) | remotion | yes | P0 | Not Analyzed | — | 73 uses |
| ANIM-04 | `spring` (mass, damping, stiffness, overshootClamping, durationInFrames, delay) | remotion | yes | P0 | Not Analyzed | — | 11 uses |
| ANIM-05 | Seeded `random` | remotion | yes | P0 | Not Analyzed | — | effects.tsx |
| ANIM-06 | `measureSpring` | remotion | no | P1 | Not Analyzed | — | — |
| TRAN-01 | TransitionSeries + timings (linear, spring) | transitions | legacy | P1 | Not Analyzed | — | explainer* |
| TRAN-02 | Presentations fade / slide / wipe / flip / clockWipe | transitions | legacy | P1 | Not Analyzed | — | explainer* |
| MEDIA-01 | `Img` (load wait, errors) | remotion | yes | P0 | Not Analyzed | — | 24 uses |
| MEDIA-02 | Frame-accurate video (`OffthreadVideo`: trim, playbackRate, volume, muted) | remotion | yes | P0 | Not Analyzed | — | blocks.tsx |
| MEDIA-03 | `Video` (browser-decoded) | remotion | legacy | P1 | Not Analyzed | — | 1 use |
| MEDIA-04 | `Audio` in compositions, volume curves, mixing | remotion | no (FFmpeg does audio) | P1 | Not Analyzed | — | — |
| MEDIA-05 | Google Fonts loading (`loadFont`, weights, subsets incl. Greek) | google-fonts | yes | P0 | Not Analyzed | — | theme.ts |
| GFX-01 | WebGL / three.js inside a composition | (three) | yes | P0 | Not Analyzed | — | Product3D, Logos3D |
| GFX-02 | Transparent output (alpha: ProRes 4444 / VP9 / PNG seq) | renderer | no | P1 | Not Analyzed | — | — |
| GFX-03 | Shapes (`@remotion/shapes`) | shapes | no | P2 | Not Analyzed | — | — |
| REND-01 | Bundling an entry point with a public dir | bundler | yes | P0 | Not Analyzed | — | pipeline.mjs |
| REND-02 | Browser provisioning (`ensureBrowser`) | renderer | yes | P0 | Not Analyzed | — | pipeline.mjs |
| REND-03 | `selectComposition` with props | renderer | yes | P0 | Not Analyzed | — | pipeline.mjs |
| REND-04 | `renderStill` (frame, png, scale) | renderer | yes | P0 | Not Analyzed | — | preview() |
| REND-05 | `renderMedia` h264, CRF, jpeg frames, muted, concurrency, progress | renderer | yes | P0 | Not Analyzed | — | build() |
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
