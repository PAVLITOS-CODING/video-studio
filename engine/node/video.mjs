// Frame-exact video decoding for <Footage>: each source is decoded once by FFmpeg into numbered pictures, then the
// page asks for "the frame at composition position n" and gets exactly one picture back.
// Rule (research/remotion/specs/media.md, EXP-MEDIA-01/02): source frame = floor(n / compFps × srcFps), clamped to
// [0, last frame]. Sources whose frame rate varies are first evened out to their average rate (approximation).
import { execFile, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const run = (cmd, args) =>
  new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 1 << 26, windowsHide: true }, (e, out, err) => (e ? rej(new Error(`${cmd}: ${err || e.message}`)) : res(out))));
const rate = (s) => {
  const [a, b] = String(s || "0/1").split("/").map(Number);
  return b ? a / b : a;
};

export function videoFrames(tmpRoot) {
  const sources = new Map();

  async function open(file, alpha) {
    const key = `${file}|${alpha ? 1 : 0}`;
    if (sources.has(key)) return sources.get(key);
    const job = (async () => {
      if (!fs.existsSync(file)) throw new Error(`the video file is missing: ${file}`);
      const st = fs.statSync(file);
      const probe = JSON.parse(await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate,avg_frame_rate,nb_frames,color_space,color_range", "-of", "json", file]));
      const s = probe.streams?.[0];
      if (!s) throw new Error(`no video stream in ${file}`);
      const r = rate(s.r_frame_rate), avg = rate(s.avg_frame_rate) || r;
      const vfr = Math.abs(r - avg) > 0.01;
      const fps = vfr ? avg : r;
      const dir = path.join(tmpRoot, crypto.createHash("sha1").update(`v2|${key}|${st.size}|${st.mtimeMs}`).digest("hex").slice(0, 16));
      fs.mkdirSync(dir, { recursive: true });
      const ext = alpha ? "png" : "jpg";
      // Colour: a source's own matrix and range tags are used; an untagged source is read as BT.709 TV range, as the
      // old renderer does (EXP-MEDIA-03 in specs/media.md). Output: full-range BT.601, which is how browsers decode
      // JPEG, or RGBA PNG for transparent footage.
      const known = (v) => v && v !== "unknown" && v !== "unspecified";
      const inMatrix = known(s.color_space) ? "" : "in_color_matrix=bt709:";
      const inRange = known(s.color_range) ? "" : "in_range=tv:";
      const colour = alpha
        ? `scale=${inMatrix}${inRange}flags=accurate_rnd+full_chroma_int,format=rgba`
        : `scale=${inMatrix}${inRange}out_color_matrix=bt601:out_range=pc:flags=accurate_rnd+full_chroma_int,format=yuvj444p`;
      const vf = [vfr ? `fps=${avg}` : null, colour].filter(Boolean).join(",");
      const args = ["-v", "error", "-i", file, ...(vfr ? [] : ["-fps_mode", "passthrough"]), "-vf", vf, ...(alpha ? [] : ["-q:v", "1", "-qmin", "1"]), "-start_number", "0", path.join(dir, `%06d.${ext}`)];
      const p = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
      let err = "";
      p.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
      const src = { dir, ext, fps, done: false, count: 0, error: null, proc: p };
      src.finished = new Promise((res) =>
        p.on("close", (code) => {
          src.done = true;
          src.count = fs.readdirSync(dir).filter((f) => f.endsWith(ext)).length;
          if (code !== 0 || !src.count) src.error = new Error(`decoding ${path.basename(file)} failed: ${err.trim().slice(-400) || "no frames"}`);
          res();
        }),
      );
      return src;
    })();
    sources.set(key, job);
    return job;
  }

  const name = (src, i) => path.join(src.dir, `${String(i).padStart(6, "0")}.${src.ext}`);

  /** Path of the picture for composition position n (fractional allowed) at composition rate fps. */
  async function frameFile(file, n, fps, alpha = false) {
    const src = await open(file, alpha);
    let i = Math.max(0, Math.floor((n * src.fps) / fps + 1e-9));
    // wait until frame i is complete (the next one exists) or decoding has finished
    while (!src.done && !fs.existsSync(name(src, i + 1))) await new Promise((r) => setTimeout(r, 15));
    if (src.done) {
      if (src.error) throw src.error;
      i = Math.min(i, src.count - 1);
    }
    return name(src, i);
  }

  return {
    frameFile,
    close() {
      for (const job of sources.values()) job.then((s) => s.proc.exitCode == null && s.proc.kill()).catch(() => {});
    },
  };
}
