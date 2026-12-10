// Comparison Lab: renders a studio job's story video with the old renderer and with our engine, then reports
// SSIM / PSNR for every scene and saves side-by-side pictures of each scene's worst frame.
// Usage: node engine/lab/compare-studio.mjs jobs/demo [--concurrency 4] [--keep-engine] [--ours <engine mp4 to compare instead of rendering>]
// Needs either work/props.json + work/public from a build, or it estimates timing like `preview` does.
// Output: <job>/work/lab/report.json, report.md, worst-<scene>.png (side by side: old | ours | difference).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { renderVideo } from "../node/render.mjs";
import { bundle } from "../node/bundle.mjs";
import { ssimFrames } from "./ssim.mjs";
import { THRESHOLDS, judgeScene } from "./thresholds.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const args = process.argv.slice(2);
const jobDir = path.resolve(args.find((a) => !a.startsWith("--")) ?? "jobs/demo");
const opt = (k, d) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : d);
const concurrency = Number(opt("concurrency", 4));
const work = path.join(jobDir, "work");
const lab = path.join(work, "lab");
fs.mkdirSync(lab, { recursive: true });

// ---- props and public folder
let props;
let publicDir = path.join(work, "public");
const propsFile = path.join(work, "props.json");
if (fs.existsSync(propsFile)) props = JSON.parse(fs.readFileSync(propsFile, "utf8"));
else {
  const { loadJob } = await import("../../studio/lib/pipeline.mjs");
  const { buildProps, estimateSeconds } = await import("../../studio/lib/timeline.mjs");
  const { errors, video } = loadJob(jobDir);
  if (errors.length) throw new Error(errors.join("\n"));
  const est = {};
  for (const s of video.scenes) if (s.narration) est[s.id] = estimateSeconds(s.narration, video.speed);
  props = buildProps(video, est, { jobDir });
  publicDir = path.join(lab, "public");
  fs.rmSync(publicDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(publicDir, "assets"), { recursive: true });
  if (fs.existsSync(path.join(jobDir, "assets"))) fs.cpSync(path.join(jobDir, "assets"), path.join(publicDir, "assets"), { recursive: true });
  // the same preparation `preview` does (cut-outs for 3D logos and products, animated photos)
  const log = (e) => e?.msg && console.log("  prep:", e.msg);
  const { prepareAnimations } = await import("../../studio/lib/animate.mjs");
  const { prepareLogos3d } = await import("../../studio/lib/logos3d.mjs");
  const { prepareProducts } = await import("../../studio/lib/product.mjs");
  await prepareAnimations(props, jobDir, publicDir, log, { mode: "preview" });
  await prepareLogos3d(props, jobDir, publicDir, log);
  await prepareProducts(props, jobDir, publicDir, log);
}
if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });
const hash = crypto.createHash("sha1").update(JSON.stringify(props)).digest("hex").slice(0, 10);

// ---- old renderer (cached per props hash)
const refFile = path.join(lab, `reference-${hash}.mp4`);
const result = { job: path.relative(ROOT, jobDir), propsHash: hash, frames: props.durationInFrames, size: `${props.width}x${props.height}`, fps: props.fps, date: new Date().toISOString() };
if (!fs.existsSync(refFile)) {
  console.log("rendering the reference with the old renderer...");
  const { renderStudioReference } = await import("../../research/remotion/probes/studio-reference.mjs");
  result.reference = await renderStudioReference({ props, publicDir, output: refFile, concurrency, onProgress: (p) => process.stdout.write(`\r  ${Math.round(p * 100)}%  `) });
  console.log(`\n  ${result.reference.ms} ms`);
} else result.reference = { cached: true };

// ---- our engine
const given = opt("ours", null); // an mp4 our engine already made (for example work/silent.mp4 of a native build)
let ours;
if (given) {
  ours = path.resolve(given);
  console.log("comparing the engine's existing video " + ours);
  result.engine = { given: path.relative(ROOT, ours) };
} else {
  console.log("rendering with the engine...");
  ours = path.join(lab, `engine-${hash}.mp4`);
  fs.rmSync(ours, { force: true });
  const b = await bundle(path.join(ROOT, "engine/adapters/studio-entry.tsx"));
  const r = await renderVideo({ bundleDir: b.dir, publicDir, id: "StudioVideo", props, output: ours, concurrency, onProgress: (p) => process.stdout.write(`\r  ${p.stage} ${Math.round(p.progress * 100)}%  `) });
  b.cleanup();
  result.engine = { ms: r.ms, bundleMs: b.ms, concurrency: r.concurrency, fallbackFrames: r.fallbackFrames, restarts: r.restarts, fps: +((r.frames * 1000) / r.ms).toFixed(1) };
  console.log(`\n  ${r.ms} ms (${result.engine.fps} frames/s)`);
}

// ---- compare
const probe = (f) => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=width,height,pix_fmt,color_range,color_space,nb_read_frames,r_frame_rate", "-of", "json", f]).toString()).streams[0];
result.streams = { reference: probe(refFile), engine: probe(ours) };
const s = await ssimFrames(refFile, ours, { aIsFullRange601: true });
result.overall = { ssimMean: s.mean, ssimMin: s.min, psnrMean: s.psnrMean, psnrMin: s.psnrMin, worstFrame: s.worst };
result.thresholds = THRESHOLDS;
result.scenes = props.scenes.map((sc, i) => {
  const from = sc.startFrame;
  const to = i === props.scenes.length - 1 ? props.durationInFrames : props.scenes[i + 1].startFrame;
  const pf = s.perFrame.slice(from, to);
  const ss = pf.map((x) => x.ssim), ps = pf.map((x) => x.psnr);
  let worst = 0;
  ss.forEach((v, k) => (v < ss[worst] ? (worst = k) : 0));
  const row = {
    id: sc.id, type: sc.type, frames: [from, to - 1],
    ssimMean: +(ss.reduce((a, c) => a + c, 0) / ss.length).toFixed(5), ssimMin: Math.min(...ss), psnrMean: +(ps.reduce((a, c) => a + c, 0) / ps.length).toFixed(2), psnrMin: Math.min(...ps),
    worstFrame: from + worst,
  };
  return { ...row, ...judgeScene(row) };
});
result.pass = result.scenes.every((x) => x.pass) && result.streams.engine.nb_read_frames === result.streams.reference.nb_read_frames;

// ---- worst frame of each scene, side by side (old | ours | amplified difference)
for (const sc of result.scenes) {
  const out = path.join(lab, `worst-${sc.id}.png`);
  const sel = `select=eq(n\\,${sc.worstFrame})`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", refFile, "-i", ours, "-filter_complex",
    `[0:v]${sel},scale=in_range=pc:out_range=pc,format=rgb24,scale=iw/2:ih/2[a];[1:v]${sel},format=rgb24,scale=iw/2:ih/2[b];[a]split[a1][a2];[b]split[b1][b2];[a2]format=gbrp[a3];[b2]format=gbrp[b3];[a3][b3]blend=all_mode=difference,eq=contrast=4,format=rgb24[d];[a1][b1][d]hstack=3`,
    "-frames:v", "1", out]);
  sc.picture = path.relative(ROOT, out);
}

fs.writeFileSync(path.join(lab, "report.json"), JSON.stringify(result, null, 1));
const md = [
  `# Comparison Lab — ${result.job}`,
  ``,
  `${result.date} · ${result.size} @ ${result.fps} fps · ${result.frames} frames · props ${hash}`,
  ``,
  result.engine.given ? `Engine: existing video ${result.engine.given}.` : `Engine: ${result.engine.ms} ms (${result.engine.fps} frames/s, ${result.engine.concurrency} workers, bundle ${result.engine.bundleMs} ms).`,
  `Overall: SSIM mean ${result.overall.ssimMean}, min ${result.overall.ssimMin}; PSNR mean ${result.overall.psnrMean} dB. Frames: old ${result.streams.reference.nb_read_frames}, engine ${result.streams.engine.nb_read_frames}.`,
  ``,
  `Thresholds per scene: SSIM mean ≥ ${THRESHOLDS.sceneSsimMean}, SSIM min ≥ ${THRESHOLDS.frameSsimMin}, PSNR mean ≥ ${THRESHOLDS.scenePsnrMean} dB.`,
  ``,
  `| Scene | Type | Frames | SSIM mean | SSIM min | PSNR mean | Worst frame | Result |`,
  `|---|---|---|---|---|---|---|---|`,
  ...result.scenes.map((x) => `| ${x.id} | ${x.type} | ${x.frames[0]}–${x.frames[1]} | ${x.ssimMean} | ${x.ssimMin} | ${x.psnrMean} | ${x.worstFrame} | ${x.pass ? "pass" : "FAIL: " + x.why} |`),
  ``,
  `**${result.pass ? "PASS" : "FAIL"}**`,
].join("\n");
fs.writeFileSync(path.join(lab, "report.md"), md + "\n");
console.log("\n" + md);
if (!given && !args.includes("--keep-engine")) fs.rmSync(ours, { force: true });
process.exitCode = result.pass ? 0 : 1;
