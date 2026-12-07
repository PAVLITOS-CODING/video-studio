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
```
Remotion is loaded from `video-projects/remotion-studio/node_modules` (no separate install).
