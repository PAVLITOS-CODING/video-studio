// "animate" scenes: a photo that comes alive, directed by the person's own words.
//   1. Claude looks at the photo and the request and writes a motion plan                (the only AI step, cached)
//      (which lettering / objects move and how, a camera move, overlay effects like sparkles or snow)
//   2. sign_cut.py   cuts the letters and objects out of the photo and paints over the gaps (OpenCV, CPU)
//   3. letters_alive.py  animates them into a clip                                          (OpenCV, CPU)
// The clip is then placed in the video like any other scene (see AnimateBlock in the Remotion project).
// Nothing here generates new pixels: it moves, bends and decorates what is already in the photo.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT, TTS_PY } from "./env.mjs";

export const ANIMATE_VERSION = 2; // bump when the Python engine changes in a way that should redo cached clips
export const MOTIONS = ["bounce", "float", "sway", "swing", "pulse", "spin", "wiggle"];
export const CAMERA_MOVES = ["push-in", "pull-out", "pan-left", "pan-right", "none"];
export const OVERLAY_TYPES = ["sparkles", "snow", "rain", "confetti", "hearts", "bubbles", "lightsweep"];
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

// ------------------------------------------------------------------ 1. Claude looks at the photo and plans the motion
const LOCATE_INSTRUCTION = "Follow the instructions on stdin exactly. Use the Read tool only to look at photo.jpg. Reply with ONLY the JSON object, no explanation, no code fence.";

function locatePrompt(direction) {
  return [
    "You direct the motion for a tool that animates a PHOTO on an ordinary computer, without AI video generation.",
    "Use the Read tool to look at the image photo.jpg in the current folder.",
    direction ? `The person asks (any language): "${direction}"` : "The person gave no special request: animate the main lettering / logo if there is one, otherwise the most important object.",
    "",
    "What the tool CAN do: (a) lettering: every letter is cut out of the photo and can come alive as a cartoon character (eyes, arms, legs) or just bounce; (b) any other object: it is cut out by its box and moves (bounce, float, sway, swing, pulse, spin, wiggle) and can also become a cartoon character; (c) a camera move over the whole photo; (d) overlay effects: sparkles, snow, rain, confetti, hearts, bubbles, lightsweep.",
    "What it CANNOT do: invent new pixels, change a person's pose or expression, make anything walk away or turn in real 3D, or add objects that are not in the photo (except the overlay particles).",
    "",
    "Return ONLY this JSON (leave out lists you do not need):",
    '{"summary":"1-2 sentences, in the person\'s language, saying what will happen","limits":"empty, or what was asked but cannot be done and what you do instead (same language)",',
    ' "effect":"characters","bars":0,',
    ' "groups":[{"text":"T","box":[x0,y0,x1,y1]}],',
    ' "objects":[{"label":"lamp","box":[x0,y0,x1,y1],"motion":"swing","character":false}],',
    ' "camera":{"move":"push-in","amount":1},',
    ' "overlays":[{"type":"sparkles","intensity":0.6}]}',
    "",
    "Rules:",
    "- Coordinates are NORMALIZED 0-1000 relative to the whole image (x0,y0 = top-left, x1,y1 = bottom-right). Boxes must be tight around the thing, including its dark side faces / shadow.",
    '- "groups" = lettering to animate. One group per INDIVIDUAL big letter of the main name (text = that single letter); smaller text: one group per WORD or short phrase. Only lettering mounted or printed on a plain wall/background. "bars" = number of decorative solid bars that belong to the logo. "effect": "characters" if the person wants the letters alive / like cartoon characters / with faces, arms and legs; "bounce" if they only want them to move or jump.',
    '- "objects" = things other than lettering (at most 6, one box each, tight). "motion": bounce (jump), float (hover), sway (dance/rock side to side), swing (hangs and swings like a pendulum), pulse (breathe/heartbeat), spin (turns side to side), wiggle (shake). "character": true if the person wants it alive / with a face / cartoon character.',
    '- "camera": move is one of push-in, pull-out, pan-left, pan-right, none; amount 0.3-1.5. Unless the person says otherwise use a gentle push-in (amount 1).',
    '- "overlays": at most 3 of sparkles, snow, rain, confetti, hearts, bubbles, lightsweep; intensity 0.1-1. Add them only if asked or clearly fitting the mood the person described.',
    "- Do only what the person asked for. Do not animate things they did not mention.",
    "- If the request cannot be done as asked, do the nearest thing that works and explain in \"limits\".",
  ].join("\n");
}

const isBox = (b) => Array.isArray(b) && b.length === 4 && b.every((n) => Number.isFinite(n) && n >= 0 && n <= 1000);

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
  const groups = [];
  const rawGroups = raw.groups ?? [];
  if (!Array.isArray(rawGroups) || rawGroups.length > 40) errors.push('"groups" must be a list of at most 40 items.');
  else
    rawGroups.forEach((g, i) => {
      const txt = typeof g?.text === "string" ? g.text.trim() : "";
      if (!txt || txt.length > 30) return errors.push(`groups[${i}]: "text" must be the letter or words (1-30 characters).`);
      if (!isBox(g.box)) return errors.push(`groups[${i}] (${txt}): "box" must be [x0,y0,x1,y1] with numbers 0-1000.`);
      if (g.box[2] - g.box[0] < 5 || g.box[3] - g.box[1] < 5) return errors.push(`groups[${i}] (${txt}): the box is too small.`);
      groups.push({ text: txt, box: g.box });
    });

  const objects = [];
  const rawObjects = raw.objects ?? [];
  if (!Array.isArray(rawObjects) || rawObjects.length > 6) errors.push('"objects" must be a list of at most 6 items.');
  else
    rawObjects.forEach((o, i) => {
      const label = typeof o?.label === "string" ? o.label.trim().slice(0, 30) : "";
      if (!label) return errors.push(`objects[${i}]: "label" is required.`);
      if (!isBox(o.box)) return errors.push(`objects[${i}] (${label}): "box" must be [x0,y0,x1,y1] with numbers 0-1000.`);
      if (o.box[2] - o.box[0] < 8 || o.box[3] - o.box[1] < 8) return errors.push(`objects[${i}] (${label}): the box is too small.`);
      objects.push({ label, box: o.box, motion: MOTIONS.includes(o.motion) ? o.motion : "float", character: o.character === true });
    });

  const bars = raw.bars === undefined ? 0 : Number(raw.bars);
  if (!Number.isInteger(bars) || bars < 0 || bars > 4) errors.push('"bars" must be a whole number from 0 to 4.');

  const cam = raw.camera ?? {};
  const camera = { move: CAMERA_MOVES.includes(cam.move) ? cam.move : "push-in", amount: Math.min(1.5, Math.max(0.3, Number(cam.amount) || 1)) };

  const overlays = [];
  for (const o of Array.isArray(raw.overlays) ? raw.overlays.slice(0, 3) : []) {
    if (OVERLAY_TYPES.includes(o?.type)) overlays.push({ type: o.type, intensity: Math.min(1, Math.max(0.1, Number(o.intensity) || 0.6)) });
  }

  if (!groups.length && !objects.length && !overlays.length && camera.move === "none") errors.push("There is nothing to animate: give at least lettering, an object, an overlay effect or a camera move.");
  if (errors.length) return { errors };
  return {
    summary: typeof raw.summary === "string" ? raw.summary.trim().slice(0, 400) : "",
    limits: typeof raw.limits === "string" ? raw.limits.trim().slice(0, 400) : "",
    effect: raw.effect === "bounce" ? "bounce" : "characters",
    bars: groups.length ? bars : 0,
    groups,
    objects,
    camera,
    overlays,
  };
}

/** Asks Claude (the person's own login) to plan the motion. Two retries with the error list if the answer is unusable. */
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
      onStatus(`Planning the motion again (attempt ${attempt + 2})`);
      prompt = `${locatePrompt(direction)}\n\nYour previous answer had these problems:\n- ${r.errors.join("\n- ")}\nReturn the corrected JSON only.`;
    }
    throw new Error(`Claude could not plan the animation (${last}). Try a clearer photo or describe what should move.`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------------ 2 + 3. cut and animate (cached)
export function groupsFile(plan, photoAbs) {
  const seen = new Map();
  const unique = (base, prefix, i) => {
    const safe = base.replace(/[^A-Za-z0-9]/g, "") || "x";
    const n = (seen.get(prefix + safe) ?? 0) + 1;
    seen.set(prefix + safe, n);
    return `${prefix}${String(i + 1).padStart(2, "0")}_${safe}${n > 1 ? n : ""}`.slice(0, 40);
  };
  const groups = plan.groups.map((g, i) => ({ name: unique(g.text, "g", i), label: g.text, kind: [...g.text].length === 1 ? "letter" : "word", box: g.box }));
  const objects = plan.objects.map((o, i) => ({ name: unique(o.label, "o", i), label: o.label, box: o.box, motion: o.motion, character: o.character }));
  return { photo: photoAbs, units: "norm", bars: plan.bars, groups, objects, camera: plan.camera, overlays: plan.overlays, effect: plan.effect };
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

    // 1. what should move, and how?
    const locKey = sha(fs.readFileSync(photo), direction, s.effect ?? "auto", "loc", ANIMATE_VERSION);
    const gfile = path.join(dir, "groups.json");
    const sfile = path.join(dir, "summary.json");
    if (readIf(path.join(dir, "groups.key")) !== locKey || !fs.existsSync(gfile)) {
      step(0.02, "Claude is looking at the photo and planning the motion");
      const plan = await locateLetters(photo, direction, { onStatus: (m) => step(0.05, m) });
      fs.writeFileSync(gfile, JSON.stringify(groupsFile(plan, photo), null, 1));
      fs.writeFileSync(sfile, JSON.stringify({ summary: plan.summary, limits: plan.limits, effect: plan.effect, letters: plan.groups.length, objects: plan.objects.map((o) => `${o.label} (${o.motion}${o.character ? ", character" : ""})`), camera: plan.camera, overlays: plan.overlays }, null, 1));
      fs.writeFileSync(path.join(dir, "groups.key"), locKey);
    }
    const planned = JSON.parse(fs.readFileSync(gfile, "utf8"));
    const effect = !s.effect || s.effect === "auto" ? planned.effect || "characters" : s.effect;

    // 2. cut the letters / objects out and clean the background
    const cutKey = sha(locKey, readIf(gfile), "cut", ANIMATE_VERSION);
    if (readIf(path.join(dir, "cut.key")) !== cutKey || !fs.existsSync(path.join(dir, "cut", "plate.png"))) {
      step(0.12, "Cutting things out of the photo");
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
      step(0.15, "Animating");
      await run(TTS_PY, ["-I", path.join(PY_DIR, "letters_alive.py"), dir, "--seconds", String(seconds), "--fps", String(FPS), "--blur", "2", "--effect", effect, "--out", cfile], {
        onLine: (l) => {
          const m = l.match(/^progress ([\d.]+)/);
          if (m) step(0.15 + 0.85 * parseFloat(m[1]), `Animating ${Math.round(parseFloat(m[1]) * 100)}%`);
        },
      });
      fs.writeFileSync(path.join(dir, "clip.key"), clipKey);
    } else step(1, "Animation unchanged, reusing it");
    fs.copyFileSync(cfile, path.join(target, `${s.id}.mp4`));
    s.clip = `assets/_animate/${s.id}.mp4`;
    step(1, "Animation ready");
  }
}
