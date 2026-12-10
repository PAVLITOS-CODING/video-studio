// Frames in (JPEG or PNG, in order), H.264 out, in one FFmpeg pass. Output is BT.709 TV range, tagged, so no
// second colour pass is needed (TECHNICAL_DECISIONS.md, D4). Encoders: libx264 (default) or Intel Quick Sync.
import { spawn } from "node:child_process";

// Chrome's JPEG/PNG captures are sRGB; FFmpeg decodes JPEG as full-range BT.601 YCbCr, PNG as RGB.
const COLOUR = (input, pix) => [
  "-vf",
  `scale=${input === "mjpeg" ? "in_color_matrix=bt601:in_range=pc:" : ""}out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=${pix}`,
  "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
];

export const ENCODERS = {
  x264: ({ crf = 16, preset = "medium" }) => ["-c:v", "libx264", "-preset", preset, "-crf", String(crf), "-profile:v", "high"],
  qsv: ({ crf = 16 }) => ["-c:v", "h264_qsv", "-preset", "veryslow", "-global_quality", String(Math.max(1, crf + 2)), "-look_ahead", "0"],
};

/**
 * Starts an encoder. `write(buf)` resolves when FFmpeg accepted the frame; `finish()` resolves when the file is
 * complete; `kill()` stops it at once.
 */
export function startEncoder({ output, fps, input = "mjpeg", encoder = "x264", crf, preset, extraArgs = [] }) {
  const make = ENCODERS[encoder];
  if (!make) throw new Error(`unknown encoder "${encoder}" (use ${Object.keys(ENCODERS).join(" or ")})`);
  const args = [
    "-hide_banner", "-loglevel", "error", "-y",
    "-f", "image2pipe", "-framerate", String(fps), "-c:v", input === "png" ? "png" : "mjpeg", "-i", "-",
    ...COLOUR(input, encoder === "qsv" ? "nv12" : "yuv420p"),
    ...make({ crf, preset }),
    "-r", String(fps),
    "-movflags", "+faststart",
    ...extraArgs,
    output,
  ];
  const p = spawn("ffmpeg", args, { stdio: ["pipe", "ignore", "pipe"], windowsHide: true });
  let err = "";
  p.stderr.on("data", (d) => (err = (err + d).slice(-4000)));
  let failed = null;
  const exited = new Promise((resolve) =>
    p.on("close", (code, signal) => {
      if (code !== 0) failed = new Error(`the video encoder stopped (${code ?? signal}): ${err.trim().slice(-800)}`);
      resolve();
    }),
  );
  p.on("error", (e) => (failed = new Error(`could not start FFmpeg: ${e.message}`)));
  p.stdin.on("error", () => {});
  return {
    async write(buf) {
      if (failed) throw failed;
      if (!p.stdin.write(buf)) await new Promise((r) => p.stdin.once("drain", r));
    },
    async finish() {
      p.stdin.end();
      await exited;
      if (failed) throw failed;
    },
    kill() {
      try {
        p.stdin.destroy();
      } catch {}
      if (p.exitCode == null) p.kill("SIGKILL");
    },
  };
}
