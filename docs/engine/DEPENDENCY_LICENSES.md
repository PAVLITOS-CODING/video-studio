# Dependency licences — independent engine

**Rule:** the engine may only depend on free, open-source components. Remotion is not one of them: no `remotion` or `@remotion/*` package may be imported by `engine/`. CI enforces this with a grep on `engine/` from M5 on.

**Licences checked 2026-12-07 (M4)**, from each package's `package.json` or its shipped LICENSE file.

## Runtime of the engine

| Component | Version seen | Licence | Role | Notes |
|---|---|---|---|---|
| Node.js | 24.22.3 | MIT | Host runtime | The built-in `WebSocket` drives CDP, so no browser-driver library is needed |
| Chrome Headless Shell (Chromium) | binary in `node_modules/.remotion/…` (downloaded earlier by Remotion's `ensureBrowser`) | BSD-3-Clause (Chromium), plus bundled third-party notices | Renders frames | Google's binary, not Remotion code. From M5 the engine fetches it itself from the public *Chrome for Testing* channel with a checksum, so it does not depend on Remotion's download |
| React / react-dom | 19.3.1 | MIT | Component model for scenes | Same as today |
| esbuild | 0.28.1 | MIT | Bundles a project into one script | Replaces webpack and `@remotion/bundler` |
| FFmpeg / ffprobe | 9.0.2 (gyan.dev "full" build) | **GPL-3.0** (`--enable-gpl --enable-version3`, includes libx264) | Encoding, decoding, audio mix | Fine for local use. **If the studio is ever distributed with FFmpeg bundled, GPL obligations apply** (source offer, licence text). An LGPL build without x264 (using `h264_qsv` or OpenH264) is the alternative. Decision recorded in TECHNICAL_DECISIONS TD-08 |

## Development only (never shipped in the engine)

| Component | Licence | Role |
|---|---|---|
| Remotion 4.0.540 (`remotion`, `@remotion/*`) | Remotion licence (source-available, free for individuals and teams of ≤ 3) | Reference renderer for the Comparison Lab only, under `research/` and the existing app until migration (M14) |
| Craft Anything 0.6.1 | MIT / Apache-2.0 | Studio behaviour inventory, second-opinion pixel comparison |
| TypeScript | Apache-2.0 | Type checking |

## Not adopted (and why)

| Candidate | Reason |
|---|---|
| Playwright, puppeteer-core | Not needed: raw CDP over Node's WebSocket gives everything the spikes needed, including `HeadlessExperimental.beginFrame`, which these libraries don't expose. Avoids a dependency and a download |
| webpack / Rspack | esbuild bundles the spike app in milliseconds (see BENCHMARK_RESULTS) |
| Any paid encoder or cloud renderer | Forbidden by the brief |
