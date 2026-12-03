// The only AI step: Claude (the person's own Claude Code login, no API key) turns a brief into video.json.
// It runs in an empty temp folder so it never loads this repo's notes or skills (cheap and fast).
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT } from "./env.mjs";
import { tmpBrainDir } from "./pipeline.mjs";
import { validateVideo } from "./validate.mjs";

const GUIDE = fs.readFileSync(path.join(ROOT, "studio", "AUTHORING.md"), "utf8");
const INSTRUCTION = "Follow the instructions on stdin exactly. Reply with ONLY the JSON object for video.json: no explanation, no code fence, and do not use any tools.";

/** `instruction` is the short command line text, `args` extra flags (e.g. ["--allowedTools", "Read"] to let Claude look at an image), `cwd` where it runs. */
export function callClaude(prompt, { timeoutMs = 240000, instruction = INSTRUCTION, args = [], cwd } = {}) {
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
  const lines = [
    GUIDE,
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
