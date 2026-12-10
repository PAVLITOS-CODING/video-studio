// M4 spike A: how fast and how deterministic is each way of getting pixels out of headless Chrome?
// Usage: node engine/spikes/spike-capture.mjs [frames=90] [width=1920] [height=1080]
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { launch, openPage } from "./cdp.mjs";

const FRAMES = +(process.argv[2] || 90), W = +(process.argv[3] || 1920), H = +(process.argv[4] || 1080);
const URL_ = pathToFileURL(path.join(import.meta.dirname, "pages/visual.html")).href;
const sha = (b64) => crypto.createHash("sha256").update(Buffer.from(b64, "base64")).digest("hex").slice(0, 16);
const out = { frames: FRAMES, width: W, height: H, modes: {} };

async function screenshotMode(name, shotParams) {
  const conn = await launch({ width: W, height: H });
  const page = await openPage(conn, { width: W, height: H });
  await page.goto(URL_);
  await page.eval("document.fonts.ready.then(()=>1)");
  const hashes = [];
  let bytes = 0;
  const t0 = performance.now();
  let tSet = 0, tShot = 0;
  for (let f = 0; f < FRAMES; f++) {
    const a = performance.now();
    await page.eval(`setFrame(${f})`);
    const b = performance.now();
    const { data } = await page.send("Page.captureScreenshot", shotParams);
    tShot += performance.now() - b; tSet += b - a;
    bytes += data.length * 0.75;
    hashes.push(sha(data));
  }
  const total = performance.now() - t0;
  // determinism: jump away and back, and render frame 45 again
  await page.eval(`setFrame(10)`);
  await page.eval(`setFrame(45)`);
  const again = sha((await page.send("Page.captureScreenshot", shotParams)).data);
  await conn.close();
  out.modes[name] = {
    msPerFrame: +(total / FRAMES).toFixed(1), fps: +((FRAMES * 1000) / total).toFixed(1),
    msSetFrame: +(tSet / FRAMES).toFixed(1), msCapture: +(tShot / FRAMES).toFixed(1),
    avgKB: Math.round(bytes / FRAMES / 1024), frame45Stable: again === hashes[45], uniqueFrames: new Set(hashes).size,
  };
  console.log(name, out.modes[name]);
}

async function beginFrameMode(name, shot) {
  const conn = await launch({ width: W, height: H, extraArgs: ["--deterministic-mode", "--enable-begin-frame-control", "--disable-new-content-rendering-timeout", "--run-all-compositor-stages-before-draw", "--disable-threaded-animation", "--disable-threaded-scrolling", "--disable-checker-imaging"] });
  const page = await openPage(conn, { width: W, height: H, beginFrameControl: true });
  await page.send("HeadlessExperimental.enable").catch(() => {});
  const loaded = page.goto(URL_);
  let tick = 0;
  const interval = 1000 / 30;
  const bf = (screenshot) => page.send("HeadlessExperimental.beginFrame", { frameTimeTicks: 1000 + tick++ * interval, interval, ...(screenshot ? { screenshot } : {}) });
  let done = false;
  loaded.then(() => (done = true));
  for (let i = 0; i < 500 && !done; i++) await bf();
  await page.send("Runtime.evaluate", { expression: "document.fonts.ready" });
  for (let i = 0; i < 3; i++) await bf();
  const hashes = [];
  let bytes = 0, noDamage = 0, last = null;
  const t0 = performance.now();
  for (let f = 0; f < FRAMES; f++) {
    await page.send("Runtime.evaluate", { expression: `setFrame(${f}); 0` });
    const r = await bf(shot);
    if (!r.screenshotData) noDamage++;
    const data = r.screenshotData || last;
    last = data;
    bytes += (data?.length || 0) * 0.75;
    hashes.push(data ? sha(data) : "none");
  }
  const total = performance.now() - t0;
  await page.send("Runtime.evaluate", { expression: `setFrame(10); 0` }); await bf(shot);
  await page.send("Runtime.evaluate", { expression: `setFrame(45); 0` });
  const r2 = await bf(shot);
  await conn.close();
  out.modes[name] = {
    msPerFrame: +(total / FRAMES).toFixed(1), fps: +((FRAMES * 1000) / total).toFixed(1), avgKB: Math.round(bytes / FRAMES / 1024),
    framesWithoutDamage: noDamage, frame45Stable: r2.screenshotData ? sha(r2.screenshotData) === hashes[45] : "no-damage", uniqueFrames: new Set(hashes).size,
  };
  console.log(name, out.modes[name]);
}

const only = process.env.ONLY?.split(",");
const run = async (n, fn) => { if (!only || only.includes(n)) { try { await fn(); } catch (e) { out.modes[n] = { error: String(e.message).slice(0, 300) }; console.log(n, "ERROR", e.message); } } };
await run("png", () => screenshotMode("png", { format: "png" }));
await run("png-fast", () => screenshotMode("png-fast", { format: "png", optimizeForSpeed: true }));
await run("jpeg80", () => screenshotMode("jpeg80", { format: "jpeg", quality: 80 }));
await run("jpeg80-fast", () => screenshotMode("jpeg80-fast", { format: "jpeg", quality: 80, optimizeForSpeed: true }));
await run("webp-lossless", () => screenshotMode("webp-lossless", { format: "webp", quality: 100 }));
await run("beginframe-png", () => beginFrameMode("beginframe-png", { format: "png" }));
await run("beginframe-jpeg80", () => beginFrameMode("beginframe-jpeg80", { format: "jpeg", quality: 80 }));

const dir = path.join(import.meta.dirname, "results");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, `capture-${W}x${H}.json`), JSON.stringify({ date: new Date().toISOString(), ...out }, null, 1));
