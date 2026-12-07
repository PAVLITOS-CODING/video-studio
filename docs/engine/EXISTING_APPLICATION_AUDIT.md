# Existing application audit

Date: 2026-12-07. Branch `ai-engine`, HEAD `0e6ecdd`.
Checkpoint: annotated tag **`baseline-pre-engine-2026-12-07`** (rollback point for the whole engine project).

## Architecture as it really is

```
user brief ──► Claude (claude -p, studio/lib/brain.mjs) ──► jobs/<id>/video.json
video.json ──► validate.mjs ──► Kokoro TTS (studio/py/tts.py) ──► timeline.mjs (props)
           ──► asset prep: animate.mjs / logos3d.mjs / product.mjs (Python: OpenCV, ISNet, Real-ESRGAN)
           ──► FFmpeg audio mix (voice + music, sidechain, loudnorm)
           ──► Remotion: bundle → selectComposition → renderMedia (silent h264, jpeg frames)
           ──► optional xFlow "finish" ──► FFmpeg mux + bt709 range conversion ──► output/*.mp4 + .srt + .jpg
```

| Layer | Files | Depends on Remotion? |
|---|---|---|
| CLI | `studio/cli.mjs` (validate, preview, build, animate, finish) | indirectly (preview/build) |
| Web UI | `studio/ui/server.mjs` (+ `public/`), API `/api/status`, `/api/drafts`, `/api/jobs`, `/api/animate` | indirectly |
| Script schema | `studio/lib/validate.mjs`, `studio/AUTHORING.md` (25 scene/option types: title, bullets, stat, steps, compare, quote, image, clip, section, cta, animate, logos3d, product, checklist, countdown, graph, notifications, toggles, word…) | no |
| Timeline | `studio/lib/timeline.mjs` (frames, durations, SRT) | no (produces Remotion props) |
| Render | `studio/lib/pipeline.mjs` (`bundleJob`, `preview`, `build`, `renderEditorPicture`) | **yes, directly**: `@remotion/bundler`, `@remotion/renderer` |
| Scene look | `video-projects/remotion-studio/src/studio/*.tsx` (StudioVideo, blocks, effects, ui, theme, Product3D, Logos3D) | **yes**: `remotion`, `@remotion/google-fonts` |
| Legacy videos | `src/explainer*`, `src/social`, `src/linktube`, `src/plantaki` | **yes** (+ `@remotion/transitions`) |
| Audio | FFmpeg in `pipeline.mjs` + `studio/py/voice_track.py` | no (Remotion renders muted) |
| Vision | `studio/py/*` (OpenCV, ISNet ONNX, Real-ESRGAN ONNX) | no |
| Editor | xFlow / Concat 0.2.13 (`studio/lib/editor.mjs`, `xflow.mjs`, `finish.mjs`) | no |
| HyperFrames | `video-projects/hyperframes-studio` (hyperframes 0.9.5 via npx, Apache-2.0), Kokoro model cache path | no; not on the production path |

Remotion-dependent features: storyboard preview, final render, the "editable picture" render for xFlow,
every scene type's look, Remotion Studio (`npm run dev`) for manual preview. Everything else is independent.
Full API inventory: `REMOTION_REVERSE_ENGINEERING.md` → "API surface our app actually uses".

## Installed versions

| Tool | Version |
|---|---|
| Node / npm | 24.22.3 / 11.19.1 |
| Remotion (all packages) | 4.0.540 (npm latest 4.0.549) |
| React / three / TypeScript | 19.3.1 / 0.187.0 / 5.9.3 |
| FFmpeg | 9.0.2 full_build (gyan.dev) |
| HyperFrames | 0.9.5 pinned in scripts (npm latest 0.10.18) |
| Python | 3.12 (venvs for TTS / vision) |

## Hardware checks on this PC

| Check | Result |
|---|---|
| CPU / RAM / GPU | i5-10400 (6C/12T), 16 GB, Intel UHD 630, no NVIDIA (from brief) |
| Render concurrency used today | 4 (`env.mjs`: `max(2, min(6, floor(cpus/3)))`; no `tools/hardware-profile.json`) |
| Intel Quick Sync H.264 (`h264_qsv`) | **Works.** 300 frames 1080p30 test pattern encoded in 2.3 s wall time |
| libx264 CRF16 medium, same input | 3.6 s wall time |
| FFmpeg hwaccels listed | qsv, d3d11va, dxva2, d3d12va, opencl, vulkan (cuda/amf/nvenc listed but no hardware) |

## Baseline tests (before any engine change)

There is **no automated test suite** in the repo (`tests/` holds only a HyperFrames sample). Baseline = the checks
CLAUDE.md prescribes, run on a copy of `studio/examples/demo` in `jobs/baseline-demo`:

| Test | Result | Time |
|---|---|---|
| `npx tsc --noEmit` (remotion-studio) | pass | 6.4 s |
| `node studio/cli.mjs validate jobs/baseline-demo` | pass, 8 scenes, 1 warning (demo's `dashboard.png` missing → placeholder, expected) | <1 s |
| `node studio/cli.mjs preview jobs/baseline-demo` | pass, 8 PNG stills | 14 s |
| `node studio/cli.mjs build jobs/baseline-demo` (Kokoro voice + FFmpeg mix + Remotion render + mux, cold) | pass | **99 s** |
| Output probe | h264 1920×1080 yuv420p 30 fps, 1667 frames, AAC, 55.57 s, 16.2 MB | — |

This build is the first reference for the Benchmark Lab (render time, size, frames, duration).

## Observations relevant to the engine

- The production composition uses a **small** Remotion subset (≈20 APIs). A compatibility layer for this
  subset would let `src/studio/*.tsx` run on our engine almost unchanged.
- Remotion renders video only; audio is already ours (FFmpeg). Captions are SRT from `timeline.mjs`.
- `@remotion/google-fonts` loads fonts from Google at render time → a network dependency; our engine should
  ship fonts locally (Inter, Noto Sans/Serif are OFL).
- The final file is re-encoded once more by FFmpeg (range conversion). A custom engine can encode once.
- Three.js scenes rely on `delayRender` until WebGL is ready: the engine needs an equivalent "frame ready" barrier.
