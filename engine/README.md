# Render engine (our own, clean room)

It draws the studio's story videos frame by frame in headless Chrome and encodes them with FFmpeg. Design and the measurements
behind it: `docs/engine/ENGINE_ARCHITECTURE.md`, `docs/engine/TECHNICAL_DECISIONS.md`. Parity status: `docs/engine/FEATURE_PARITY_MATRIX.md`.

## Use it from the studio

```
VS_RENDERER=native node studio/cli.mjs preview jobs/<id>
VS_RENDERER=native node studio/cli.mjs build jobs/<id>
```

Or from code, pass `{ renderer: "native" }` as the third argument of `preview`, `build` or `renderEditorPicture` in
`studio/lib/pipeline.mjs`. The default stays `"remotion"`.

## Needs

- Chrome Headless Shell: `node studio/cli.mjs motion-setup` (once, Windows and Linux), or `VS_CHROME=<path>`.
- FFmpeg and ffprobe on `PATH`.
- esbuild, React and three.js from `video-projects/remotion-studio/node_modules` (`npm install` there).
- Internet on the first render only, to cache Google Fonts in `engine/.cache/fonts/`.

## Checks

| Command | What it proves |
|---|---|
| `node --test engine/test/` | Animation maths matches the golden data |
| `node engine/lab/verify-p0.mjs` | All P0 behaviours on the study fixtures (report: `engine/lab/reports/p0-fixtures.json`) |
| `node engine/lab/compare-studio.mjs jobs/<id>` | Every scene of a story video vs. the old renderer, SSIM/PSNR per scene (`jobs/<id>/work/lab/report.md`) |
| `node engine/lab/speed.mjs` | Time per frame (page work vs. capture) |
| `node engine/spikes/spike-*.mjs` | The M4 measurements (`engine/spikes/results/`) |

`engine/adapters/legacy/` is an internal migration adapter. It lets our existing scene code run unchanged and is not a public API.
