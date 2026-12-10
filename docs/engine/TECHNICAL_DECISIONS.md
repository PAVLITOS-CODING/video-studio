# Technical decisions (M4)

Each decision names the alternatives, the measurement that decided it, and the file holding the raw numbers.
Machine for all numbers: Intel i5-10400 (6 cores / 12 threads, UHD 630), 16 GB RAM, Windows 11, Node 24,
Chrome Headless Shell 159.0.8154.6 (Playwright build, `tools/motion/`). Test page: `engine/spikes/pages/visual.html`
(1920×1080, blur filter, 300 moving elements, SVG path, clip-path, Greek text) unless noted.
Re-run: `node engine/spikes/spike-<name>.mjs` (results land in `engine/spikes/results/`).

## D1 — Capture: BeginFrame + JPEG screenshot

| Mode (90 frames, 1080p, one tab) | ms/frame | frames/s | deterministic |
|---|---|---|---|
| `Page.captureScreenshot` PNG | 443 | 2.3 | yes |
| … PNG, optimizeForSpeed | 243 | 4.1 | yes |
| … JPEG q80 | 97 | 10.3 | yes |
| … WebP lossless | 1198 | 0.8 | yes |
| `HeadlessExperimental.beginFrame` + PNG | 402 | 2.5 | yes |
| **`beginFrame` + JPEG q80** | **51** | **19.6** | **yes** |

Source: `results/capture-1920x1080.json` (Chrome 159); `capture-1920x1080-chromium158.json` has the same ranking
with Chromium 158. Canvas readback and WebCodecs were not pursued. They only see what the page itself draws into a
canvas, but our scenes are DOM + CSS (filters, clip-paths, text), which only the compositor sees.

**Decision:** the page draws only when asked (`--enable-begin-frame-control`, `enableBeginFrameControl` per tab).
Each frame is one `beginFrame` call that returns the picture. JPEG quality 90 for video (q95 costs +6 % time and
2.3× bytes with no visible gain at CRF 16), PNG for stills. Every BeginFrame of a tab goes through one queue,
because Chrome rejects a second one with "Another frame is pending".

## D2 — Browser driver: raw DevTools protocol, no library

Alternatives were Playwright, which has no BeginFrame support in its API, and puppeteer-core, which needs a
dependency and offers no BeginFrame helper either. The protocol client is about 150 lines on Node's built-in
`WebSocket` (`engine/node/browser.mjs`). It has zero dependencies and is the same on Windows and Linux. The browser
binary is the Chrome Headless Shell the studio already pins for motion mode (`tools/motion/chromium.lock.json`),
or `$VS_CHROME`.

## D3 — Bundler: esbuild

`results/` of `spike-runtime.mjs`: a React page bundles in 289 ms cold and 89 ms warm, at 693 KB (221 KB minified).
The full StudioVideo (React 19, three.js, all scenes) bundles in about 0.3 s, at 1.98 MB (the old webpack
bundle time of the same scenes is in the Comparison Lab report, `reference.bundleMs`). Vite and Rspack would add a dev-server
model and a dependency tree we do not need. One esbuild plugin redirects the old import names to the internal
adapter (`adapters/legacy`). esbuild is MIT (`DEPENDENCY_LICENSES.md`).

## D4 — Encoder: one FFmpeg pass, JPEG pipe in, H.264 BT.709 TV range out

`results/encode-1080p.json`, 300 frames:

| Encoder | ms | frames/s | MB | colour error (max, 0–255) |
|---|---|---|---|---|
| libx264 medium CRF 18 | 4132 | 72.6 | 2.94 | 1 |
| libx264 veryfast CRF 18 | 2833 | 105.9 | 2.68 | 1 |
| h264_qsv global_quality 20 | 2520 | 119 | 2.09 | 1 |
| h264_qsv veryslow | 2343 | 128 | 2.03 | 1 |

The colour check uses six known sRGB patches, decoded back with the BT.709 TV matrix. All four encoders land
within 1 step. The encoder is never the bottleneck, because capture tops out near 50 frames/s.

**Decision:** libx264 `medium`, CRF 16, High profile, `yuv420p`. This is the same quality setting the studio
used before. The output is converted once from the full-range JPEG (BT.601 matrix) to BT.709 TV range and tagged
as such, so the old second colour pass in `pipeline.mjs` is not needed for this renderer. `h264_qsv` is optional
(`encoder: "qsv"`) for machines with Intel graphics. The server uses x264, because a VPS has no GPU.

## D5 — Concurrency: one browser process per worker

`results/concurrency-1080p.json`, same 1080p page:

| Variant | frames/s | peak RAM |
|---|---|---|
| 1 browser, 1 BeginFrame tab | 16.9 | 0.39 GB |
| **1 browser, 2 BeginFrame tabs** | **hangs** (3 runs, killed after 120 s) | — |
| 2 browsers, BeginFrame | 29.1 | 0.81 GB |
| 4 browsers, BeginFrame | 37.9 | 1.65 GB |
| 6 browsers, BeginFrame | 46.2 | 2.51 GB |
| 4 browsers, BeginFrame, GPU raster | 52.0 | 1.91 GB |
| 4 tabs in 1 browser, plain screenshots | 13.2 | 0.87 GB |
| 4 browsers, plain screenshots | 21.8 | 1.71 GB |

Two frame-controlled tabs in one browser stop producing frames. This is the reason one tab per browser is
mandatory, not merely faster. Per-process scaling also beats tabs with plain screenshots, because each browser has
its own compositor and GPU-process thread.

**Decision:** `concurrency` = number of browser processes, each with one tab. The default is half the CPU threads,
between 1 and 6, which gives 6 on this PC and about 2.5 GB at peak. On a 2–4 vCPU server it gives 1–2, and that is
what the hardware can feed. Frames are handed out one at a time, so a slow frame never holds a whole chunk back. A
re-ordering buffer (at most 4 frames ahead per worker) keeps memory flat and the encoder input in order.

## D6 — Drawing: CPU raster and compositing, WebGL on SwiftShader ("software")

The 3D scenes (three.js: `Logos3D`, `Product3D`, fixture `FxThree`) must draw the same pixels on this PC and on a
GPU-less Linux VPS, so WebGL runs on ANGLE/SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`, software
GL bundled with Chrome). Every other layer is drawn by the CPU, not composited through that software GL
(`--disable-gpu-rasterization --disable-gpu-compositing`). Measured on the studio demo at 1080p (`engine/lab/speed.mjs`, 3 × 15 frames):

| `gl` mode | flags | capture ms/frame | P0 visual SSIM vs. reference |
|---|---|---|---|
| `swiftshader` | ANGLE SwiftShader for everything | 277–359 | 0.9966 min |
| `gpu` | local UHD 630 | 35–37 | — (differs per machine) |
| **`software` (default)** | SwiftShader WebGL + CPU raster/compositing | **32** | **1.0** (pixel-identical: FxVisual, FxThree, FxMedia) |

The first measurement picked `swiftshader`, and the first full demo render then ran at 3.9 frames/s, because the
studio's blurred backgrounds are expensive in software GL. `software` is both the fastest and the closest mode: the
fixture frames become identical to the reference. It is what a GPU-less server does anyway. `gl: "gpu"` stays
available, but it is not used for parity work.

## D7 — Fonts: local cache, loaded before the first frame

Fonts come from the Google Fonts CSS2 API once (OFL licences) and are kept in `engine/.cache/fonts/`. The page
loads them through `/__engine/fonts`, and every face is registered with `FontFace` under a readiness wait. A
render therefore never fetches from the network after the first run. Without a cache and without internet, the
render fails with a readable message, instead of silently falling back to a different font.

## D8 — Comparison Lab thresholds

The old renderer writes full-range BT.601 (yuvj420p). Ours writes BT.709 TV range. Both are converted to the
same RGB before comparing (`engine/lab/ssim.mjs`, FFmpeg `ssim` and `psnr`). A scene passes when its mean SSIM
is ≥ 0.985, its lowest frame SSIM is ≥ 0.97, and its mean PSNR is ≥ 40 dB (`engine/lab/thresholds.mjs`).

Calibration (2026-12-10, `node engine/lab/compare-studio.mjs jobs/demo`, 8 scenes, 1796 frames):

| Engine state | scene SSIM mean | lowest frame SSIM | scene PSNR mean |
|---|---|---|---|
| Correct (only the two encodes differ) | 0.9930–0.9957 | 0.9896 | 46.2–48.4 dB |
| One real layout defect (padding counted outside boxes, EXP-LAY-02) | 0.9208–0.9873 | 0.8943 | 19.2–32.8 dB |

The thresholds sit about halfway between the two rows. With them, the defect fails in all 8 scenes, while the
correct render passes with margin. PSNR is the sharpest signal: a small, local defect (the `cta` scene, SSIM 0.987)
still loses 15 dB.

## D9 — Failure and cancel contract

Kept from `specs/core-render.md`:
- The first page error, `abort()`, failed picture or timed-out wait stops all workers.
- FFmpeg is killed and the partial file (`.<name>.part.mp4`) is deleted.
- The error names the video, the frame and the cause.
- `AbortSignal` cancels with `RenderCancelled`.
- A load-time error in the video code is reported as such, rather than as "video not found".

One exception does not stop the render: **the browser returns no picture**. This was seen a few times in long runs
of several renders in a row (once in the final run: frame 1 of a demo render, fixed by one restart; the video then
passed), never in 5 isolated repeats; the cause is not known yet. Chrome reported a drawn frame
without returning its picture, and a later `Page.captureScreenshot` did not finish either. The worker then closes its browser, starts a fresh one and draws the
same frame again, at most twice per frame. Each restart is listed in the result (`restarts`), so it stays visible.
Pictures are never guessed: a picture is reused only when Chrome says nothing changed since the tab's own last drawn
frame (every drawn frame returns its picture, `browser.mjs` `capture`).
