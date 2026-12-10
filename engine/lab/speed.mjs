// Per-frame timing of the two halves of a frame (page work, capture) on the studio demo. D6 in TECHNICAL_DECISIONS.md.
// Usage: node engine/lab/speed.mjs [pumpMs=200] [gl=software]   (needs jobs/demo and jobs/demo/work/lab/public from compare-studio)
import path from "node:path";
import { bundle } from "../node/bundle.mjs"; import { startServer } from "../node/server.mjs"; import { launch, openTab } from "../node/browser.mjs";
const t = await import("../../studio/lib/timeline.mjs"); const { loadJob } = await import("../../studio/lib/pipeline.mjs");
const { video } = loadJob("jobs/demo"); const est = {};
for (const s of video.scenes) if (s.narration) est[s.id] = t.estimateSeconds(s.narration, video.speed);
const props = t.buildProps(video, est, { jobDir: "jobs/demo" });
const b = await bundle(path.resolve("engine/adapters/studio-entry.tsx"));
const server = await startServer({ bundleDir: b.dir, publicDir: path.resolve("jobs/demo/work/lab/public") });
const c = await launch({ width: 1920, height: 1080, gl: process.argv[3] ?? "software" }); const tab = await openTab(c, { width: 1920, height: 1080 });
await tab.goto(server.url + "/index.html");
await tab.eval(`__engine.mount("StudioVideo", ${JSON.stringify(props)})`, { pumpMs: 50 });
const pump = +(process.argv[2] ?? 200);
for (const start of [200, 950, 1250]) {
  let te = 0, tc = 0; const n = 15;
  for (let f = start; f < start + n; f++) { const a = performance.now(); await tab.eval(`__engine.frame(${f})`, { pumpMs: pump }); const m = performance.now(); await tab.capture({ format: "jpeg", quality: 90, optimizeForSpeed: true }); tc += performance.now() - m; te += m - a; }
  console.log(`pump ${pump} frames ${start}+: frame() ${(te / n).toFixed(0)} ms, capture ${(tc / n).toFixed(0)} ms`);
}
console.log("open waits:", await tab.eval("__engine.openWaits()"));
await c.close(); await server.close(); b.cleanup(); process.exit(0);
