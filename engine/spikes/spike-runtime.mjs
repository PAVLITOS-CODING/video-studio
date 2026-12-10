// M4 spike C: bundler (esbuild) + our own React frame runtime, captured with beginFrame.
// Usage: node engine/spikes/spike-runtime.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { launch, openPage } from "./cdp.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const NM = path.join(ROOT, "video-projects/remotion-studio/node_modules"); // only esbuild, react, react-dom are used from here
const esbuild = createRequire(path.join(NM, "x.js"))("esbuild");
const APP = path.join(import.meta.dirname, "react-app");
const BF_ARGS = ["--deterministic-mode", "--enable-begin-frame-control", "--disable-new-content-rendering-timeout", "--run-all-compositor-stages-before-draw", "--disable-threaded-animation", "--disable-threaded-scrolling", "--disable-checker-imaging"];
const res = { bundle: [], render: {} };

for (const minify of [false, false, true]) {
  const t0 = performance.now();
  const r = await esbuild.build({ entryPoints: [path.join(APP, "entry.tsx")], bundle: true, outfile: path.join(APP, "bundle.js"), format: "iife", jsx: "automatic",
    nodePaths: [NM], minify, sourcemap: false, define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error", metafile: true });
  res.bundle.push({ minify, ms: Math.round(performance.now() - t0), KB: Math.round(fs.statSync(path.join(APP, "bundle.js")).size / 1024), inputs: Object.keys(r.metafile.inputs).length });
}
console.log("bundle", JSON.stringify(res.bundle));

const conn = await launch({ extraArgs: BF_ARGS });
const page = await openPage(conn, { beginFrameControl: true });
let tick = 0;
const bf = (s) => page.send("HeadlessExperimental.beginFrame", { frameTimeTicks: 1000 + tick++ * 33.333, interval: 33.333, ...(s ? { screenshot: s } : {}) });
let done = false;
page.goto(pathToFileURL(path.join(APP, "index.html")).href).then(() => (done = true));
for (let i = 0; i < 500 && !done; i++) await bf();
for (let i = 0; i < 3; i++) await bf();
const FR = 180; let tSet = 0, tShot = 0;
const t0 = performance.now();
const hashes = [];
for (let f = 0; f < FR; f++) {
  const a = performance.now();
  await page.eval(`__vs.setFrame(${f})`);
  const b = performance.now();
  const shot = await bf({ format: "jpeg", quality: 80 });
  tShot += performance.now() - b; tSet += b - a;
  hashes.push(shot.screenshotData?.length);
}
res.render = { frames: FR, fps: +((FR * 1000) / (performance.now() - t0)).toFixed(1), msSetFrame: +(tSet / FR).toFixed(2), msCapture: +(tShot / FR).toFixed(1), missingShots: hashes.filter((h) => !h).length };
console.log("render", JSON.stringify(res.render));

// hold(): a never-released hold must fail the frame after its own timeout
const h0 = performance.now();
try { await page.eval(`__vs.hold("never-released", 3000), __vs.setFrame(5)`); res.hold = { failed: false }; }
catch (e) { res.hold = { failed: true, ms: Math.round(performance.now() - h0), message: e.message.slice(0, 200) }; }
// a released hold: resolves right after release
const h1 = performance.now();
await page.eval(`(() => { const id = __vs.hold("released", 3000); setTimeout(() => __vs.release(id), 200); return __vs.setFrame(6); })()`);
res.holdReleased = { ms: Math.round(performance.now() - h1) };
console.log("hold", JSON.stringify(res.hold), JSON.stringify(res.holdReleased));
await conn.close();
fs.writeFileSync(path.join(import.meta.dirname, "results", "runtime-1080p.json"), JSON.stringify({ date: new Date().toISOString(), esbuild: esbuild.version, ...res }, null, 1));
