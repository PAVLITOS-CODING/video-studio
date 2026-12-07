# Remotion: behaviour study (clean room)

Status: **Phase 1, P0 scope analyzed** (2026-12-07, M2). Harness and evidence: `research/remotion/README.md`. Sections A–G below are an index of what must be studied;
each one moves to "Analyzed" only with evidence (a doc reference and/or a reproducible black-box
experiment under `research/remotion/experiments/`).

## Versions

| Item | Value | How checked |
|---|---|---|
| Installed in the studio | `remotion` and every `@remotion/*` package **4.0.540** (pinned) | `video-projects/remotion-studio/package.json`, `node_modules/remotion/package.json` |
| Latest on npm | **4.0.549** | `npm view remotion version` (2026-12-07) |
| Runtime around it | Node 24.22.3, React 19.3.1, three 0.187.0, TypeScript 5.9.3, Rspack bundling (`Config.setRspack(true)`) | `node -v`, package.json, `remotion.config.ts` |
| `@remotion/*` packages present in node_modules | bundler, captions, cli, codemods, compositor-win32-x64-msvc, elevenlabs, eslint-config-flat, google-fonts, licensing, media, media-utils, openai-whisper, paths, player, renderer, sdk, shapes, streaming, studio, studio-protocol, studio-server, studio-shared, timeline-utils, transitions, web-renderer, zod-types | `ls node_modules/@remotion` |

## Licence (what it means for us)

From `node_modules/remotion/LICENSE.md` (4.0.540):

- Free for individuals, for-profit organisations with up to 3 employees, non-profits, and evaluation.
  → **Today's personal use is covered for free.** Independence is an engineering and future-business
  choice, not a current legal necessity.
- Disallowed: *copying or modifying Remotion code for the purpose of selling … your own derivative of Remotion*.
  → Our engine must not be derived from Remotion's source. Hence the clean-room protocol below.
- The file announces licence changes for Remotion 5.0 (to re-check when 5.0 ships).
- Larger companies need a Company License (remotion.pro). Nothing in our plan bypasses any licensing
  mechanism (`@remotion/licensing` is simply not used by the new engine).

## Clean-room protocol

Two roles, two folders:

| | Study side | Build side |
|---|---|---|
| Folder | `research/remotion/` (specs, experiment fixtures, rendered reference frames, ffprobe dumps) | `engine/` (our code) |
| Allowed inputs | Remotion's public docs (remotion.dev/docs), public API names and documented behaviour, black-box renders of **our own** test compositions, licence text, package metadata | The written specs in `research/remotion/specs/` and `FEATURE_PARITY_MATRIX.md`; test fixtures and reference frames as data |
| Not allowed | — | Reading Remotion source (`node_modules/remotion/**/*.js`, GitHub `packages/*/src`), copying its code, assets, branding or UI look |

Rules:
- Specs describe **observable behaviour** (inputs → outputs, timing, edge cases), never implementation.
- API names that our compositions already use (`useCurrentFrame`, `interpolate`, `Sequence`…) may be
  matched in a compatibility layer: they are public, documented interfaces. Their behaviour is re-derived
  from docs + experiments.
- Every spec line cites its evidence (doc URL + date, or experiment id).
- Since the same agent (Claude) does both roles here, the protocol is enforced by folder access
  discipline and review, not by isolation. This is recorded as a known limitation.

## API surface our app actually uses (evidence: grep of `video-projects/remotion-studio/src`)

Production path (`StudioVideo` + `studio/lib/pipeline.mjs`):

| Package | APIs | Where |
|---|---|---|
| `remotion` | `Composition` (+ `calculateMetadata`), `registerRoot`, `AbsoluteFill`, `Sequence`, `Freeze`, `Img`, `OffthreadVideo`, `staticFile`, `useCurrentFrame`, `useVideoConfig`, `interpolate`, `interpolateColors`, `Easing`, `spring`, `random`, `delayRender` / `continueRender` / `cancelRender` | `src/Root.tsx`, `src/studio/*.tsx` |
| `@remotion/google-fonts` | `loadFont` (Inter, Noto Sans, Noto Serif; latin + greek) | `src/studio/theme.ts` |
| `@remotion/bundler` | `bundle({ entryPoint, publicDir, onProgress })` | `pipeline.mjs` |
| `@remotion/renderer` | `ensureBrowser`, `selectComposition`, `renderStill` (png, scale 0.5), `renderMedia` (h264, crf 16, jpeg frames, muted, concurrency, onProgress) | `pipeline.mjs` |
| `@remotion/cli` | `remotion studio` (dev preview), `Config.setRspack/setVideoImageFormat/setOverwriteOutput/setDefaultPremountInSeconds` | `package.json`, `remotion.config.ts` |
| `three` (not Remotion) | WebGL scenes inside `delayRender` guards | `Logos3D.tsx`, `Product3D.tsx` |

Legacy compositions only (AdsInTxt, LinkTube, Plantaki, Social): `@remotion/transitions`
(`TransitionSeries`, `linearTiming`, `fade`, `slide`, `wipe`, `flip`), `Video`, more `Sequence`.

Audio is **not** rendered by Remotion in our pipeline: renders are `muted: true`; voice and music are
mixed by FFmpeg (`makeAudio`). Final colour-range conversion and muxing are FFmpeg too.

## Study index (Phase 1, brief §5)

| Area | Status | First experiment / source |
|---|---|---|
| A. Core architecture (compositions, lifecycle, frame/time model, orchestration, concurrency, determinism) | **Analyzed** (P0 + failure modes, cancel, progress) → `research/remotion/specs/core-render.md`, `timing.md` | Docs: fundamentals, `<Composition>`, `calculateMetadata`, renderer API. Exp: render the same frame twice / out of order, compare bytes |
| B. Animation (interpolate, extrapolation, Easing, spring, random, Sequence/Series/Loop/Freeze, transitions) | **Analyzed** incl. TransitionSeries (M3) → `animation.md`, `timing.md`, `transitions.md`, `golden/math-4.0.540.json` | Exp: numeric probes — render a composition that prints values as text/pixels per frame, record tables |
| C. Graphics (HTML/CSS/SVG/Canvas/WebGL/three, alpha, masks, blend, fonts) | **Analyzed**: CSS/SVG/WebGL/fonts reference frames; alpha output (PNG, VP9, ProRes 4444) → `core-render.md`, `media.md`. Shapes: docs only | Exp: fixture set per feature, reference PNGs |
| D. Media (Img, Video/OffthreadVideo seeking, playbackRate, trimming, Audio, preloading, VFR) | **Analyzed**: OffthreadVideo rule confirmed (trimBefore in comp frames), Html5Video not frame-exact under load, Audio volume/mix/rate, Img errors → `media.md`. VFR, long seeks, remote URLs open | Exp: fixture videos with burned-in frame numbers; verify frame accuracy |
| E. Render pipeline (headless browser, capture, parallelism, FFmpeg, codecs, progress, cancel, temp files, memory) | **Analyzed**: timings, determinism, 10 codec/option variants, alpha, cancel, progress, hwaccel failure, 720p–4K speed + memory → `core-render.md` | Exp: instrumented renders of the demo at 1080p/4K; process + RAM sampling |
| F. Developer experience (registration, hooks, CLI, Studio, props, errors) | **Analyzed**: registration, props, metadata, error surfaces; Studio function inventory (Craft Anything + accessibility tree) → `studio-dx.md`. Player: docs only | Docs + Studio session (Craft Anything / REA clean-room capture, once installed) |
| G. Ecosystem (all `@remotion/*` packages: purpose, in/out of scope, OSS replacement) | **Analyzed** (M3) → table below, `specs/remotion-docs-p1.md` | Docs package list (47 packages + 5 non-npm products) |

## Ecosystem decisions (area G, M3)

Decisions: **Engine** = we implement it ourselves (clean room). **OSS** = we use an open-source library instead.
**Ours** = we already have our own equivalent. **Out** = not needed (cloud, paid, deprecated, or unused).

| Package(s) | What it does | Decision | How / why |
|---|---|---|---|
| `remotion` (core) | Composition, Sequence/Series/Loop/Freeze, interpolate, spring, Img, video, barrier | **Engine** | P0 core; specs in `timing.md`, `animation.md`, `media.md`, `core-render.md` |
| `@remotion/renderer`, `@remotion/bundler`, `@remotion/cli` | Render pipeline, bundling, CLI | **Engine** + OSS | Our own renderer and CLI; esbuild/Vite for bundling, our own FFmpeg (M4 spikes) |
| `@remotion/transitions` | TransitionSeries + presentations | **Engine** | P1; `transitions.md` (fade, slide, wipe, flip, clockWipe; iris/none easy) |
| `@remotion/google-fonts`, `@remotion/fonts` | Font loading, render waits | **Engine** | Local font files only (OFL), no network at render time |
| `@remotion/player` | Embeddable preview player | **Engine** (M9) | Our editor's preview; DX-02 from docs |
| `@remotion/studio`, `@remotion/studio-protocol` | Studio and its control APIs | **Engine** (M9) | Script-first editor; `studio-dx.md` |
| `@remotion/media`, `@remotion/media-utils`, `@remotion/gif`, `@remotion/preload` | Frame-exact video/audio, media metadata, GIF | **Engine** + OSS | FFmpeg/ffprobe decode in the engine; no browser `<video>` in renders |
| `@remotion/media-parser`, `@remotion/webcodecs`, `@remotion/whisper-web`, `@remotion/enable-scss`, `@remotion/cloudrun` | — | **Out** | Deprecated upstream |
| `@remotion/shapes`, `@remotion/paths`, `@remotion/noise` | SVG shapes, path utilities, noise | **Engine** (small) | Generic geometry; written from maths, or OSS (simplex-noise, MIT) |
| `@remotion/animation-utils`, `@remotion/layout-utils` | Transform/style interpolation, text measuring and fitting | **Engine** (P2) | Our blocks already fit text; generalise later |
| `@remotion/motion-blur`, `@remotion/effects`, `@remotion/three`, `@remotion/lottie`, `@remotion/rive`, `@remotion/gsap`, `@remotion/skia` | Effects and integrations | **OSS** integrations (P2) | three.js already works (GFX-01); lottie-web / GSAP can be added later behind our frame clock |
| `@remotion/rounded-text-box`, `@remotion/rough-notation`, `@remotion/animated-emoji`, `@remotion/mac-cursors`, `@remotion/sfx` | Motion-design extras | **Ours** / P2 | Our own blocks; no third-party assets copied |
| `@remotion/captions`, `@remotion/install-whisper-cpp`, `@remotion/whisper-webgpu` | Captions, local transcription | **Ours** | We have Kokoro voice + local Whisper; caption type is ours |
| `@remotion/openai-whisper`, `@remotion/elevenlabs` | Wrappers for paid APIs | **Out** | Paid APIs, not used |
| `@remotion/lambda`, `@remotion/lambda-client`, `@remotion/vercel` | Cloud rendering | **Out** | Paid cloud; brief forbids mandatory cloud |
| `@remotion/licensing` | Remotion's licence telemetry | **Out** | Not part of an independent engine |
| `@remotion/zod-types`, `@remotion/tailwind(-v4)`, `@remotion/eslint-*`, `@remotion/codemods`, `@remotion/sdk`, `@remotion/browser-bundler`, `@remotion/web-renderer`, `@remotion/video-matting`, `create-video` | Tooling, in-browser rendering, matting | **Out** for now | We validate `video.json` ourselves; client-side rendering is not a goal; matting is covered by our ISNet cut-outs |
| Remotion Timeline / Editor Starter / Recorder (paid products) | — | **Out** | Paid; our editor is our own design |

## Licence conclusions (M3; engineering reading, not legal advice; detail in `specs/remotion-docs-p1.md`)
- The 4.0 terms have no non-compete or reverse-engineering clause. The v5 terms forbid reverse engineering only of parts not provided as source; we use docs and black-box behaviour only.
- We copy no code, docs text, assets or branding. Our engine and SDK do not use the Remotion name and do not claim compatibility. Our public API has its own names; any adapter for our existing compositions is internal migration code.
- Remotion stays in the app under the free licence (individual / ≤ 3 people) until it is replaced; after migration it is not a runtime dependency.
- **Open, for the user:** (1) the 4.0 terms contain a scraping clause, so should doc reading stay manual and low-volume, or stop entirely? (2) LICENSE.md should be read by the user or a lawyer before any commercial release.

## Out-of-scope candidates (to be confirmed by the user)

Cloud rendering (`@remotion/lambda`, `@remotion/cloudrun`), licensing/SaaS packages, paid
integrations (`@remotion/elevenlabs`, `@remotion/openai-whisper` as API wrappers). Reason: brief §15/§16
(no mandatory cloud, no SaaS now). They remain listed in the matrix as "Out of scope", not deleted.

## Key findings so far (M2)

- Sequence timing, nesting, negative and fractional `from`, Freeze, Series, Loop: exact per-frame tables (`specs/timing.md`).
  `useVideoConfig().durationInFrames` inside a Sequence is the Sequence's duration.
- OffthreadVideo picks source frame `floor((trimBefore + localFrame × playbackRate) / compFps × srcFps)`, holds the last
  frame after the end (`specs/media.md`; `trimBefore` is in composition frames — corrected in M3).
- Default h264 output is full-range `yuvj420p` tagged `bt470bg`; our pipeline's extra FFmpeg pass exists to fix that.
- Frames are byte-identical across concurrency, order and isolated stills, including WebGL (on this PC).
- Licence page also prohibits reverse-engineering parts *not provided as source*; we only observe public behaviour.
  The v4 terms were read in M3: see "Licence conclusions" above.

## Key findings (M3)

- **Browser-decoded video is not frame-exact**: `Html5Video` was right on 50/50 frames when the PC was idle and wrong on
  23/50 (up to 7 frames off) when busy; OffthreadVideo was right 3 × 50/50 both times. → Our engine decodes video itself.
- TransitionSeries: total = Σ scenes − Σ transitions; both scenes mounted during the overlap; progress = k / L
  (`specs/transitions.md`).
- Premounting does nothing during rendering; it is a preview feature.
- Audio: per-frame volume callbacks, Sequence offsets, summing mix, pitch kept at 2× speed; 48 kHz stereo output.
- Errors: component throw / unresolved `delayRender` / missing image each reject the render with a readable cause and
  leave no file; image loads retry with doubling back-off. Reproducible anomaly: a 3000 ms `delayRender` timeout reports
  1000 ms (to explain in M4).
- Cancel rejects and cleans up but may take 1.5 s (waits for in-flight frames).
- `hardwareAcceleration` tries NVENC only and fails on this Intel PC; Remotion ships FFmpeg n7.1.
- Cost on this PC: 1080p ≈ 15 fps, 4K ≈ 6 fps, peak working set 4.3–6.4 GB for 60-frame FxVisual renders.
- Studio function inventory in `specs/studio-dx.md` (behaviour only, no look copied); Studio checks npm for updates
  (network), our editor must not.
