// P0 parity checks on the black-box study fixtures (research/remotion/fixtures), rendered by OUR engine and compared
// with the reference measurements of the old renderer (research/remotion/reference/4.0.540).
// Usage: node engine/lab/verify-p0.mjs [--only timing,meta,media,media2,visual,three,timing2,fail,determinism,cancel]
// Writes engine/lab/reports/p0-fixtures.json (committed) and frames under engine/lab/out/ (git-ignored).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { bundle } from "../node/bundle.mjs";
import { renderFrames, renderStills, renderVideo, RenderCancelled } from "../node/render.mjs";
import { sha, findChrome } from "../node/browser.mjs";
import { readImage, readRow, readVideoTile } from "../../research/remotion/probes/decode.mjs";
import { TILE_W, tilePos } from "../../research/remotion/probes/layout.mjs";
import { ssimFrames } from "./ssim.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const REF = path.join(ROOT, "research/remotion/reference/4.0.540");
const OUT = path.join(ROOT, "engine/lab/out/p0");
const REPORT = path.join(ROOT, "engine/lab/reports/p0-fixtures.json");
const PUBLIC = path.join(ROOT, "research/remotion/fixtures/public");
const M1 = JSON.parse(fs.readFileSync(path.join(REF, "manifest.json"), "utf8"));
const M3 = JSON.parse(fs.readFileSync(path.join(REF, "manifest-m3.json"), "utf8"));
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
const want = (k) => !only || only.includes(k);

const report = fs.existsSync(REPORT) ? JSON.parse(fs.readFileSync(REPORT, "utf8")) : { checks: {} };
report.meta = { date: new Date().toISOString(), chrome: execFileSync(findChrome(), ["--version"]).toString().trim(), node: process.version, platform: `${process.platform}-${process.arch}` };

const b = await bundle(path.join(ROOT, "engine/adapters/fixtures-entry.ts"));
const base = { bundleDir: b.dir, publicDir: PUBLIC };
const save = () => {
  fs.mkdirSync(path.dirname(REPORT), { recursive: true });
  fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
};

async function check(key, fn) {
  if (!want(key)) return;
  const t0 = Date.now();
  try {
    const r = await fn();
    report.checks[key] = { ...r, ms: Date.now() - t0 };
  } catch (e) {
    report.checks[key] = { pass: false, error: String(e.stack || e).slice(0, 1500), ms: Date.now() - t0 };
  }
  console.log(key.padEnd(12), report.checks[key].pass ? "PASS" : "FAIL", JSON.stringify(report.checks[key].summary ?? report.checks[key].error?.slice(0, 300) ?? ""));
  save();
}

/** Renders PNG frames of a fixture into OUT/<id>/ and returns the file list. */
async function frames(id, opts = {}) {
  const dir = path.join(OUT, id + (opts.suffix ?? ""));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const r = await renderFrames({ ...base, id, format: "png", concurrency: 3, ...opts });
  const files = r.frames.map((f) => {
    const file = path.join(dir, `${String(f.frame).padStart(4, "0")}.png`);
    fs.writeFileSync(file, f.data);
    return file;
  });
  return { ...r, files, dir };
}

const diffTables = (ours, ref, key) => {
  const bad = [];
  ref.forEach((r, i) => {
    if (JSON.stringify(ours[i]?.[key]) !== JSON.stringify(r[key])) bad.push({ f: r.f, ours: ours[i]?.[key], ref: r[key] });
  });
  return bad;
};

// TIME-01, TIME-02, TIME-03, TIME-04, CORE-03: 13 barcode rows x 45 frames must be identical
await check("timing", async () => {
  const r = await frames("FxTiming");
  const ours = r.files.map((f, i) => ({ f: i, rows: Array.from({ length: 13 }, (_, k) => readRow(readImage(f), k)) }));
  const bad = diffTables(ours, M1.fixtures.FxTiming.decoded, "rows");
  return { pass: bad.length === 0, summary: { frames: ours.length, mismatches: bad.length }, mismatches: bad.slice(0, 10) };
});

// CORE-01, CORE-02, CORE-04: metadata from props (calculateMetadata) inside and outside the component
await check("meta", async () => {
  const props = M1.fixtures.FxMeta.inputProps;
  const r = await frames("FxMeta", { props });
  const ours = r.files.map((f, i) => ({ f: i, rows: Array.from({ length: 5 }, (_, k) => readRow(readImage(f), k)) }));
  const bad = diffTables(ours, M1.fixtures.FxMeta.decoded, "rows");
  const c = M1.fixtures.FxMeta.composition;
  const metaOk = r.meta.width === c.width && r.meta.height === c.height && r.meta.fps === c.fps && r.meta.durationInFrames === c.durationInFrames;
  return { pass: bad.length === 0 && metaOk, summary: { frames: ours.length, mismatches: bad.length, meta: [r.meta.width, r.meta.height, r.meta.fps, r.meta.durationInFrames], ref: [c.width, c.height, c.fps, c.durationInFrames] } };
});

// MEDIA-02, CORE-07, TIME-01 (video inside a Sequence): 5 video tiles x 50 frames must be identical; MEDIA-01 picture tile SSIM
await check("media", async () => {
  const r = await frames("FxMedia");
  const ours = r.files.map((f, i) => {
    const img = readImage(f);
    return { f: i, comp: readRow(img, 0), tiles: [0, 1, 2, 3, 4].map((t) => readVideoTile(img, tilePos(t).left, tilePos(t).top, TILE_W)) };
  });
  const bad = diffTables(ours, M1.fixtures.FxMedia.decoded, "tiles");
  // the <Img> tile (T5): crop both and compare
  const t5 = tilePos(5);
  const s = await ssimFrames(path.join(REF, "FxMedia/frames/element-%02d.png"), path.join(r.dir, "%04d.png"), { crop: `${TILE_W}:225:${t5.left}:${t5.top}`, count: 50 });
  return { pass: bad.length === 0 && s.min >= 0.99, summary: { frames: ours.length, tileMismatches: bad.length, imgTileSsimMin: s.min, imgTileSsimMean: s.mean }, mismatches: bad.slice(0, 10) };
});

// MEDIA-02 rule with trim+rate, 25 fps + trim, rate 0.5; staticFile with spaces/#/Greek (tile 4 colour)
await check("media2", async () => {
  const r = await frames("FxMedia2");
  const ours = r.files.map((f, n) => {
    const img = readImage(f);
    const t4 = tilePos(4);
    const i4 = (Math.round(t4.top + 112) * img.w + Math.round(t4.left + 200)) * 3;
    return { f: n, tiles: [0, 1, 2, 3].map((t) => readVideoTile(img, tilePos(t).left, tilePos(t).top, TILE_W)), imgTileRgb: [img.px[i4], img.px[i4 + 1], img.px[i4 + 2]] };
  });
  const ref = M3.experiments.media2.decoded;
  // tile 0 was the browser-decoded video (not frame-exact in the reference): we expect the exact rule f instead
  const bad = [];
  ours.forEach((o, i) => {
    const want = [i, ...ref[i].tiles.slice(1)];
    if (JSON.stringify(o.tiles) !== JSON.stringify(want)) bad.push({ f: i, ours: o.tiles, want });
    if (o.imgTileRgb.some((v, k) => Math.abs(v - ref[i].imgTileRgb[k]) > 3)) bad.push({ f: i, img: o.imgTileRgb, want: ref[i].imgTileRgb });
  });
  return { pass: bad.length === 0, summary: { frames: ours.length, mismatches: bad.length }, mismatches: bad.slice(0, 10) };
});

// GFX-01 (CSS/SVG/fonts/blur/blend), ANIM-*, MEDIA-05 (Inter latin+greek): SSIM per frame vs reference PNGs
await check("visual", async () => {
  const r = await frames("FxVisual");
  const s = await ssimFrames(path.join(REF, "FxVisual/frames/element-%02d.png"), path.join(r.dir, "%04d.png"), { count: 60 });
  return { pass: s.min >= 0.98, summary: { frames: s.count, ssimMin: s.min, ssimMean: s.mean, worstFrame: s.worst, psnrMean: s.psnrMean }, perFrame: s.perFrame };
});

// GFX-01 WebGL / three.js behind a render barrier (CORE-05)
await check("three", async () => {
  const r = await frames("FxThree");
  const s = await ssimFrames(path.join(REF, "FxThree/frames/element-%02d.png"), path.join(r.dir, "%04d.png"), { count: 30 });
  return { pass: s.min >= 0.98, summary: { frames: s.count, ssimMin: s.min, ssimMean: s.mean, worstFrame: s.worst, psnrMean: s.psnrMean }, perFrame: s.perFrame };
});

// TIME-01 rules 5-8 (trim, rate, size, nested infinite, freeze prop), TIME-02/03/04, TIME-05 (no premount effect)
await check("timing2", async () => {
  const r = await renderFrames({ ...base, id: "FxTiming2", format: "jpeg", concurrency: 3 });
  const seen = new Set();
  const probes = {};
  for (const f of r.frames)
    for (const l of f.logs) {
      if (!l.text.startsWith("PROBE|") || seen.has(l.text)) continue;
      seen.add(l.text);
      const [, , label, abs, local, dur, w, h, ex] = l.text.split("|");
      (probes[label] ??= []).push({ abs: +abs, local: +local, dur: +dur, w: +w, h: +h, extra: ex });
    }
  for (const k of Object.keys(probes)) probes[k].sort((a, b) => a.abs - b.abs || a.local - b.local);
  const ref = M3.experiments.timing2.probes;
  const bad = Object.keys({ ...ref, ...probes }).filter((k) => JSON.stringify(ref[k]) !== JSON.stringify(probes[k]));
  return { pass: bad.length === 0, summary: { labels: Object.keys(ref).length, mismatchedLabels: bad }, detail: Object.fromEntries(bad.map((k) => [k, { ours: probes[k]?.slice(0, 6), ref: ref[k]?.slice(0, 6) }])) };
});

// CORE-05 failure contract: every failure rejects with a readable cause and leaves no output file
await check("fail", async () => {
  const res = {};
  for (const [id, needle] of [["FailDelay", "never-continued"], ["FailThrow", "fixture-error-at-frame-5"], ["FailImg", "does-not-exist.png"]]) {
    const out = path.join(OUT, `${id}.mp4`);
    fs.rmSync(out, { force: true });
    const t0 = Date.now();
    try {
      await renderVideo({ ...base, id, output: out, concurrency: 2 });
      res[id] = { failed: false };
    } catch (e) {
      res[id] = { failed: true, ms: Date.now() - t0, message: String(e.message).split("\n")[0].slice(0, 300), namesCause: String(e.message).includes(needle), outputExists: fs.existsSync(out) };
    }
  }
  const pass = Object.values(res).every((r) => r.failed && r.namesCause && !r.outputExists);
  return { pass, summary: Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v.failed ? `${v.ms} ms, cause named: ${v.namesCause}, file left: ${v.outputExists}` : "did not fail"])), detail: res };
});

// CORE-06 determinism: concurrency 1 vs 3 byte-identical PNG, plus isolated stills of a few frames
await check("determinism", async () => {
  const out = {};
  for (const id of ["FxVisual", "FxThree"]) {
    const a = await renderFrames({ ...base, id, format: "png", concurrency: 3 });
    const c1 = await renderFrames({ ...base, id, format: "png", concurrency: 1 });
    const ha = a.frames.map((f) => sha(f.data));
    const h1 = c1.frames.map((f) => sha(f.data));
    const n = ha.length;
    const stillFrames = [n - 1, 0, Math.floor(n / 2)];
    const stills = await renderStills({ ...base, id, stills: stillFrames.map((frame) => ({ frame, output: path.join(OUT, `${id}-still-${frame}.png`) })) });
    const stillOk = stills.outputs.map((f, i) => sha(fs.readFileSync(f)) === ha[stillFrames[i]]);
    out[id] = { identical: ha.filter((h, i) => h === h1[i]).length, total: n, stillsMatch: stillOk };
  }
  const pass = Object.values(out).every((o) => o.identical === o.total && o.stillsMatch.every(Boolean));
  return { pass, summary: out };
});

// REND-06 (P1, measured anyway): cancel latency and clean-up
await check("cancel", async () => {
  const out = path.join(OUT, "cancel.mp4");
  const ac = new AbortController();
  let firedAt = 0;
  const t0 = Date.now();
  try {
    await renderVideo({ ...base, id: "FxVisual", output: out, concurrency: 3, signal: ac.signal, onProgress: (p) => { if (!firedAt && p.renderedFrames >= 18) { firedAt = Date.now(); ac.abort(); } } });
    return { pass: false, summary: "render finished despite cancel" };
  } catch (e) {
    const latency = Date.now() - firedAt;
    const leftovers = fs.readdirSync(OUT).filter((f) => f.includes("cancel"));
    return { pass: e instanceof RenderCancelled && latency < 2500 && leftovers.length === 0, summary: { error: e.name, latencyMs: latency, totalMs: Date.now() - t0, leftovers } };
  }
});

b.cleanup();
const all = Object.entries(report.checks);
console.log(`\n${all.filter(([, v]) => v.pass).length}/${all.length} checks pass -> ${path.relative(ROOT, REPORT)}`);
