# Core, graphics and render-pipeline specs (CORE-*, LAY-01, GFX-01, REND-*)

Evidence: experiments EXP-CORE-01 (`FxMeta`), EXP-GFX-01 (`FxVisual`), EXP-GFX-02 (`FxThree`), EXP-REND-01 (timings and
ffprobe of all fixtures) in `reference/4.0.540/manifest.json`; docs in `remotion-docs.md`. Machine: i5-10400 (12 threads),
16 GB, UHD 630, Windows 11, Node 24.22.3, concurrency 4.

## CORE-01 / CORE-02 Composition registration and `calculateMetadata`
- `FxMeta` registered as 320×240, 30 fps, 10 frames, defaultProps `{seconds:2,w:640,h:360}`, with calculateMetadata returning
  `durationInFrames = seconds×24, width = w, height = h, fps = 24`. Rendered with inputProps `{seconds:1.5,w:800,h:600}`:
  `selectComposition` returned 800×600, 24 fps, 36 frames; inside the component useVideoConfig reported the same
  (decoded rows 800 / 600 / 36 / 24); the mp4 has 36 frames at 24/1. → **calculateMetadata receives the input props
  (merged over defaults) and its result overrides every registered field, both for the renderer and inside the component.**
- Acceptance: same decoded rows and ffprobe facts from our engine; unit tests for async calculateMetadata and partial returns.

## CORE-04 Input props: passed to calculateMetadata and the component (above). JSON-serialisable values (docs).

## CORE-05 Render barrier
- `FxThree` opens a `delayRender` handle in state and releases it after WebGL setup; every frame (sequence, second pass,
  isolated stills) contains the rendered cube → the frame capture waited for the handle. Default timeout 30 s (docs).
- Timeout and failure paths: see CORE-05b below.

## CORE-06 Determinism
| Fixture | Check | Result |
|---|---|---|
| FxVisual (CSS, SVG, blur, blend, Greek text, seeded random) | full pass at concurrency 4 vs concurrency 1 | **60/60 frames byte-identical PNG** |
| FxVisual | isolated `renderStill` of frames 59, 0, 30 vs sequence | **identical** |
| FxThree (WebGL) | same two checks | **30/30 identical; stills identical** |
- → Frames are a pure function of (composition, props, frame), independent of concurrency and order, on this machine.
  Acceptance for our engine: the same three checks give 100 % identical frames.

## LAY-01 `<AbsoluteFill>`: absolute, inset 0, 100 % size, flex column (docs). Pixel check through every fixture.

## GFX-01 CSS / SVG / typography (`FxVisual`)
- Reference PNGs for 60 frames of: border-radius + box-shadow, transform scale/rotate from spring/interpolate, radial
  gradient + animated blur, animated clip-path, mix-blend-mode multiply + opacity, SVG stroke-dashoffset, 40 seeded particles,
  Inter 800 Greek/Latin text with ligatures, gradient-clipped text. Rendered by Chrome Headless Shell.
- Acceptance: SSIM ≥ threshold per frame (to calibrate: render our engine twice with known font/AA differences).

## GFX-02 WebGL / three.js (`FxThree`)
- Textured lit cube renders in headless mode on this PC (gl default = Chrome decides, per docs) and is deterministic.

## REND-01 … REND-05 Pipeline facts on this PC
| Step | Measured |
|---|---|
| bundle (webpack, cold → warm cache) | 14.2 s cold, 3.0 s warm |
| ensureBrowser (already downloaded) | 2 ms |
| selectComposition | 0.82–0.93 s each (opens a tab, evaluates root, runs calculateMetadata) |
| renderFrames PNG, concurrency 4 | FxVisual 1280×720 60 f: 2.9 s (≈21 fps); concurrency 1: 6.3 s (≈9.5 fps); FxMedia 1280×800 50 f: 3.0 s |
| renderStill PNG single frame | 0.9–1.3 s each (includes tab setup) |
| renderMedia h264 jpeg, concurrency 4 | FxVisual 3.2 s; FxMedia 7.1 s (OffthreadVideo extraction); FxTiming 2.1 s |
| System RAM during renders | +0.5 … 0.9 GB over a 13.6 GB baseline (other apps open); see Benchmark Lab for proper per-process sampling |

Output format of `renderMedia({ codec: "h264" })` with defaults (all fixtures): **H.264 High, `yuvj420p`,
`color_range=pc` (full range), `color_space=bt470bg`**, exact frame count and fps. This is why our pipeline re-encodes to
bt709 TV range afterwards. Our engine should output bt709 TV range directly (one encode) — a deliberate, documented
deviation, measured by colour checks rather than byte parity.

Docs facts that shape our design: default concurrency = half the threads, max 8; shared-memory capture **not available on
Windows** (Remotion uses JPEG/PNG screenshots here); hardware encoding on Windows only with NVIDIA (our UHD 630 Quick Sync
is not used by Remotion, but works with FFmpeg — measured in the audit).

## EXP-REND-02 (M3) — `probes/render-behaviour.mjs` → `reference/4.0.540/manifest-m3.json`

### CORE-05b Failure modes (EXP-CORE-02, fixtures `Fail.tsx`, 160×90, concurrency 2)
| Fixture | What happens | Error surface | Time to fail | Output file |
|---|---|---|---|---|
| `FailDelay` — `delayRender` never continued, `timeoutInMilliseconds: 3000` | render rejects | message names the handle label (`never-continued`) and says it was not cleared in time | ≈ 2.7–2.8 s | none |
| `FailThrow` — component throws at frame 5 | render rejects | original message `fixture-error-at-frame-5` propagates (with stack) | ≈ 1.8–2.1 s | none |
| `FailImg` — `<Img>` on a missing file | render rejects after the image retries | `CancelledError`-style error naming the image URL | ≈ 4.7–4.8 s | none |
- `FailImg` retries are visible in the browser log: 404 → "retrying again in 1000ms" → 2000ms → … → error (backoff doubles).
- Reproducible anomaly (2/2 runs): `FailDelay` asked for `timeoutInMilliseconds: 3000` but the error says "not cleared after
  1000ms" and fails at ≈ 2.7–2.8 s total. Not explained yet → re-test in M4 (handle opened in a frame vs. in state, other
  timeout values, `timeoutInMilliseconds` on renderMedia) before fixing our contract. Our engine will honour the per-handle
  timeout exactly.
- Contract for our engine: any component error, unresolved barrier or failed asset **rejects the whole render** with a
  message that names the cause (label / original message / URL) and the frame, and **leaves no partial output file**.

### REND-06 Cancellation (`makeCancelSignal`)
- `cancel()` called at progress ≈ 0.3 of a 60-frame FxVisual render → promise rejected with `renderMedia() got cancelled`;
  no output file; no leftover temp files. Delay until rejection: **18 ms** (run 1, progress 0.30) and **1 519 ms** (run 2,
  progress 0.36, PC busy) → cancel waits for in-flight work; latency is not bounded.
- Contract for our engine: rejects with a distinct cancelled error, cleans up, and does so within 250 ms (we abort
  in-flight frames and kill the encoder instead of waiting).

### REND-07 Progress (`onProgress`, `onStart`)
- `onStart` → `{ frameCount: 60, parallelEncoding: true, resolvedConcurrency: 4 }`.
- 63 `onProgress` events for 60 frames, fields: `renderedFrames`, `encodedFrames`, `renderedDoneIn`, `encodedDoneIn`,
  `renderEstimatedTime`, `stitchStage`, `progress` (0…1, monotonic). Encoding runs **in parallel** with rendering.
- Contract: our progress events carry rendered / encoded counts, stage, overall 0…1, monotonic, ≥ one event per frame.

### REND-03 Codecs, pixel formats, options (FxVisual 1280×720, 60 f)
| Options | Result (ffprobe) |
|---|---|
| `h264` defaults | H.264 High, **yuvj420p, range pc, bt470bg**, 2.8 s |
| `h264`, `crf: 30`, `imageFormat: "png"` | yuv420p, range untagged |
| `h264`, `colorSpace: "bt709"` | **yuv420p, range tv, bt709** |
| `frameRange: [10, 19]` | exactly 10 frames |
| `scale: 0.5` | 640×360 |
| `h265` | HEVC Main, yuvj420p |
| `vp8`, `vp9` | yuv420p, range pc, bt470bg |
| `prores`, `proResProfile: "hq"` | yuv422p10le |
| `gif`, `everyNthFrame: 3` | 10 fps, 20 frames, bgra palette |
| `hardwareAcceleration: "if-possible"` | **fails on this PC**: picks `h264_nvenc` ("Could not open encoder before EOF"), no fallback to Quick Sync |
- Remotion ships its own FFmpeg (n7.1). Our engine uses the system/our own FFmpeg build and **can** use `h264_qsv`
  (measured in the audit: 300 frames 1080p 2.3 s vs 3.6 s x264).

### GFX-02b Transparency (EXP-GFX-03, `FxAlpha` = semi-transparent red disc + opaque blue square on no background)
| Output | Alpha found |
|---|---|
| `renderStill` / frames as PNG | alpha 128 for the 50 % disc, 255 for the square, 0 elsewhere |
| `vp9`, `pixelFormat: "yuva420p"`, `imageFormat: "png"` | alpha present (decoded **129** via libvpx-vp9; ffprobe reports `yuv420p` — alpha is in side data) |
| `prores` 4444, `pixelFormat: "yuva444p10le"` | stream `yuva444p12le`, alpha 129 |
| `vp9` without those options | no alpha (black background) |
- Contract: transparent output only when asked (image format png + an alpha pixel format); alpha values within ±1.

### REND-08 Speed and memory (FxVisual, 60 frames, `renderMedia` h264, `scale` from 720p base; process-tree working set)
| Size / concurrency | Time | fps | Peak browser + ffmpeg | Peak Node | Peak total |
|---|---|---|---|---|---|
| 720p, c4 | 2.8 s | 21.6 | 4.4 GB | 0.7 GB | 5.1 GB |
| 1080p, c2 | 4.1 s | 14.7 | 4.2 GB | 0.1 GB | 4.3 GB |
| 1080p, c4 | 4.0 s | 15.0 | 4.5 GB | 0.8 GB | 5.3 GB |
| 1080p, c6 | 3.7 s | 16.1 | 4.8 GB | 0.1 GB | 5.0 GB |
| 4K, c2 | 11.9 s | 5.1 | 5.8 GB | 0.1 GB | 6.0 GB |
| 4K, c4 | 9.4 s | 6.4 | 6.2 GB | 0.1 GB | 6.4 GB |
- Working set includes shared pages of the browser processes, so it over-states real use; it is still the number that decides
  whether 16 GB is enough. 1080p barely gains from more than 2 tabs on this 6-core CPU (screenshot + encode bound);
  4K gains ~25 % from 2 → 4.
- Targets for our engine (Benchmark Lab, M11): ≥ these fps at the same sizes, peak total ≤ 4 GB at 1080p.

## Still open
Long renders (10 min+) for memory growth, `delayRender` retries, `cancelRender` from inside a component, audio-only codecs
(mp3/aac/wav done), `muted`, `enforceAudioTrack`, `x264Preset`, `videoBitrate`, `numberOfGifLoops`, `jpegQuality`.

## EXP-LAY-02 — page box model (M6, 2026-12-10)

Black-box pixel comparison of the studio demo (`jobs/demo`, 8 frames across all scenes) between the old renderer and our
engine, with and without a global `*, *::before, *::after { box-sizing: border-box }` in our page:

| frame | 90 | 391 | 600 | 855 | 1000 | 1274 | 1400 | 1707 |
|---|---|---|---|---|---|---|---|---|
| content-box (browser default) | 0.925 | 0.814 | 0.986 | 0.833 | 0.898 | 0.801 | 0.945 | 0.953 |
| border-box | 0.986 | 0.990 | 0.986 | 0.988 | 0.992 | 0.982 | 0.991 | 0.986 |

(RGB SSIM of PNG stills against the reference video's frames.) Padded boxes (cards) only match when padding and borders
count inside the given size, so the old renderer's page lays out every element as `border-box`. Our engine's page does the
same (`engine/node/bundle.mjs`). AC-LAY-02: the Comparison Lab passes on `jobs/demo`.
