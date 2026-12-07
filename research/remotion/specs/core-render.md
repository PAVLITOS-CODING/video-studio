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
- Not yet probed: timeout path, retries, `cancelRender` error surface, handle opened late in a frame (EXP-CORE-02).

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

## Not yet probed (EXP-REND-02)
Cancellation (`makeCancelSignal`), frameRange / everyNthFrame, other codecs and pixel formats (alpha), progress callback
cadence, failure modes (crash in a component, missing asset), 1080p and 4K memory with per-process sampling, long renders.
