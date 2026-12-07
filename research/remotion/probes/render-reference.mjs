// Remotion reference renderer for the black-box study.
// Renders every fixture with the installed Remotion through its public Node API, then records:
//   - PNG frames (git-ignored) + sha256 per frame
//   - an h264 mp4 (git-ignored) + ffprobe facts
//   - wall time per step, Node RSS, sampled system memory
//   - decoded barcodes (timing / media fixtures) and determinism checks
// into research/remotion/reference/<version>/manifest.json (committed).
// Usage: node research/remotion/probes/render-reference.mjs [--only FxTiming,FxMedia] [--concurrency 4]
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readImage, readRow, readVideoTile } from "./decode.mjs";
import { TILE_W, tilePos } from "./layout.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../..");
const STUDIO = path.join(ROOT, "video-projects/remotion-studio");
const req = createRequire(path.join(STUDIO, "package.json"));
const { bundle } = req("@remotion/bundler");
const { selectComposition, renderFrames, renderMedia, renderStill, ensureBrowser } = req("@remotion/renderer");
const version = req("remotion/package.json").version;

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const only = arg("only", "")?.split(",").filter(Boolean);
const concurrency = Number(arg("concurrency", 4));
const OUT = path.join(ROOT, "research/remotion/reference", version);
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const ms = (t0) => Date.now() - t0;

// sample free system memory while something runs
function memSampler() {
  const samples = [];
  const t = setInterval(() => samples.push(os.totalmem() - os.freemem()), 250);
  return () => {
    clearInterval(t);
    return { usedMinMB: Math.round(Math.min(...samples) / 2 ** 20), usedMaxMB: Math.round(Math.max(...samples) / 2 ** 20), samples: samples.length };
  };
}
const listFrames = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith(".png")).sort((a, b) => Number(a.match(/(\d+)\.png$/)[1]) - Number(b.match(/(\d+)\.png$/)[1]));

const manifest = {
  meta: {
    remotion: version, node: process.version, os: `${os.type()} ${os.release()}`, cpu: os.cpus()[0].model, threads: os.cpus().length,
    totalMemMB: Math.round(os.totalmem() / 2 ** 20), concurrency, date: new Date().toISOString(),
    method: "Public Node API only (bundle, selectComposition, renderFrames, renderStill, renderMedia). No Remotion source read.",
  },
  steps: {},
  fixtures: {},
};

let t0 = Date.now();
await ensureBrowser();
manifest.steps.ensureBrowserMs = ms(t0);
t0 = Date.now();
const serveUrl = await bundle({
  entryPoint: path.join(ROOT, "research/remotion/fixtures/index.ts"),
  publicDir: path.join(ROOT, "research/remotion/fixtures/public"),
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, modules: [...(c.resolve?.modules ?? ["node_modules"]), path.join(STUDIO, "node_modules")] } }),
});
manifest.steps.bundleMs = ms(t0);
console.log(`bundled in ${manifest.steps.bundleMs} ms`);

const ids = ["FxTiming", "FxVisual", "FxMedia", "FxThree", "FxMeta"].filter((id) => !only?.length || only.includes(id));
for (const id of ids) {
  const dir = path.join(OUT, id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, "frames"), { recursive: true });
  const inputProps = id === "FxMeta" ? { seconds: 1.5, w: 800, h: 600 } : {};
  const rec = { inputProps };
  try {
    t0 = Date.now();
    const composition = await selectComposition({ serveUrl, id, inputProps });
    rec.selectMs = ms(t0);
    rec.composition = { width: composition.width, height: composition.height, fps: composition.fps, durationInFrames: composition.durationInFrames };

    let stop = memSampler();
    t0 = Date.now();
    await renderFrames({ composition, serveUrl, inputProps, outputDir: path.join(dir, "frames"), imageFormat: "png", concurrency, onStart: () => {}, onFrameUpdate: () => {} });
    rec.renderFramesMs = ms(t0);
    rec.renderFramesMem = stop();
    const files = listFrames(path.join(dir, "frames"));
    rec.frameFiles = { count: files.length, first: files[0], last: files.at(-1) };
    rec.frameSha256 = files.map((f) => sha(path.join(dir, "frames", f)));

    stop = memSampler();
    t0 = Date.now();
    const mp4 = path.join(dir, `${id}.mp4`);
    await renderMedia({ composition, serveUrl, inputProps, codec: "h264", outputLocation: mp4, imageFormat: "jpeg", muted: true, concurrency });
    rec.renderMediaMs = ms(t0);
    rec.renderMediaMem = stop();
    rec.ffprobe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-count_frames", "-show_entries", "stream=codec_name,profile,pix_fmt,width,height,r_frame_rate,avg_frame_rate,nb_read_frames,color_range,color_space,color_primaries,color_transfer:format=duration,size,bit_rate", "-of", "json", mp4]).toString());

    // decoded barcodes
    const imgs = () => files.map((f) => readImage(path.join(dir, "frames", f)));
    if (id === "FxTiming") rec.decoded = imgs().map((img, f) => ({ f, rows: Array.from({ length: 13 }, (_, r) => readRow(img, r)) }));
    if (id === "FxMeta") rec.decoded = imgs().map((img, f) => ({ f, rows: Array.from({ length: 5 }, (_, r) => readRow(img, r)) }));
    if (id === "FxMedia")
      rec.decoded = imgs().map((img, f) => ({ f, comp: readRow(img, 0), tiles: [0, 1, 2, 3, 4].map((i) => readVideoTile(img, tilePos(i).left, tilePos(i).top, TILE_W)) }));

    // determinism: second pass with concurrency 1, plus isolated stills of a few frames
    if (id === "FxVisual" || id === "FxThree") {
      const dir2 = path.join(dir, "frames-pass2");
      fs.mkdirSync(dir2, { recursive: true });
      t0 = Date.now();
      await renderFrames({ composition, serveUrl, inputProps, outputDir: dir2, imageFormat: "png", concurrency: 1, onStart: () => {}, onFrameUpdate: () => {} });
      rec.pass2Concurrency1Ms = ms(t0);
      const f2 = listFrames(dir2).map((f) => sha(path.join(dir2, f)));
      rec.determinismPass2 = { identicalFrames: f2.filter((h, i) => h === rec.frameSha256[i]).length, total: f2.length };
      const stills = [];
      for (const frame of [composition.durationInFrames - 1, 0, Math.floor(composition.durationInFrames / 2)]) {
        const out = path.join(dir, `still-${frame}.png`);
        t0 = Date.now();
        await renderStill({ composition, serveUrl, inputProps, frame, output: out, imageFormat: "png" });
        stills.push({ frame, ms: ms(t0), matchesSequenceFrame: sha(out) === rec.frameSha256[frame] });
      }
      rec.determinismStills = stills;
    }
    rec.ok = true;
  } catch (e) {
    rec.ok = false;
    rec.error = String(e?.stack || e).slice(0, 2000);
  }
  manifest.fixtures[id] = rec;
  console.log(id, rec.ok ? `ok frames=${rec.frameFiles?.count} renderFrames=${rec.renderFramesMs}ms renderMedia=${rec.renderMediaMs}ms` : `FAILED: ${rec.error.slice(0, 300)}`);
}

fs.mkdirSync(OUT, { recursive: true });
const mfile = path.join(OUT, only?.length ? `manifest-${only.join("-")}.json` : "manifest.json");
fs.writeFileSync(mfile, JSON.stringify(manifest, null, 1));
console.log("wrote", path.relative(ROOT, mfile));
