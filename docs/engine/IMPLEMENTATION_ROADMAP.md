# Implementation roadmap

Order follows the brief (§19). Each milestone ends with a git tag and updated docs. Nothing is called
done without the test evidence named in its exit criteria.

| # | Milestone | Exit criteria | Status |
|---|---|---|---|
| M0 | Audit, checkpoint, baseline | Tag `baseline-pre-engine-2026-12-07`; `EXISTING_APPLICATION_AUDIT.md`; baseline build timed | **Done 2026-12-07** |
| M1 | Craft Anything hands-on | Verified download, `doctor`/`commands` output, project-scoped MCP, 2 smoke tests, keep/drop verdict | **Done 2026-12-07** (kept as dev tool) |
| M2 | Remotion study (A–G) + experiment harness | `research/remotion/` fixtures; a "Remotion reference renderer" script that renders fixtures and stores frames + ffprobe + timings; every P0 row "Analyzed" with a spec | **Done 2026-12-07** for P0 (follow-up experiments listed in each spec) |
| M3 | Parity matrix complete for the agreed scope | All in-scope rows have specs and acceptance tests | **Done 2026-12-07**: 41/41 rows Analyzed (DX-02, GFX-03 docs-only), ecosystem table, licence reading; evidence `manifest-m3.json`, specs `transitions.md`, `studio-dx.md`; open points listed per spec |
| M4 | Architecture by experiment | `ENGINE_ARCHITECTURE.md`, `TECHNICAL_DECISIONS.md` backed by spikes: capture method (CDP screenshot vs. canvas readback vs. WebCodecs), browser driver (Playwright vs. puppeteer-core vs. raw CDP), bundler (esbuild/Vite/Rspack), encoder (x264 vs. h264_qsv), concurrency model | **Done 2026-12-10**: BeginFrame + JPEG capture, raw CDP, esbuild, x264 one pass to BT.709 TV, one browser process per worker, CPU raster + SwiftShader WebGL (D1–D9; spikes in `engine/spikes/results/`) |
| M5 | Proof of concept | Our engine renders `StudioVideo` scenes through a compatibility layer; Comparison Lab reports SSIM/PSNR vs. Remotion for every scene | **Done 2026-12-10**: `engine/lab/compare-studio.mjs`; all 19 scene types pass on 3 jobs (FEATURE_PARITY_MATRIX.md → Comparison Lab) |
| M6 | Core engine | All P0 rows Verified; `pipeline.mjs` can switch renderer (`renderer: "remotion" | "native"`) | **Done 2026-12-10**: 24/24 P0 Verified (`verify-p0.mjs`, `engine/test/`); `VS_RENDERER=native` / `{ renderer: "native" }` for preview, build, editor picture; native demo build passes the lab. Remotion stays default. Linux: same code, not run on Linux yet |
| M7 | Advanced features | P1 rows: transitions, alpha output, audio in compositions, cancellation, queue, chunked/resumable renders, 4K | — |
| M8 | Studio / visual editor | Preview, scrub, frame step, timeline, props inspector, render dialog inside our UI (own design) | — |
| M9 | Claude-first SDK | JSON schema + TS types, capability registry, structured errors, frame inspection CLI, optional MCP server, sandboxed code compositions | — |
| M10 | Benchmarks + regression suite | Basic / intermediate / advanced / stress tests on both renderers; `BENCHMARK_RESULTS.md` from real runs | — |
| M11 | Migration | Default renderer switched after parity tests pass; rollback = config flag + tag | — |
| M12 | Remotion removal | Only after M11 holds; dependency audit + clean install proves no runtime dependency | — |

Generative clips (fal.ai) are a separate subsystem: the engine composites clips it is given and never
calls a paid API itself. Any paid generation needs a cost estimate and the user's approval first.
