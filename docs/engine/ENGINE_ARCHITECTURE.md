# Engine architecture

Status: M4–M6 (2026-12-09/10). Every choice below is backed by a measured spike; the numbers and the
alternatives that lost are in `TECHNICAL_DECISIONS.md`. Clean-room rules: `REMOTION_REVERSE_ENGINEERING.md`.

## What the engine does

A video is React code whose every pixel is a pure function of the frame number. The engine bundles that code,
opens it in headless Chrome, asks the page for frame *n*, waits until everything that loads has loaded, captures
the picture and hands it to FFmpeg — for every frame, in parallel, in order.

```
               Node (host)                                              Chrome Headless Shell (one per worker)
 ┌──────────────────────────────────────────────┐            ┌──────────────────────────────────────────────┐
 │ render.mjs   renderVideo / renderStills /     │  DevTools  │ index.html + bundle.js                       │
 │              renderFrames / selectVideo       │  protocol  │  core/host.tsx   window.__engine             │
 │   ├─ bundle.mjs   esbuild → bundle.js         │◄──────────►│     select(id, props) → size/fps/length      │
 │   ├─ server.mjs   127.0.0.1:<free port>       │  (raw CDP, │     mount(id, props)                         │
 │   │    /index.html /bundle.js                 │  browser.  │     frame(n) → resolves when n is ready      │
 │   │    /public/*        (job assets)          │  mjs)      │  core/clock.tsx  useFrame, Segment, Hold…    │
 │   │    /__engine/video  (decoded frames) ◄────┼── video.mjs│  core/media.tsx  Picture, Footage, fonts     │
 │   │    /__engine/fonts  (local font cache) ◄──┼── fonts.mjs│  core/ready.ts   wait / resume / abort        │
 │   ├─ browser.mjs  launch, BeginFrame capture  │            │  core/math.ts    tween, Ease, springValue…    │
 │   └─ encode.mjs   FFmpeg: JPEG pipe → H.264   │            └──────────────────────────────────────────────┘
 └──────────────────────────────────────────────┘
```

## Folders

| Path | What | Runs in |
|---|---|---|
| `engine/core/` | The engine's own API (own names): clock and timing, media, readiness barrier, maths, page host | page (bundled) |
| `engine/node/` | Host: browser driver, bundler, server, video decoding, fonts, encoder, render orchestration | Node |
| `engine/adapters/legacy/` | **Internal migration adapter**: maps the old import names used by our existing scene code onto `engine/core`. Not a public API | page |
| `engine/adapters/*-entry.*` | Entry files that register videos (`StudioVideo`, the study fixtures) | page |
| `engine/lab/` | Comparison Lab (`compare-studio.mjs`), P0 fixture verification (`verify-p0.mjs`), SSIM/PSNR, thresholds | Node |
| `engine/test/` | Unit tests (`node --test "engine/test/*.test.mjs"`) | Node |
| `engine/spikes/` | M4 experiments and their results (`results/*.json`) | Node |
| `engine/.cache/` | Font cache (git-ignored) | — |

## Frame lifecycle

1. **Bundle** (`bundle.mjs`): esbuild bundles `core/host.tsx` + an entry that calls `registerVideos([...])`.
   Imports of the old library's module names are pointed at `adapters/legacy` by an esbuild plugin; React and
   three.js resolve from the scene project's `node_modules`. ≈0.3 s for StudioVideo.
2. **Serve** (`server.mjs`): one HTTP server per render on 127.0.0.1 with a free port.
3. **Select**: a short-lived worker evaluates `__engine.select(id, props)`: default props merged with the input
   props, then the video's `metadata()` (may be async) decides size, fps, length (CORE-01/02/04).
4. **Workers**: `concurrency` browser **processes**, each with one tab created with BeginFrame control at the
   video's size. Each mounts the video (`__engine.mount`).
5. **Frame n** (`core/host.tsx`): `flushSync` render of frame n → one macrotask for effects → wait until every
   `wait()` is resumed (pictures, footage frames, fonts, 3D scenes) → `document.fonts.ready` → resolve.
   Failures (uncaught error, `abort()`, a wait past its timeout) reject with the cause and the frame number.
6. **Capture** (`browser.mjs`): `HeadlessExperimental.beginFrame` with a JPEG screenshot: the page draws exactly
   once, the picture comes back in the same call. Every frame a tab draws returns its picture in the tab's format,
   including the frames pumped while a page waits for something to load. When Chrome reports that nothing changed,
   that last picture is exactly what is on screen and is used.
7. **Encode** (`encode.mjs`): a re-ordering buffer writes JPEGs to FFmpeg strictly in frame order (`image2pipe`);
   one pass produces H.264 in BT.709 TV range, tagged. The output is written to a `.part` file and renamed at the end.
8. **Clean-up**: any failure or `AbortSignal` stops all workers, kills FFmpeg, deletes the partial file
   (CORE-05 / REND-06 contract).

## Timing model (`core/clock.tsx`)

`useFrame()` is the frame as seen from the nearest time container; `useVideo()` gives size, fps and the length of
the innermost time window. Containers: `Segment` (from, durationInFrames, skip, rate, freezeAt, width, height,
layout), `Hold` (freeze), `Repeat` (loop, `useRepeat()`), `Chain` / `Chain.Item` (back to back with offsets).
Rules (from `research/remotion/specs/timing.md`, verified in `engine/lab/reports/p0-fixtures.json`):
mounted iff `0 ≤ parentFrame − from < duration / rate`; local = `(parentFrame − from) × rate + skip` (no rounding);
the window seen inside = `min(duration, parentWindow − from)`; size overrides come from the nearest Segment.

## Media

- **Picture**: an `<img>` whose load and decode hold the frame; retries 1 s, 2 s, then fails the render naming the URL.
- **Footage** (frame-exact video): never a browser `<video>` (not frame-exact under load, EXP-MEDIA-02). The page
  asks `/__engine/video?src=…&n=…&fps=…`; `video.mjs` decodes the source once with FFmpeg into numbered pictures
  and serves frame `floor(n / fps × srcFps)` clamped to the last frame.
- **Fonts**: `loadFamily(family, { weights, subsets })` loads every face before the first capture. Faces come from
  `engine/.cache/fonts` (downloaded once from Google Fonts, OFL), so renders never depend on the network.
- **Files**: `asset(name)` → `/public/<name>` with every path segment URL-encoded (spaces, `#`, Greek).

## Platforms

Windows and Linux x86_64 use the same code; platform branches are limited to the Chrome executable name
(`browser.mjs: SHELL`) and Linux-only launch flags (`--no-sandbox`, `--disable-dev-shm-usage` for containers).
Chrome Headless Shell comes from the studio's pinned Playwright download (`node studio/cli.mjs motion-setup`,
`tools/motion/chromium.lock.json`, or `tools/motion/browsers/local-lock.json` on a platform the lock does not list yet)
or `$VS_CHROME`. FFmpeg/ffprobe from `PATH`. By default, pages are drawn by the CPU and WebGL runs on SwiftShader
(`gl: "software"`), so a GPU-less server and this PC draw the same pixels (D6).

## Using the engine

```js
import { renderVideo, renderStills, selectVideo } from "./engine/node/index.mjs";
await renderVideo({ entry: "engine/adapters/studio-entry.tsx", publicDir, id: "StudioVideo", props, output: "out.mp4",
  concurrency: 4, onProgress: (p) => console.log(p.stage, p.progress), signal });
```

`studio/lib/pipeline.mjs` chooses the renderer with `renderer: "remotion" | "native"` (option, or `VS_RENDERER`);
Remotion stays the default until the server switches.
