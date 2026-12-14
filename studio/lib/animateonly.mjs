// A video that is only an animated photo (one animate scene, no narration, no music, no captions) needs no
// video engine: the clip from letters_alive.py is placed over a blurred, enlarged copy of itself with FFmpeg.
// This matches the animate block in video-projects/remotion-studio/src/studio/blocks.tsx, so "Animate a photo"
// works on PCs and servers without the Remotion renderer.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

/** True when the video can be made with FFmpeg alone. */
export function isAnimateOnly(video) {
  return video.scenes.length === 1 && video.scenes[0].type === "animate" && !video.scenes[0].narration && !video.music && !video.captions && !video.finish;
}

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-y", "-v", "error", ...args], { windowsHide: true });
    let err = "";
    p.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg failed (exit ${code}): ${err.trim()}`))));
  });
}

/** The filter graph: blurred cover background + the clip contained on top, both held on the last frame if short. */
export function animateFilter({ width: W, height: H, fps, seconds }) {
  const u = Math.min(W, H) / 1080;
  const sigma = Math.max(1, Math.round(40 * u * 0.5));
  const bw = Math.round(W * 1.15 / 2) * 2;
  const bh = Math.round(H * 1.15 / 2) * 2;
  return [
    `[0:v]fps=${fps},tpad=stop_mode=clone:stop_duration=${Math.ceil(seconds) + 1},split=2[a][b]`,
    `[a]scale=${bw}:${bh}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=${sigma},colorchannelmixer=rr=0.6:gg=0.6:bb=0.6[bg]`,
    `[b]scale=${W}:${H}:force_original_aspect_ratio=decrease[fg]`,
    `[bg][fg]overlay=(W-w)/2:(H-h)/2,trim=duration=${seconds.toFixed(3)},setsar=1,format=yuv420p[v]`,
  ].join(";");
}

/** Writes <base>.mp4 / .srt / .jpg from props whose single scene already has its clip (prepareAnimations ran). */
export async function renderAnimateOnly(props, pub, base, emit = () => {}) {
  const s = props.scenes[0];
  if (!s.clip) throw new Error("The animation clip was not made.");
  const seconds = props.durationInFrames / props.fps;
  emit({ stage: "render", pct: 0, msg: "Putting the animation together" });
  await ffmpeg([
    "-i", path.join(pub, s.clip),
    "-f", "lavfi", "-t", seconds.toFixed(3), "-i", "anullsrc=r=48000:cl=stereo",
    "-filter_complex", animateFilter({ width: props.width, height: props.height, fps: props.fps, seconds }),
    "-map", "[v]", "-map", "1:a",
    "-c:v", "libx264", "-crf", "16", "-preset", "medium",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-shortest", `${base}.mp4`,
  ]);
  fs.writeFileSync(`${base}.srt`, "");
  await ffmpeg(["-ss", String(Math.min(2, seconds / 2)), "-i", `${base}.mp4`, "-frames:v", "1", "-q:v", "3", `${base}.jpg`]).catch(() => {});
  emit({ stage: "render", pct: 1, msg: "Animation ready" });
  return seconds;
}
