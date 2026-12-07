# research/remotion — study side of the clean room

Everything here describes **Remotion's observable behaviour**. It is input for writing specs and tests, never code
to copy into `engine/`. Rules: `docs/engine/REMOTION_REVERSE_ENGINEERING.md` → Clean-room protocol.

| Path | What | In git |
|---|---|---|
| `fixtures/` | Original test compositions using only Remotion's public API (`Timing`, `Visual`, `Media`, `Three`, `Meta` in `Root.tsx`). Frame numbers are drawn as barcodes (`FrameCode.tsx`) so timing is read from pixels | yes |
| `fixtures/public/` | Generated media (counter videos, test card) | no (regenerate) |
| `probes/probe-math.mjs` | Calls `interpolate`, `interpolateColors`, `Easing`, `spring`, `measureSpring`, `random` in Node → `golden/math-<ver>.json` | yes |
| `probes/make-media.mjs` | Makes `fixtures/public/*` with FFmpeg (no downloads) | yes |
| `probes/render-reference.mjs` | Renders every fixture with Remotion's Node API; frames, mp4, timings, ffprobe, decoded barcodes, determinism checks | yes |
| `probes/render-behaviour.mjs` | M3 behaviour experiments (timing2, transitions, audio, alpha, media2, fail, cancel, codecs, progress, perf) → `reference/4.0.540/manifest-m3.json` (results are merged per experiment) | yes |
| `fixtures/Probe.tsx`, `Timing2.tsx`, `Transitions.tsx`, `AudioAlpha.tsx`, `Fail.tsx` | M3 fixtures; `Probe` logs `PROBE|fx|label|abs|local|dur|w|h|extra` to the browser console | yes |
| `probes/decode.mjs`, `layout.mjs` | Barcode readers (keep `layout.mjs` in sync with `FrameCode.tsx` / `Media.tsx`) | yes |
| `golden/math-4.0.540.json` | ~6,800 golden input→output samples (test vectors for our engine) | yes |
| `reference/4.0.540/manifest.json` | Results of the reference render (hashes, decoded tables, timings, ffprobe) | yes |
| `reference/4.0.540/*/frames`, `*.mp4`, `*.png` | Rendered media | no |
| `specs/` | Behaviour specs per area + docs notes | yes |

## Reproduce
```powershell
node research/remotion/probes/probe-math.mjs
node research/remotion/probes/make-media.mjs
node research/remotion/probes/render-reference.mjs            # all fixtures, concurrency 4 (~45 s warm)
node research/remotion/probes/render-reference.mjs --only FxTiming --concurrency 2
node research/remotion/probes/render-behaviour.mjs                # all M3 experiments (~2 min; perf adds ~1 min)
node research/remotion/probes/render-behaviour.mjs --only audio,alpha
```
Remotion is loaded from `video-projects/remotion-studio/node_modules` (no separate install).
