// SSIM / PSNR with FFmpeg's ssim and psnr filters, per frame.
// Both inputs are brought to the same pixel format first; images are compared as full-range RGB-derived YUV 4:4:4,
// videos are decoded with their own colour tags (the old renderer writes full-range BT.601, ours TV-range BT.709).
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const run = (args) => new Promise((res, rej) => execFile("ffmpeg", args, { maxBuffer: 1 << 26, windowsHide: true }, (e, _o, err) => (e ? rej(new Error(err || e.message)) : res(err))));

function parseStats(file, re) {
  return fs
    .readFileSync(file, "utf8")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      const m = l.match(re);
      return m ? (m[1] === "inf" ? 100 : Number(m[1])) : NaN;
    });
}

/**
 * Compares two image sequences or videos frame by frame.
 * a, b: ffmpeg inputs (an image pattern like dir/%04d.png, or a video file).
 * opts: count (frames), crop "w:h:x:y", startA/startB (first frame index of each), aIsFullRange601 (video a from the
 * old renderer), start/frames for videos.
 * Returns { count, mean, min, worst, psnrMean, psnrMin, perFrame: [{ ssim, psnr }] }.
 */
export async function ssimFrames(a, b, opts = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vs-ssim-"));
  const ss = path.join(tmp, "ssim.log"), ps = path.join(tmp, "psnr.log");
  const inp = (x, start) => (/%\d*d/.test(x) ? ["-start_number", String(start ?? 0), "-i", x] : ["-i", x]);
  const toCommon = (label, fullRange601) =>
    `${fullRange601 ? "scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int," : "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,"}format=yuv444p${opts.crop ? `,crop=${opts.crop}` : ""}${opts.trim ? `,trim=start_frame=${opts.trim[label][0]}:end_frame=${opts.trim[label][1]},setpts=PTS-STARTPTS` : ""}`;
  const esc = (f) => f.replace(/\\/g, "/").replace(/:/g, "\\:");
  const graph = `[0:v]${toCommon("a", opts.aIsFullRange601)}[a];[1:v]${toCommon("b", opts.bIsFullRange601)}[b];[a]split[a1][a2];[b]split[b1][b2];[a1][b1]ssim=stats_file='${esc(ss)}';[a2][b2]psnr=stats_file='${esc(ps)}'`;
  try {
    await run(["-v", "error", ...inp(a, opts.startA), ...inp(b, opts.startB), "-filter_complex", graph, ...(opts.count ? ["-frames:v", String(opts.count)] : []), "-f", "null", "-"]);
    const ssim = parseStats(ss, /All:([0-9.]+)/);
    const psnr = parseStats(ps, /psnr_avg:([0-9.]+|inf)/);
    const perFrame = ssim.map((s, i) => ({ ssim: +s.toFixed(5), psnr: +(psnr[i] ?? NaN).toFixed(2) }));
    const mean = ssim.reduce((x, y) => x + y, 0) / ssim.length;
    let worst = 0;
    ssim.forEach((s, i) => (s < ssim[worst] ? (worst = i) : 0));
    return {
      count: ssim.length,
      mean: +mean.toFixed(5),
      min: +Math.min(...ssim).toFixed(5),
      worst,
      psnrMean: +(psnr.reduce((x, y) => x + y, 0) / psnr.length).toFixed(2),
      psnrMin: +Math.min(...psnr).toFixed(2),
      perFrame,
    };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
