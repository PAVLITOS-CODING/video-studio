// "animate" scenes: a photo of a sign/logo whose letters come alive (cartoon characters or bouncing letters).
//   1. Claude looks at the photo and says where each letter / word is          (the only AI step, cached)
//   2. sign_cut.py   cuts the letters out of the photo and paints the empty wall  (OpenCV, CPU)
//   3. letters_alive.py animates them into a clip                                 (OpenCV, CPU)
// The clip is then placed in the video like any other scene (see AnimateBlock in the Remotion project).
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT, TTS_PY } from "./env.mjs";

export const ANIMATE_VERSION = 1; // bump when the Python engine changes in a way that should redo cached clips
const FPS = 30;
const PY_DIR = path.join(ROOT, "studio", "py");

const sha = (...parts) => {
  const h = crypto.createHash("sha1");
  for (const p of parts) h.update(Buffer.isBuffer(p) ? p : String(p));
  return h.digest("hex").slice(0, 16);
};
const readIf = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim() : null);

function run(cmd, args, { onLine = () => {} } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let tail = "";
    const feed = (d) => {
      const s = d.toString();
      tail = (tail + s).slice(-3000);
      s.split(/\r?\n/).forEach((l) => l && onLine(l));
    };
    p.stdout.on("data", feed);
    p.stderr.on("data", feed);
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(tail) : reject(new Error(`${path.basename(cmd)} failed (exit ${code}):\n${tail.slice(-1200)}`))));
  });
}

// ------------------------------------------------------------------ 1. Claude looks at the photo
const LOCATE_INSTRUCTION = "Follow the instructions on stdin exactly. Use the Read tool only to look at photo.jpg. Reply with ONLY the JSON object, no explanation, no code fence.";

function locatePrompt(direction) {
  return [
    "Use the Read tool to look at the image photo.jpg in the current folder. It is a photo that contains lettering (a shop sign, a logo, a poster title...).",
    direction ? `The person who wants the animation says: "${direction}" (it may be in any language).` : "No special request: animate the main sign / logo lettering.",
    "",
    "Find the letters that should be animated and return ONLY this JSON:",
    '{"effect":"characters","bars":2,"groups":[{"text":"T","box":[x0,y0,x1,y1]}, ...]}',
    "",
    "Rules:",
    "- Coordinates are NORMALIZED to 0-1000 relative to the whole image (x0,y0 = top-left, x1,y1 = bottom-right). Boxes must be tight around the letters, including their dark side faces / shadows.",
    "- One group per INDIVIDUAL big letter of the main name (text = that single letter). Smaller text lines: one group per WORD or short phrase (text = the words, e.g. \"NUTS\", \"EST. 1985\").",
    "- Only letters that are on a plain wall/background and are mounted or printed there. Skip text on products, windows, banners and anything blurry.",
    '- "bars" = number of decorative solid bars/underlines that belong to the logo (0 if none).',
    '- "effect": "characters" if the person wants the letters to look alive / like cartoon characters / with faces, arms and legs; "bounce" if they only want the letters to move, jump or bounce. If unsure use "characters".',
    "- At most 40 groups.",
  ].join("\n");
}

export function parseLocate(text) {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a < 0 || b <= a) return { errors: ["The answer did not contain a JSON object."] };
  let raw;
  try {
    raw = JSON.parse(text.slice(a, b + 1));
  } catch (e) {
    return { errors: [`The answer was not valid JSON: ${e.message}`] };
  }
  const errors = [];
  if (!Array.isArray(raw.groups) || raw.groups.length < 1 || raw.groups.length > 40) errors.push('"groups" must be a list of 1-40 items.');
  const groups = [];
  (raw.groups ?? []).forEach((g, i) => {
    const text_ = typeof g?.text === "string" ? g.text.trim() : "";
    const box = g?.box;
    if (!text_ || text_.length > 30) return errors.push(`groups[${i}]: "text" must be the letter or words (1-30 characters).`);
    if (!Array.isArray(box) || box.length !== 4 || !box.every((n) => Number.isFinite(n) && n >= 0 && n <= 1000)) return errors.push(`groups[${i}] (${text_}): "box" must be [x0,y0,x1,y1] with numbers 0-1000.`);
    if (box[2] - box[0] < 5 || box[3] - box[1] < 5) return errors.push(`groups[${i}] (${text_}): the box is too small.`);
    groups.push({ text: text_, box });
  });
  const bars = raw.bars === undefined ? 0 : Number(raw.bars);
  if (!Number.isInteger(bars) || bars < 0 || bars > 4) errors.push('"bars" must be a whole number from 0 to 4.');
  const effect = ["characters", "bounce"].includes(raw.effect) ? raw.effect : "characters";
  return errors.length ? { errors } : { groups, bars, effect };
}

/** Asks Claude (the person's own login) to find the letters. Two retries with the error list if the answer is unusable. */
export async function locateLetters(photoPath, direction, { onStatus = () => {} } = {}) {
  const { callClaude } = await import("./brain.mjs"); // loaded here to avoid a circular import
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-look-"));
  try {
    // a modest JPEG: fast for Claude to read, and coordinates are normalized so size does not matter
    await run("ffmpeg", ["-y", "-v", "error", "-i", photoPath, "-vf", "scale='min(1600,iw)':-2", "-q:v", "3", path.join(dir, "photo.jpg")]);
    let prompt = locatePrompt(direction);
    let last = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      const text = await callClaude(prompt, { instruction: LOCATE_INSTRUCTION, args: ["--allowedTools", "Read"], cwd: dir, timeoutMs: 300000 });
      const r = parseLocate(text);
      if (!r.errors) return r;
      last = r.errors.join("; ");
      onStatus(`Looking at the photo again (attempt ${attempt + 2})`);
      prompt = `${locatePrompt(direction)}\n\nYour previous answer had these problems:\n- ${r.errors.join("\n- ")}\nReturn the corrected JSON only.`;
    }
    throw new Error(`Claude could not find the letters in the photo (${last}). Try a clearer photo or describe which text to animate.`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------------ 2 + 3. cut and animate (cached)
function groupsFile(located, photoAbs) {
  const seen = new Map();
  const groups = located.groups.map((g, i) => {
    const single = [...g.text].length === 1;
    const safe = g.text.replace(/[^A-Za-z0-9]/g, "") || "x";
    const n = (seen.get(safe) ?? 0) + 1;
    seen.set(safe, n);
    return { name: `g${String(i + 1).padStart(2, "0")}_${safe}${n > 1 ? n : ""}`.slice(0, 40), label: g.text, kind: single ? "letter" : "word", box: g.box };
  });
  return { photo: photoAbs, units: "norm", bars: located.bars, groups };
}

/**
 * Makes sure every animate scene has either a finished clip (mode "build") or a still picture (mode "preview"),
 * copies it into the job's public assets and records it on the scene as `clip` / `poster`.
 */
export async function prepareAnimations(props, jobDir, pub, emit, { mode = "build" } = {}) {
  const scenes = props.scenes.filter((s) => s.type === "animate");
  if (!scenes.length) return;
  fs.mkdirSync(path.join(pub, "assets", "_animate"), { recursive: true });
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const label = scenes.length > 1 ? ` (animation ${i + 1} of ${scenes.length})` : "";
    const step = (frac, msg) => emit({ stage: "animate", pct: (i + frac) / scenes.length, msg: msg + label });
    if (!s.image) throw new Error(`Scene "${s.id}" (animate) has no photo.`);
    const photo = path.join(jobDir, s.image);
    const dir = path.join(jobDir, "work", "animate", s.id);
    fs.mkdirSync(dir, { recursive: true });
    const seconds = Math.round((s.durationFrames / FPS) * 10) / 10;
    const direction = s.direction ?? "";

    // 1. where are the letters?
    const locKey = sha(fs.readFileSync(photo), direction, s.effect ?? "auto", "loc", ANIMATE_VERSION);
    const gfile = path.join(dir, "groups.json");
    const efile = path.join(dir, "effect.txt");
    if (readIf(path.join(dir, "groups.key")) !== locKey || !fs.existsSync(gfile)) {
      step(0.02, "Claude is looking at the photo to find the letters");
      const located = await locateLetters(photo, direction, { onStatus: (m) => step(0.05, m) });
      fs.writeFileSync(gfile, JSON.stringify(groupsFile(located, photo), null, 1));
      fs.writeFileSync(efile, located.effect);
      fs.writeFileSync(path.join(dir, "groups.key"), locKey);
    }
    const effect = !s.effect || s.effect === "auto" ? readIf(efile) || "characters" : s.effect;

    // 2. cut the letters out and clean the wall
    const cutKey = sha(locKey, readIf(gfile), "cut", ANIMATE_VERSION);
    if (readIf(path.join(dir, "cut.key")) !== cutKey || !fs.existsSync(path.join(dir, "cut", "plate.png"))) {
      step(0.12, "Cutting the letters out of the photo");
      await run(TTS_PY, ["-I", path.join(PY_DIR, "sign_cut.py"), dir]);
      fs.writeFileSync(path.join(dir, "cut.key"), cutKey);
    }

    // 3a. storyboard: one picture
    const target = path.join(pub, "assets", "_animate");
    if (mode === "preview") {
      const posterKey = sha(cutKey, seconds, effect, "poster");
      const pfile = path.join(dir, "poster.png");
      if (readIf(path.join(dir, "poster.key")) !== posterKey || !fs.existsSync(pfile)) {
        step(0.4, "Drawing a sample picture");
        await run(TTS_PY, ["-I", path.join(PY_DIR, "letters_alive.py"), dir, "--seconds", String(seconds), "--effect", effect, "--poster-at", String(Math.min(seconds * 0.55, 6)), "--poster-out", pfile]);
        fs.writeFileSync(path.join(dir, "poster.key"), posterKey);
      }
      fs.copyFileSync(pfile, path.join(target, `${s.id}.png`));
      s.poster = `assets/_animate/${s.id}.png`;
      step(1, "Sample picture ready");
      continue;
    }

    // 3b. the real clip
    const clipKey = sha(cutKey, seconds, effect, "clip", FPS);
    const cfile = path.join(dir, "clip.mp4");
    if (readIf(path.join(dir, "clip.key")) !== clipKey || !fs.existsSync(cfile)) {
      step(0.15, "Animating the letters");
      await run(TTS_PY, ["-I", path.join(PY_DIR, "letters_alive.py"), dir, "--seconds", String(seconds), "--fps", String(FPS), "--blur", "2", "--effect", effect, "--out", cfile], {
        onLine: (l) => {
          const m = l.match(/^progress ([\d.]+)/);
          if (m) step(0.15 + 0.85 * parseFloat(m[1]), `Animating the letters ${Math.round(parseFloat(m[1]) * 100)}%`);
        },
      });
      fs.writeFileSync(path.join(dir, "clip.key"), clipKey);
    } else step(1, "Animation unchanged, reusing it");
    fs.copyFileSync(cfile, path.join(target, `${s.id}.mp4`));
    s.clip = `assets/_animate/${s.id}.mp4`;
    step(1, "Animation ready");
  }
}
