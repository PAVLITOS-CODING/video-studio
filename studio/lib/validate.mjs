// Validates and normalizes a video.json. Messages are written so that an LLM (or a person) can fix the problem
// from the message alone, so keep them specific: where, what is wrong, what is allowed.
import fs from "node:fs";
import path from "node:path";
import { musicGeneratorReady } from "./music.mjs";

export const FORMATS = { "16:9": [1920, 1080], "9:16": [1080, 1920], "1:1": [1080, 1080] };
export const THEMES = ["warm-light", "night", "clean-blue", "tsavalos"];
export const SCENE_TYPES = ["title", "section", "bullets", "image", "animate", "clip", "logos3d", "stat", "steps", "compare", "quote", "cta", "checklist", "notifications", "toggles", "graph", "word", "countdown", "product"];
export const WORD_STYLES = ["slam", "strike", "confetti", "neon", "stamp"];
export const MOVES = ["orbit", "push", "rise", "float"]; // product scene camera moves
export const EFFECTS = ["auto", "characters", "bounce"];
export const PIECES = ["letters", "whole", "sign"];
export const DEFAULT_VOICE = "af_heart";
export const FINISH_LOOKS = ["clean", "film", "glow"]; // see lib/finish.mjs

const TOP_KEYS = ["title", "format", "theme", "accent", "brand", "voice", "speed", "music", "captions", "finish", "scenes"];
const SCENE_KEYS = {
  title: ["eyebrow", "title", "subtitle"],
  section: ["eyebrow", "title", "subtitle", "value"],
  bullets: ["eyebrow", "title", "subtitle", "items"],
  image: ["eyebrow", "title", "subtitle", "image", "label", "ring"],
  animate: ["image", "effect", "direction"],
  clip: ["eyebrow", "title", "video", "start"],
  logos3d: ["title", "image", "pieces", "direction"],
  stat: ["eyebrow", "title", "subtitle", "value", "label", "note"],
  steps: ["eyebrow", "title", "subtitle", "steps"],
  compare: ["eyebrow", "title", "subtitle", "left", "right"],
  quote: ["text", "author"],
  cta: ["title", "subtitle", "button", "url"],
  checklist: ["eyebrow", "title", "subtitle", "items"],
  notifications: ["eyebrow", "title", "subtitle", "app", "items"],
  toggles: ["eyebrow", "title", "subtitle", "items"],
  graph: ["eyebrow", "title", "subtitle", "from", "to", "label", "note"],
  word: ["word", "style", "subtitle"],
  countdown: ["eyebrow", "count", "title", "subtitle"],
  product: ["eyebrow", "title", "subtitle", "image", "move"],
};
const COMMON = ["id", "type", "narration", "duration"];

const isStr = (v) => typeof v === "string" && v.trim().length > 0;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

/** @returns {{errors: string[], warnings: string[], video: object|null}} */
export function validateVideo(raw, { jobDir } = {}) {
  const errors = [];
  const warnings = [];
  const err = (m) => errors.push(m);
  const warn = (m) => warnings.push(m);

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { errors: ["The file must contain one JSON object."], warnings, video: null };
  }
  for (const k of Object.keys(raw)) if (!TOP_KEYS.includes(k)) warn(`Unknown top-level key "${k}" is ignored. Allowed: ${TOP_KEYS.join(", ")}.`);

  const v = {
    title: isStr(raw.title) ? raw.title.trim() : "Untitled video",
    format: raw.format ?? "16:9",
    theme: raw.theme ?? "warm-light",
    accent: raw.accent,
    brand: raw.brand ?? {},
    voice: raw.voice ?? DEFAULT_VOICE,
    speed: raw.speed ?? 1.0,
    music: raw.music ?? true,
    captions: raw.captions ?? true,
    finish: raw.finish ?? false,
    scenes: [],
  };
  if (!isStr(raw.title)) warn('"title" (the project name) is missing; using "Untitled video".');
  if (!FORMATS[v.format]) err(`"format" must be one of ${Object.keys(FORMATS).join(", ")} (got ${JSON.stringify(v.format)}).`);
  if (!THEMES.includes(v.theme)) err(`"theme" must be one of ${THEMES.join(", ")} (got ${JSON.stringify(v.theme)}).`);
  if (v.accent !== undefined && !(typeof v.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(v.accent))) err('"accent" must be a hex colour like "#FF6A1F".');
  if (typeof v.brand !== "object" || Array.isArray(v.brand)) err('"brand" must be an object like {"name": "Acme", "logo": "logo.png"}.');
  else {
    if (v.brand.name !== undefined && !isStr(v.brand.name)) err('"brand.name" must be text.');
    if (v.brand.logo !== undefined) {
      if (!isStr(v.brand.logo)) err('"brand.logo" must be a file name from the job\'s assets folder.');
      else if (jobDir && !fs.existsSync(path.join(jobDir, "assets", v.brand.logo))) {
        warn(`Logo "${v.brand.logo}" was not found in assets/; the brand name is used instead.`);
        delete v.brand.logo;
      }
    }
  }
  if (!(typeof v.voice === "string" && /^(af|am|bf|bm)_[a-z]+$/.test(v.voice))) err(`"voice" must look like "af_heart" (af/am = US female/male, bf/bm = UK female/male).`);
  if (!isNum(v.speed) || v.speed < 0.7 || v.speed > 1.3) err('"speed" must be a number between 0.7 and 1.3.');
  if (v.music && typeof v.music === "object" && !Array.isArray(v.music)) {
    const m = v.music;
    const extra = Object.keys(m).filter((k) => !["style", "bpm", "seed"].includes(k));
    if (extra.length) err(`"music" (generated) only takes "style", "bpm" and "seed" (unknown: ${extra.join(", ")}).`);
    if (!(isStr(m.style) && m.style.trim().length >= 3 && m.style.length <= 300)) err('"music.style" must describe the music in 3-300 characters, e.g. "upbeat light electronic, warm pads".');
    if (m.bpm !== undefined && !(Number.isInteger(m.bpm) && m.bpm >= 60 && m.bpm <= 180)) err('"music.bpm" must be a whole number between 60 and 180.');
    if (m.seed !== undefined && !(Number.isInteger(m.seed) && m.seed >= 0)) err('"music.seed" must be a whole number of 0 or more.');
  } else if (!(typeof v.music === "boolean" || isStr(v.music))) err('"music" must be true, false, a file name from assets/, or {"style": "...", "bpm": 120} to compose new music.');
  if (typeof v.captions !== "boolean") err('"captions" must be true or false.');
  if (!(v.finish === false || FINISH_LOOKS.includes(v.finish))) err(`"finish" must be false or one of ${FINISH_LOOKS.map((x) => JSON.stringify(x)).join(", ")} (got ${JSON.stringify(v.finish)}).`);

  if (!Array.isArray(raw.scenes) || raw.scenes.length === 0) {
    err('"scenes" must be a list with at least one scene.');
    return { errors, warnings, video: null };
  }
  if (raw.scenes.length > 30) err(`Too many scenes (${raw.scenes.length}); the maximum is 30.`);

  const seen = new Set();
  raw.scenes.forEach((sc, i) => {
    const at = `scenes[${i}]`;
    if (!sc || typeof sc !== "object" || Array.isArray(sc)) return err(`${at}: must be an object.`);
    if (!SCENE_TYPES.includes(sc.type)) return err(`${at}: "type" must be one of ${SCENE_TYPES.join(", ")} (got ${JSON.stringify(sc.type)}).`);
    const t = sc.type;
    const w = `${at} (${t})`;
    for (const k of Object.keys(sc)) if (!COMMON.includes(k) && !SCENE_KEYS[t].includes(k)) warn(`${w}: key "${k}" is not used by this scene type and is ignored.`);

    const out = { type: t, id: isStr(sc.id) ? sc.id.trim() : `s${i + 1}` };
    if (seen.has(out.id)) err(`${w}: duplicate id "${out.id}".`);
    seen.add(out.id);
    if (!/^[a-zA-Z0-9_-]+$/.test(out.id)) err(`${w}: "id" may only contain letters, digits, - and _.`);

    if (sc.narration !== undefined) {
      if (typeof sc.narration !== "string") err(`${w}: "narration" must be text.`);
      else {
        out.narration = sc.narration.trim();
        if (out.narration.length > 480) warn(`${w}: narration is ${out.narration.length} characters; split it into two scenes (aim for under 300).`);
      }
    }
    if (sc.duration !== undefined) {
      if (!isNum(sc.duration) || sc.duration < 1 || sc.duration > 30) err(`${w}: "duration" must be a number of seconds between 1 and 30.`);
      else out.duration = sc.duration;
    }
    if (!out.narration && out.duration === undefined && t !== "animate" && t !== "clip" && t !== "logos3d" && t !== "countdown" && t !== "product") warn(`${w}: no narration and no duration; the scene lasts 3.5 seconds.`);
    if (t === "animate" && out.duration !== undefined && out.duration < 8) warn(`${w}: animations look best at 8 to 14 seconds; a shorter "duration" makes the letters rush.`);

    const text = (k, { required = false, max = 90 } = {}) => {
      const val = sc[k];
      if (val === undefined || val === null || val === "") {
        if (required) err(`${w}: "${k}" is required.`);
        return;
      }
      if (typeof val !== "string") return err(`${w}: "${k}" must be text.`);
      if (val.length > max) warn(`${w}: "${k}" is ${val.length} characters (recommended max ${max}); it may not fit on screen.`);
      out[k] = val.trim();
    };
    const list = (k, min, max, maxLen = 80) => {
      const val = sc[k];
      if (!Array.isArray(val) || val.length < min || val.length > max || !val.every(isStr)) return err(`${w}: "${k}" must be a list of ${min}-${max} short texts.`);
      val.forEach((x) => x.length > maxLen && warn(`${w}: an entry in "${k}" is ${x.length} characters (recommended max ${maxLen}).`));
      out[k] = val.map((x) => x.trim());
    };
    text("eyebrow", { max: 40 });

    switch (t) {
      case "title":
        text("title", { required: true, max: 70 });
        text("subtitle", { max: 120 });
        break;
      case "section":
        text("title", { required: true, max: 60 });
        text("subtitle", { max: 120 });
        text("value", { max: 4 });
        break;
      case "bullets":
        text("title", { max: 70 });
        text("subtitle", { max: 120 });
        list("items", 1, 6);
        break;
      case "image": {
        text("title", { max: 70 });
        text("subtitle", { max: 120 });
        text("label", { max: 90 });
        if (!isStr(sc.image)) err(`${w}: "image" must be a file name from the job's assets folder.`);
        else if (jobDir && !fs.existsSync(path.join(jobDir, "assets", sc.image))) {
          warn(`${w}: image "${sc.image}" was not found in assets/; a placeholder is shown instead.`);
        } else out.image = sc.image;
        if (sc.ring !== undefined) {
          if (!Array.isArray(sc.ring) || sc.ring.length !== 4 || !sc.ring.every((n) => isNum(n) && n >= 0 && n <= 100)) err(`${w}: "ring" must be [x, y, width, height] in percent (0-100) of the image.`);
          else out.ring = sc.ring;
        }
        break;
      }
      case "animate": {
        text("direction", { max: 600 });
        if (!isStr(sc.image)) err(`${w}: "image" must be the file name of the photo (from the job's assets folder) that contains the lettering.`);
        else if (jobDir && !fs.existsSync(path.join(jobDir, "assets", sc.image))) err(`${w}: photo "${sc.image}" was not found in assets/. An animation needs the real photo.`);
        else out.image = sc.image;
        const effect = sc.effect ?? "auto";
        if (!EFFECTS.includes(effect)) err(`${w}: "effect" must be one of ${EFFECTS.join(", ")} (got ${JSON.stringify(sc.effect)}).`);
        else out.effect = effect;
        break;
      }
      case "clip": {
        text("title", { max: 70 });
        if (!isStr(sc.video)) err(`${w}: "video" must be the file name of a video from the job's assets folder.`);
        else if (jobDir && !fs.existsSync(path.join(jobDir, "assets", sc.video))) err(`${w}: video "${sc.video}" was not found in assets/.`);
        else out.video = sc.video;
        if (sc.start !== undefined) {
          if (!isNum(sc.start) || sc.start < 0) err(`${w}: "start" must be the second of the video where the clip begins (0 or more).`);
          else out.start = sc.start;
        }
        break;
      }
      case "logos3d": {
        text("title", { max: 70 });
        if (!isStr(sc.image)) err(`${w}: "image" must be the file name of the logo picture (from the job's assets folder).`);
        else if (jobDir && !fs.existsSync(path.join(jobDir, "assets", sc.image))) err(`${w}: logo "${sc.image}" was not found in assets/. The 3D scene needs the real logo picture.`);
        else out.image = sc.image;
        const pieces = sc.pieces ?? "letters";
        if (sc.direction !== undefined) text("direction", { max: 300 });
        if (!PIECES.includes(pieces)) err(`${w}: "pieces" must be one of ${PIECES.join(", ")} (got ${JSON.stringify(sc.pieces)}).`);
        else out.pieces = pieces;
        if (out.duration !== undefined && out.duration < 6) warn(`${w}: the flight needs about 6 to 12 seconds; a shorter "duration" makes it rush.`);
        break;
      }
      case "product": {
        text("title", { max: 60 });
        text("subtitle", { max: 90 });
        if (!isStr(sc.image)) err(`${w}: "image" must be the file name of the product photo (from the job's assets folder).`);
        else if (jobDir && !fs.existsSync(path.join(jobDir, "assets", sc.image))) err(`${w}: product photo "${sc.image}" was not found in assets/. The product scene needs the real photo.`);
        else out.image = sc.image;
        const mv = sc.move ?? "orbit";
        if (!MOVES.includes(mv)) err(`${w}: "move" must be one of ${MOVES.join(", ")} (got ${JSON.stringify(sc.move)}).`);
        else out.move = mv;
        if (out.duration !== undefined && out.duration < 4) warn(`${w}: the camera move needs at least 4 seconds; a shorter "duration" makes it rush.`);
        break;
      }
      case "stat":
        text("value", { required: true, max: 14 });
        text("label", { required: true, max: 70 });
        text("note", { max: 160 });
        break;
      case "steps": {
        text("title", { max: 70 });
        const st = sc.steps;
        if (!Array.isArray(st) || st.length < 2 || st.length > 5) err(`${w}: "steps" must be a list of 2-5 steps like {"title": "...", "text": "..."}.`);
        else {
          out.steps = [];
          st.forEach((s2, j) => {
            if (!s2 || !isStr(s2.title)) return err(`${w}: steps[${j}] needs a "title".`);
            if (s2.title.length > 50) warn(`${w}: steps[${j}].title is long (recommended max 50).`);
            if (s2.text && s2.text.length > 110) warn(`${w}: steps[${j}].text is long (recommended max 110).`);
            out.steps.push({ title: s2.title.trim(), ...(isStr(s2.text) ? { text: s2.text.trim() } : {}) });
          });
        }
        break;
      }
      case "compare": {
        text("title", { max: 70 });
        for (const side of ["left", "right"]) {
          const d = sc[side];
          if (!d || !isStr(d.title) || !Array.isArray(d.items) || d.items.length < 1 || d.items.length > 5 || !d.items.every(isStr)) err(`${w}: "${side}" must be {"title": "...", "items": [1-5 short texts]}.`);
          else out[side] = { title: d.title.trim(), items: d.items.map((x) => x.trim()) };
        }
        break;
      }
      case "quote":
        text("text", { required: true, max: 180 });
        text("author", { max: 60 });
        break;
      case "cta":
        text("title", { required: true, max: 60 });
        text("subtitle", { max: 120 });
        text("button", { max: 30 });
        text("url", { max: 60 });
        break;
      case "checklist":
      case "toggles":
        text("title", { max: 70 });
        text("subtitle", { max: 120 });
        list("items", 2, 6, t === "toggles" ? 45 : 60);
        break;
      case "notifications":
        text("title", { max: 70 });
        text("subtitle", { max: 120 });
        text("app", { max: 30 });
        list("items", 1, 5, 90);
        break;
      case "graph": {
        text("title", { max: 70 });
        text("subtitle", { max: 120 });
        text("label", { max: 60 });
        text("note", { max: 160 });
        for (const k of ["from", "to"]) {
          if (sc[k] === undefined) continue;
          if (!(isStr(sc[k]) && /^[^\d-]*-?[\d.,]+.{0,4}$/.test(sc[k].trim()))) err(`${w}: "${k}" must be a number written as text, like "12K", "59%", "$1,200" (got ${JSON.stringify(sc[k])}).`);
          else out[k] = sc[k].trim();
        }
        if (sc.to === undefined) err(`${w}: "to" (the number the graph climbs to, as text like "59%") is required.`);
        break;
      }
      case "word": {
        text("word", { required: true, max: 18 });
        text("subtitle", { max: 80 });
        const style = sc.style ?? "slam";
        if (!WORD_STYLES.includes(style)) err(`${w}: "style" must be one of ${WORD_STYLES.join(", ")} (got ${JSON.stringify(sc.style)}).`);
        else out.style = style;
        break;
      }
      case "countdown": {
        text("title", { max: 50 });
        text("subtitle", { max: 120 });
        const count = sc.count ?? 3;
        if (!Number.isInteger(count) || count < 2 || count > 10) err(`${w}: "count" must be a whole number from 2 to 10 (got ${JSON.stringify(sc.count)}).`);
        else out.count = count;
        break;
      }
    }
    v.scenes.push(out);
  });

  if (v.scenes.length && v.scenes[0].type !== "title" && v.scenes[0].type !== "logos3d") warn('The first scene is usually a "title" scene.');
  if (v.scenes.length > 1 && v.scenes[v.scenes.length - 1].type !== "cta") warn('The last scene is usually a "cta" (call to action) scene.');

  if (typeof v.music === "string" && jobDir && !fs.existsSync(path.join(jobDir, "assets", v.music))) {
    warn(`Music file "${v.music}" was not found in assets/; the default music is used.`);
    v.music = true;
  }
  if (v.music && typeof v.music === "object" && !errors.length && !musicGeneratorReady()) {
    warn('The music generator (ACE-Step) is not installed on this PC, so the default music is used. Install it with scripts\\install-ace-step.ps1.');
  }
  return { errors, warnings, video: errors.length ? null : v };
}
