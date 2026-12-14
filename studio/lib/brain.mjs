// The only AI step: Claude (the person's own Claude Code login, no API key) turns a brief into video.json.
// It runs in an empty temp folder so it never loads this repo's notes or skills (cheap and fast).
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT } from "./env.mjs";
import { tmpBrainDir } from "./pipeline.mjs";
import { validateVideo } from "./validate.mjs";

const GUIDE = fs.readFileSync(path.join(ROOT, "studio", "AUTHORING.md"), "utf8");
/** The guide Claude gets: motion design (kind "motion") uses studio/MOTION.md, every other kind AUTHORING.md. */
export function guideFor(kind) {
  return kind === "motion" ? fs.readFileSync(path.join(ROOT, "studio", "MOTION.md"), "utf8") : GUIDE;
}
const INSTRUCTION = "Follow the instructions on stdin exactly. Reply with ONLY the JSON object for video.json: no explanation, no code fence, and do not use any tools.";

/**
 * `instruction` is the short command line text, `args` extra flags (e.g. ["--allowedTools", "Read"] to let Claude look at an image), `cwd` where it runs.
 * On the online server (STUDIO_CLAUDE=api) the same request goes to the Claude API with the studio's API key instead.
 */
export async function callClaude(prompt, { timeoutMs = 240000, instruction = INSTRUCTION, args = [], cwd } = {}) {
  if (process.env.STUDIO_CLAUDE === "api") {
    const { callClaudeApi } = await import("./claudeapi.mjs");
    return callClaudeApi(prompt, { timeoutMs, instruction, args, cwd });
  }
  return new Promise((resolve, reject) => {
    // On Windows `claude` is a .cmd shim, so it needs a shell; the instruction is quoted because the shell splits on spaces.
    const win = process.platform === "win32";
    const p = spawn("claude", ["-p", win ? `"${instruction}"` : instruction, ...args], { cwd: cwd ?? tmpBrainDir(), shell: win, windowsHide: true });
    p.stdin.on("error", () => {});
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      p.kill();
      reject(new Error("Claude took too long to answer. Try again."));
    }, timeoutMs);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", () => {
      clearTimeout(timer);
      reject(new Error("Claude Code is not installed on this PC. Run Install.bat."));
    });
    p.on("close", (code) => {
      clearTimeout(timer);
      const all = `${out}\n${err}`;
      if (/not logged in|please run \/login|invalid api key|authentication|sign in/i.test(all) && code !== 0) {
        return reject(new Error("Claude is not signed in on this PC. Open the Start menu, type CMD, run `claude`, and sign in with your Claude account. Then try again."));
      }
      if (/usage limit|limit reached|rate limit/i.test(all) && code !== 0) {
        return reject(new Error("Your Claude usage limit is reached for now. Try again later (the limit resets every few hours)."));
      }
      if (code !== 0 && !out.trim()) return reject(new Error(`Claude failed (exit ${code}): ${err.trim().slice(-400)}`));
      resolve(out);
    });
    p.stdin.write(prompt);
    p.stdin.end();
  });
}

export function extractJson(text) {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("Claude did not return a script. Try again.");
  return JSON.parse(text.slice(a, b + 1));
}

const LENGTHS = { 30: "about 30 seconds (about 75 spoken words, 4 scenes)", 60: "about 1 minute (about 150 spoken words, 6 to 8 scenes)", 120: "about 2 minutes (about 300 spoken words, 12 to 16 scenes)" };

export function briefPrompt(brief, files) {
  if (brief.kind === "motion") throw new Error('Motion design does not use video.json: use the motion pipeline (studio/lib/motion, `node studio/cli.mjs motion`).');
  const lines = [
    guideFor(brief.kind),
    "\n---\n# BRIEF",
    `What the video is about: ${brief.about}`,
    brief.audience && `Audience: ${brief.audience}`,
    brief.goal && `What viewers should do afterwards: ${brief.goal}`,
    `Kind of video: ${brief.kind}`,
    `Length: ${LENGTHS[brief.length] ?? "as long as the material needs (a few seconds per photo; a video clip plays for its own length)"}`,
    `Format: ${brief.format}. Theme: ${brief.theme}. Voice: ${brief.voice} (these are already decided; just put them in the JSON).`,
    brief.brandName && `Brand name: ${brief.brandName}`,
    brief.accent && `Brand colour: ${brief.accent}`,
    brief.notes && `Extra notes: ${brief.notes}`,
    files.length
      ? `Files you may use (only these):\n${files.map((f) => `- ${f.name}${f.w ? ` (${f.w}x${f.h}${f.seconds ? `, ${f.seconds} s` : ""})` : f.seconds ? ` (${f.seconds} s)` : ""} - ${f.role}`).join("\n")}`
      : "No files were provided: do not use any image, animate or clip scenes and do not set brand.logo.",
    brief.animate && 'The person wants their photos ANIMATED: use an animate scene for each photo that has lettering or objects that can move, and copy their notes into its "direction".',
    "\nWrite the video.json now.",
  ];
  return lines.filter(Boolean).join("\n");
}

export function changePrompt(currentJson, change, files) {
  return [
    GUIDE,
    "\n---\n# CHANGE REQUEST",
    "Here is the current video.json:",
    JSON.stringify(currentJson, null, 1),
    `\nThe person asks: ${change}`,
    files.length ? `Files you may use (only these):\n${files.map((f) => `- ${f.name}${f.seconds ? ` (${f.seconds} s)` : ""} - ${f.role}`).join("\n")}` : "",
    "\nApply the change. Keep everything else exactly as it is (same narration wording, same scenes) unless the change requires otherwise. Return the complete updated video.json.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Asks Claude for a script, validates it, and gives Claude up to two chances to fix reported errors. */
export async function writeScript(prompt, { jobDir, force = {}, onStatus = () => {} } = {}) {
  let text = await callClaude(prompt);
  for (let attempt = 0; ; attempt++) {
    let raw;
    let problems;
    try {
      raw = extractJson(text);
      Object.assign(raw, force.top ?? {});
      if (force.brand) raw.brand = { ...(raw.brand ?? {}), ...force.brand };
      problems = validateVideo(raw, { jobDir });
    } catch (e) {
      problems = { errors: [e.message], warnings: [], video: null };
    }
    if (!problems.errors.length) return { json: raw, warnings: problems.warnings };
    if (attempt >= 2) throw new Error("Claude's script had problems that could not be fixed automatically:\n- " + problems.errors.join("\n- "));
    onStatus(`Fixing the script (attempt ${attempt + 1})`);
    text = await callClaude(
      `${GUIDE}\n---\nYour previous video.json had these errors:\n- ${problems.errors.join("\n- ")}\n\nPrevious JSON:\n${raw ? JSON.stringify(raw) : text}\n\nReturn the corrected complete video.json only.`,
    );
  }
}

// ------------------------------------------------------------------ motion design (studio/MOTION.md)
// Same rules as above: the person's own Claude login, an empty temp folder, no tools (the style brief may Read the
// contact sheet image only, from a temp folder that holds nothing else).
export const MOTION_INSTRUCTIONS = {
  plan: "Follow the instructions on stdin exactly. Reply with ONLY the JSON object for plan.json: no explanation, no code fence, and do not use any tools.",
  html: "Follow the instructions on stdin exactly. Reply with ONLY the complete motion.html document, from <!DOCTYPE html> to </html>: no explanation, no code fence, and do not use any tools.",
  style: "Follow the instructions on stdin exactly. Use the Read tool only to look at contact.png in the current folder. Reply with ONLY the JSON object for style.json: no explanation, no code fence.",
};

/** The beat facts Claude needs (not the whole grid). */
export function beatSummary(beats) {
  const len = beats.generated ? "generated to fit any length" : `${beats.duration} s long, so at most ${Math.floor((beats.duration - (beats.downbeat ?? 0)) / (240 / beats.bpm))} bars of 4 before it repeats`;
  return `The song: ${beats.bpm} BPM (one beat = ${(60 / beats.bpm).toFixed(4)} s), ${len}. The video starts on its first downbeat.`;
}

export function motionPlanPrompt(m, beats, style) {
  return [
    guideFor("motion"),
    "\n---\n# BRIEF",
    `What it is about: ${m.about || "a seamless UI motion loop"}`,
    m.states?.length ? `States the person wants (in this order, adapt names to components): ${m.states.join(" -> ")}` : "States: choose them yourself (8 to 12) from the brief and the guide's default example.",
    `Format: ${m.format}. Colours: ${m.accent ? `black and white with ONE accent colour ${m.accent}` : "pure black and white (accent null)"}.`,
    `Length: ${m.bars ?? style?.bars ?? 7} bars of ${m.beatsPerBar ?? 4} beats (use exactly this "bars").`,
    beatSummary(beats),
    m.notes && `Extra notes: ${m.notes}`,
    style && `\nSTYLE BRIEF from the person's reference video (match its structure, pacing, palette feel, camera and motion language with ORIGINAL content; never copy its text, logos, layout or brand):\n${JSON.stringify(style, null, 1)}`,
    "\nWrite plan.json now.",
  ].filter(Boolean).join("\n");
}

export function motionPlanChangePrompt(plan, change, beats) {
  return [guideFor("motion"), "\n---\n# CHANGE REQUEST", beatSummary(beats), "Current plan.json:", JSON.stringify(plan, null, 1), `\nThe person asks: ${change}`, "\nApply the change, keep everything else. Return the complete updated plan.json."].join("\n");
}

export function motionHtmlPrompt(plan, timeline, { example, examplePlan, style, notes } = {}) {
  const tl = { ...timeline, beats: undefined, states: timeline.states.map((s) => ({ id: s.id, component: s.component, content: s.content, t0: s.t0, t1: s.t1, camera: s.camera })), actions: timeline.actions.map((a) => ({ ref: a.ref, t: a.t, do: a.do })) };
  return [
    guideFor("motion"),
    "\n---\n# WORKED EXAMPLE (its plan, then its page). Same contract, different content: do not copy it.",
    "example plan.json:",
    examplePlan,
    "example.html:",
    example,
    "\n---\n# YOUR TASK: write motion.html for this approved plan",
    JSON.stringify(plan, null, 1),
    "\nwindow.MOTION will hold (beats omitted here; use M.beat(n)):",
    JSON.stringify(tl),
    style && `\nStyle brief to follow (motion language and camera):\n${JSON.stringify({ motion: style.motion, camera: style.camera, transitions: style.transitions, typography: style.typography }, null, 1)}`,
    notes && `\nThe person asks: ${notes}`,
    "\nUse every action ref above with M.time(ref). Write the complete motion.html now.",
  ].filter(Boolean).join("\n");
}

export function motionFixHtmlPrompt(html, problems, plan) {
  return [
    guideFor("motion"),
    "\n---\n# FIX THE PAGE",
    "The plan:",
    JSON.stringify(plan),
    "\nYour motion.html has these problems (from the static check, a test render and the loop check):",
    "- " + problems.join("\n- "),
    "\nCurrent motion.html:",
    html,
    "\nFix exactly these problems, keep everything else. Return the complete corrected motion.html.",
  ].join("\n");
}

const styleSection = () => {
  const g = guideFor("motion");
  return g.slice(g.indexOf("## Style brief"));
};

export function stylePrompt(analysis, { name } = {}) {
  return [
    styleSection(),
    "\n---\n# REFERENCE VIDEO MEASUREMENTS",
    `(file: ${name ?? "reference"}; measured by code)`,
    JSON.stringify(analysis, null, 1),
    "\ncontact.png in the current folder is a grid of keyframes in time order (left to right, top to bottom); each tile's time is listed in keyframes[]. Look at it with Read.",
    "Write style.json now. bpm, bars, seconds and format must agree with the measurements (bars = round(seconds * bpm / 240), at least 2).",
  ].join("\n");
}

export function mixStylesPrompt(styles) {
  return [styleSection(), "\n---\n# MERGE THESE STYLE BRIEFS INTO ONE", JSON.stringify(styles, null, 1), "\nOne video that blends them: the shared motion language, a structure that takes the best states of each, one palette. Return one style.json."].join("\n");
}
