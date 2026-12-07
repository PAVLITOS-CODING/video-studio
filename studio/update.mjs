// Runs before the UI starts: pulls improvements from GitHub and refreshes dependencies only if they changed.
// Never blocks the studio: every failure just prints a note and continues.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { REMOTION_DIR, ROOT, TTS_PY, which } from "./lib/env.mjs";

// One command string (quoted) instead of an args array: avoids Node's shell+args warning and handles paths with spaces.
const q = (s) => (/\s/.test(s) ? `"${s}"` : s);
const sh = (cmd, args, cwd = ROOT) => spawnSync([cmd, ...args].map(q).join(" "), { cwd, encoding: "utf8", shell: true });
const hash = (...files) => {
  const h = crypto.createHash("sha1");
  for (const f of files) if (fs.existsSync(f)) h.update(fs.readFileSync(f));
  return h.digest("hex");
};

if (fs.existsSync(path.join(ROOT, ".git")) && which("git")) {
  process.stdout.write("Checking for improvements... ");
  const r = sh("git", ["pull", "--ff-only", "--quiet"]);
  console.log(r.status === 0 ? "up to date." : "skipped (no internet, or you have local changes).");
}

const stampFile = path.join(ROOT, "tools", ".deps-hash");
const now = JSON.stringify({ npm: hash(path.join(REMOTION_DIR, "package-lock.json")), gen: hash(path.join(ROOT, "studio", "package-lock.json")), tts: hash(path.join(ROOT, "requirements-tts.txt")) });
const before = fs.existsSync(stampFile) ? fs.readFileSync(stampFile, "utf8") : "";
if (before && before !== now) {
  const was = JSON.parse(before);
  const is = JSON.parse(now);
  if (was.npm !== is.npm) {
    console.log("Updating the video engine...");
    sh("npm", ["ci", "--no-audit", "--no-fund"], REMOTION_DIR);
  }
  if (was.gen !== is.gen) {
    console.log("Updating the AI studio packages...");
    sh("npm", ["ci", "--no-audit", "--no-fund"], path.join(ROOT, "studio"));
  }
  if (was.tts !== is.tts && fs.existsSync(TTS_PY)) {
    console.log("Updating the voice engine...");
    sh(TTS_PY, ["-m", "pip", "install", "--quiet", "-r", "requirements-tts.txt"]);
  }
}
// A PC installed before letter animations existed may have no stamp to compare: check the tools directly.
if (fs.existsSync(TTS_PY) && spawnSync(TTS_PY, ["-I", "-c", "import cv2, numpy"], { windowsHide: true }).status !== 0) {
  console.log("Installing the animation tools...");
  sh(TTS_PY, ["-m", "pip", "install", "--quiet", "-r", "requirements-tts.txt"]);
}
fs.mkdirSync(path.dirname(stampFile), { recursive: true });
fs.writeFileSync(stampFile, now);
