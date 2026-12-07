// Turns a validated video.json + measured narration lengths into the props the Remotion composition renders.
import { probeMedia } from "./media.mjs";
import path from "node:path";
import { FORMATS } from "./validate.mjs";
import { imageSize } from "./imagesize.mjs";

export const FPS = 30;
const WORDS_PER_SECOND = 2.7; // used only for the quick preview, before real narration exists

export const wordsOf = (s) => (s ?? "").trim().split(/\s+/).filter(Boolean);
export const estimateSeconds = (narration, speed = 1) => wordsOf(narration).length / (WORDS_PER_SECOND * speed);

/** Split narration into short caption chunks and give each a frame range inside [from, to). */
export function captionChunks(narration, from, to) {
  const words = wordsOf(narration);
  if (!words.length || to <= from) return [];
  // 1) sentences, 2) split a sentence at a comma when both halves are 3+ words, 3) even-sized pieces of at most 7 words
  const sentences = [];
  let cur = [];
  for (const w of words) {
    cur.push(w);
    if (/[.?!]$/.test(w)) {
      sentences.push(cur);
      cur = [];
    }
  }
  if (cur.length) sentences.push(cur);
  const chunks = [];
  const even = (ws) => {
    const k = Math.max(1, Math.ceil(ws.length / 7));
    const size = Math.ceil(ws.length / k);
    for (let i = 0; i < ws.length; i += size) chunks.push(ws.slice(i, i + size));
  };
  for (const s of sentences) {
    const comma = s.findIndex((w, i) => /[,;:]$/.test(w) && i >= 2 && s.length - i - 1 >= 3);
    if (s.length > 5 && comma >= 0) {
      even(s.slice(0, comma + 1));
      even(s.slice(comma + 1));
    } else even(s);
  }
  // weight by characters, plus a little pause after punctuation
  const weights = chunks.map((c) => {
    const txt = c.join(" ");
    return txt.length + (/[.?!]$/.test(txt) ? 10 : /[,;:]$/.test(txt) ? 5 : 0);
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let t = from;
  return chunks.map((c, i) => {
    const len = ((to - from) * weights[i]) / total;
    const out = { text: c.join(" "), from: Math.round(t), to: Math.round(t + len) };
    t += len;
    return out;
  });
}

/**
 * @param video   normalized video from validateVideo()
 * @param voiceSeconds  { [sceneId]: seconds } real (or estimated) narration length; missing = silent scene
 * @param opts { jobDir, assetPrefix }  assetPrefix is where assets/ is served from by Remotion's staticFile
 */
export function buildProps(video, voiceSeconds, { jobDir } = {}) {
  const [width, height] = FORMATS[video.format];
  let cursor = 0;
  const scenes = video.scenes.map((s, i) => {
    const voice = voiceSeconds[s.id] ?? 0;
    const last = i === video.scenes.length - 1;
    const lead = s.type === "title" ? 20 : 12;
    const tail = last ? 48 : 24;
    const voiceFrames = Math.round(voice * FPS);
    let durationFrames = voice > 0 ? Math.max(75, lead + voiceFrames + tail) : Math.round((s.duration ?? 3.5) * FPS);
    // an animation needs time to play: at least its own duration (default 10 s), even if the narration is shorter
    if (s.type === "animate") durationFrames = Math.max(durationFrames, Math.round((s.duration ?? 10) * FPS));
    // the logo flight needs time to play: at least its own duration (default 9 s)
    if (s.type === "logos3d") durationFrames = Math.max(durationFrames, Math.round((s.duration ?? 9) * FPS));
    // a product shot needs time for its camera move and light sweep: at least its own duration (default 6 s)
    if (s.type === "product") durationFrames = Math.max(durationFrames, Math.round((s.duration ?? 6) * FPS));
    // a countdown needs one beat per number (24 frames, see COUNTDOWN_STEP in effects.tsx) plus time for the title
    if (s.type === "countdown") durationFrames = Math.max(durationFrames, lead + (s.count ?? 3) * 24 + (s.title ? 66 : 24));
    // a video clip plays for its own length (from "start", at most 20 s) unless "duration" says otherwise; narration can make the scene longer
    let videoFrames = 0;
    if (s.type === "clip" && jobDir) {
      const total = probeMedia(path.join(jobDir, "assets", s.video))?.seconds ?? 0;
      const avail = Math.max(1, total - (s.start ?? 0));
      if (s.duration === undefined) durationFrames = Math.max(durationFrames, Math.round(Math.min(20, avail) * FPS));
      videoFrames = Math.max(1, Math.round(Math.min(avail, durationFrames / FPS) * FPS));
    }
    const { narration, duration, video: clipFile, start: clipStart, pieces: piecesMode, ...rest } = s;
    const sc = {
      ...rest,
      startFrame: cursor,
      durationFrames,
      leadFrames: lead,
      voiceFrames,
      caption: voice > 0 ? captionChunks(narration, lead, lead + voiceFrames) : [],
    };
    if (s.image && jobDir) {
      const size = imageSize(path.join(jobDir, "assets", s.image));
      if (size) {
        sc.imageW = size.w;
        sc.imageH = size.h;
      }
      sc.image = `assets/${s.image}`;
    }
    if (s.type === "logos3d") sc.pieceMode = piecesMode ?? "letters";
    if (s.type === "clip") Object.assign(sc, { video: `assets/${clipFile}`, videoStart: clipStart ?? 0, videoFrames });
    cursor += durationFrames;
    return sc;
  });
  const brand = { ...video.brand };
  if (brand.logo && jobDir) {
    const size = imageSize(path.join(jobDir, "assets", brand.logo));
    if (size) {
      brand.logoW = size.w;
      brand.logoH = size.h;
    }
    brand.logo = `assets/${brand.logo}`;
  }
  return {
    width,
    height,
    fps: FPS,
    durationInFrames: cursor,
    theme: video.theme,
    ...(video.accent ? { accent: video.accent } : {}),
    brand,
    captions: video.captions,
    scenes,
  };
}

export function toSrt(props) {
  const f2t = (f) => {
    const ms = Math.round((f / props.fps) * 1000);
    const p = (n, l = 2) => String(n).padStart(l, "0");
    return `${p(Math.floor(ms / 3600000))}:${p(Math.floor((ms % 3600000) / 60000))}:${p(Math.floor((ms % 60000) / 1000))},${p(ms % 1000, 3)}`;
  };
  let n = 1;
  const lines = [];
  for (const s of props.scenes) {
    for (const c of s.caption) lines.push(`${n++}\n${f2t(s.startFrame + c.from)} --> ${f2t(s.startFrame + c.to)}\n${c.text}\n`);
  }
  return lines.join("\n");
}
