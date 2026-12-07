# Remotion public-docs study notes (clean room, study side)

Collected 2026-12-07 from remotion.dev/docs pages only (no GitHub source, no node_modules, no package files).
Paraphrased; no code copied. "Not documented" = the page read does not state it. Docs describe late v4 and some v5
defaults; our installed version is 4.0.540.

## interpolate — https://www.remotion.dev/docs/interpolate
- (input, inputRange, outputRange, options?). Output range: numbers; CSS-like strings for scale/translate/rotate/transform-origin;
  discrete strings (4.0.509+); booleans (4.0.530+); numeric tuples (4.0.473+, equal length).
- Options: `extrapolateLeft/Right` default extend (extend | clamp | identity | wrap; since 4.0.539 wrap repeats the whole input
  range for >2 keyframes); `easing` default linear, one function or an array with one per segment (length = points − 1);
  `output` (4.0.490+) linear | perceptual-scale; `outputType` (4.0.526+) forces CSS value kind; `posterize` (4.0.470+) quantises input.
- Ranges same length, ≥1 entry; 1-entry range returns its output (4.0.469+). Discrete strings/booleans need `Easing.step1`.
- Not documented: monotonic requirement, NaN/Infinity handling, error messages, easing during extrapolation, which segment extrapolates.

## interpolateColors — https://www.remotion.dev/docs/interpolate-colors
- (input, inputRange, colors, options?); options `easing` (4.0.475+), `posterize`.
- Formats: named, hex, rgb(a), hsl(a), oklch / oklab / lab / lch / hwb (4.0.439+), grad/turn hue units (4.0.539).
- Always returns `rgba(r, g, b, a)`; alpha interpolated. Not documented: outside-range behaviour, errors.

## Easing — https://www.remotion.dev/docs/easing
- linear, quad, cubic, poly(n), sin, circle, exp, ease, bounce, back(s), elastic(bounciness=1), bezier(x1,y1,x2,y2) (CSS
  equivalent), step0, step1, in, out, inOut.
- `Easing.spring(config?)`: normalised spring (as if 30 frames), config damping 10 / mass 1 / stiffness 100 /
  overshootClamping false, `durationRestThreshold`, `allowTail`.
- Not documented: formulas beyond polynomials, behaviour outside 0..1, back() default.

## spring / measureSpring — https://www.remotion.dev/docs/spring, /measure-spring
- spring({ frame, fps, from=0, to=1, reverse=false, delay, durationInFrames, durationRestThreshold, config{ mass 1, damping 10,
  stiffness 100, overshootClamping false } }). Order: stretch to durationInFrames → reverse → delay. Physics-based (credits Reanimated 2).
- measureSpring({ fps, config?, threshold=0.005 }) → frame count (from/to deprecated). Errors not documented.

## random — https://www.remotion.dev/docs/random
- seed number | string | null → [0,1); same seed same value; null = non-deterministic; no argument throws.

## Hooks, Composition — /use-current-frame, /use-video-config, /composition, /calculate-metadata, /register-root, /get-input-props
- useCurrentFrame: frame relative to the nearest time-shifting parent.
- useVideoConfig: width/height (Composition or nearest Sequence that sets them), fps, durationInFrames (nearest Sequence
  with finite duration, else composition), id, defaultProps, props, defaultCodec, defaultOutName, defaultVideoImageFormat,
  defaultPixelFormat, defaultProResProfile, defaultSampleRate.
- `<Composition>`: id (letters, numbers, hyphens; unique), fps, durationInFrames, width, height, component | lazyComponent
  (exactly one), defaultProps (JSON-serialisable + Date/Map/Set/staticFile), calculateMetadata, schema (Zod). `<Folder>`.
- calculateMetadata({ defaultProps, props, abortSignal, compositionId, isRendering }) → any of durationInFrames, fps,
  width, height, props, default* fields; may be async within the timeout; runs once per render inside selectComposition.
- registerRoot once; getInputProps returns CLI/Node input props (empty object in Player and some contexts).

## Sequence / Freeze / Series / Loop — /sequence, /freeze, /series, /loop, /player/premounting
- Sequence: from (0), durationInFrames (Infinity), trimBefore (4.0.482+), loop (4.0.530+), playbackRate (4.0.528+,
  multiplies when nested), freeze (4.0.476+), layout "absolute-fill" (default) | "none", width/height (4.0.80+, override
  useVideoConfig), name, showInTimeline, hidden, crop* (4.0.500+), premountFor/postmountFor (Studio/Player only, no effect
  during render; Studio default 2 s), styleWhilePremounted. Child frame = (parent − from + trimBefore) × playbackRate;
  nesting cumulative. Not documented: clipping by parent, negative from, validation.
- Freeze(frame, active bool|fn): children see the frozen frame; videos paused, audio muted. `<Sequence freeze>` preferred.
- Series.Sequence: durationInFrames (only last may be Infinity), offset (negative overlaps), trimBefore, playbackRate,
  freeze, layout default absolute-fill.
- Loop: durationInFrames, times (Infinity), layout, name, playbackRate; `Loop.useLoop()` → { durationInFrames, iteration }.

## AbsoluteFill — /absolute-fill
- div: absolute, inset 0, width/height 100%, display flex, column. Inline style beats className.

## Img, staticFile — /img, /staticfile
- Img waits for load each frame; maxRetries 2 with backoff 1 s/2 s/4 s; onError after retries; without handler → cancelRender.
  Props: pauseWhenLoading, delayRenderTimeoutInMilliseconds, delayRenderRetries, crossOrigin, effects (canvas mode).
- staticFile(name) → `/static-<hash>/name`, encodeURIComponent since v4 (`#` → `%23`); public/ next to package.json.

## OffthreadVideo vs Video vs Html5Video — /offthreadvideo, /video-tags, /timeout
- Render: exact frame extracted outside the browser (FFmpeg/Rust compositor), shown as `<img>`; BMP frames, PNG with `transparent`.
  Preview: `<video>`.
- Props: src, trimBefore (4.0.319+; startFrom deprecated), trimAfter → durationInFrames (4.0.530+), playbackRate (no reverse),
  preservePitch, toneFrequency, volume (number | fn), loopVolumeCurveBehavior, muted, transparent, toneMapped, onError,
  audioStreamIndex, delayRender options. No loop: last frame stays at the end.
- Source codecs: H.264, H.265, VP8, VP9, AV1, ProRes. Whole file downloaded before reading (timeouts on large files).
- Not documented: mapping when source fps ≠ composition fps (→ our EXP-MEDIA-01 measured it).
- `@remotion/media` `<Video>` (Mediabunny + WebCodecs) recommended for new work; Html5Video not frame-accurate.

## delayRender / continueRender / cancelRender — /delay-render, /continue-render, /cancel-render, /timeout
- delayRender(label?, { timeoutInMilliseconds, retries=0 }) → handle; default timeout 30 000 ms; timeout fails the render
  with the label; retries reopen the tab. Call inside components; keep handle in state. `useDelayRender()` preferred.
- cancelRender(error|string): aborts without retries; throws.

## @remotion/google-fonts — /google-fonts/load-font
- loadFont(style?, { weights, subsets, document, ignoreTooManyRequestsWarning }) → { fontFamily, fonts, unicodeRanges,
  waitUntilDone() }. Blocks rendering until loaded. Fonts come from Google's CDN (network at render time).

## bundle — /bundle
- bundle({ entryPoint (abs), onProgress 0–100, webpackOverride, rspack (4.0.426+), rspackOverride, bundlerOverride, outDir
  (temp; caller cleans), enableCaching, publicPath, rootDir, publicDir, ignoreRegisterRootWarning, … }) → output dir path
  usable as serveUrl. Re-bundle only on code change.

## Renderer — /renderer/ensure-browser, /renderer/select-composition, /renderer/render-still, /renderer/render-media,
/config, /encoding, /parallel-encoding, /shared-memory-capture, /chromium-flags, /gl-options, /gpu, /transparent-videos
- ensureBrowser: Chrome Headless Shell (default) or Chrome for Testing; stored under `node_modules/.remotion/`.
- selectComposition: runs root + calculateMetadata; options include timeoutInMilliseconds (30 000), chromiumOptions,
  offthreadVideoCacheSizeInBytes, offthreadVideoThreads (2), mediaCacheSizeInBytes, cancelSignal (4.0.547+).
- renderStill: frame (negative counts from end), imageFormat png | jpeg | webp | pdf, jpegQuality, scale, overwrite.
- renderMedia: codecs h264, h265, vp8, vp9, av1, prores, h264-mkv, h264-ts, gif, mp3, wav, aac. CRF ranges/defaults:
  h264 1–51/18, h265 0–51/23, vp8 4–63/9, vp9 0–63/28, av1 0–63/30. imageFormat jpeg (default) | png | none; pixelFormat
  yuv420p … yuva444p10le; colorSpace default | bt601 | bt709 | bt2020-ncl ("default" → bt709 in v5); x264Preset;
  hardwareAcceleration disable | if-possible | required (**H.264/H.265 on Windows only with NVIDIA**); audio options;
  concurrency (default half the threads, max 8); onProgress { progress, renderedFrames, encodedFrames, renderedDoneIn,
  encodedDoneIn, stitchStage }; frameRange; everyNthFrame; cancelSignal (makeCancelSignal); returns slowestFrames.
- Pipeline: Chromium renders each frame, FFmpeg encodes; parallel encoding on by default (4.0.534+).
  **Shared-memory capture is not supported on Windows** → JPEG/PNG screenshots on this PC.
- gl: angle, egl, swiftshader, swangle, vulkan, angle-egl; v4 local default null (Chrome decides); angle recommended for WebGL.

## Licence — /license, /license/faq, /terms
- Source-available. Free for individuals, ≤3 people, non-profits, evaluation. Company licence otherwise.
- Prohibited: copying/modifying the code to sell a derivative; **reverse-engineering parts not provided as source**.
- Terms do not explicitly address clean-room reimplementation. The page read is the v5 terms; the binding v4 terms are at
  https://www.remotion.dev/docs/terms-4-0 (**to read before M4**).
