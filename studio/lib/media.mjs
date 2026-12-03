// What kind of file is it, and how big / how long? Used for uploads, the script prompt and video scenes.
import path from "node:path";
import { spawnSync } from "node:child_process";
import { imageSize } from "./imagesize.mjs";

export const IMAGE_EXT = [".png", ".jpg", ".jpeg", ".webp"];
export const VIDEO_EXT = [".mp4", ".mov", ".m4v", ".webm", ".mkv"];
export const AUDIO_EXT = [".mp3", ".wav", ".m4a", ".aac", ".ogg"];

export function mediaKind(name) {
  const e = path.extname(String(name)).toLowerCase();
  if (IMAGE_EXT.includes(e)) return "image";
  if (VIDEO_EXT.includes(e)) return "video";
  if (AUDIO_EXT.includes(e)) return "audio";
  return null;
}

/** ffprobe: { seconds, w, h } of a video or audio file (w/h only for video, rotation applied). null when unreadable. */
export function probeMedia(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file], { encoding: "utf8", windowsHide: true, maxBuffer: 20 * 1024 * 1024 });
  if (r.status !== 0 || !r.stdout) return null;
  try {
    const j = JSON.parse(r.stdout);
    const v = (j.streams ?? []).find((s) => s.codec_type === "video" && s.disposition?.attached_pic !== 1);
    const seconds = Number(j.format?.duration ?? v?.duration ?? 0) || 0;
    if (!v) return { seconds };
    let w = v.width;
    let h = v.height;
    const rot = Number((v.side_data_list ?? []).find((d) => d.rotation !== undefined)?.rotation ?? v.tags?.rotate ?? 0);
    if (Math.abs(rot) === 90 || Math.abs(rot) === 270) [w, h] = [h, w];
    return { seconds, w, h };
  } catch {
    return null;
  }
}

/** { kind, w?, h?, seconds? } for a file inside a job's assets folder. */
export function describeMedia(file) {
  const kind = mediaKind(file);
  if (kind === "image") {
    const s = imageSize(file);
    return { kind, ...(s ? { w: s.w, h: s.h } : {}) };
  }
  if (kind === "video" || kind === "audio") {
    const p = probeMedia(file);
    return { kind, ...(p?.w ? { w: p.w, h: p.h } : {}), ...(p ? { seconds: Math.round(p.seconds * 10) / 10 } : {}) };
  }
  return { kind };
}
