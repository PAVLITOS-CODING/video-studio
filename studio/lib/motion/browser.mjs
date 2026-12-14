// The browser the motion renderer drives: Playwright (pinned in tools/motion/package.json) with its Chromium headless
// shell, downloaded once into tools/motion/browsers and checked against the SHA-256 in tools/motion/chromium.lock.json.
// Offline or not installed: Playwright drives the Chrome that Remotion already downloaded (same code path).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { REMOTION_DIR, ROOT } from "../env.mjs";

export const MOTION_TOOLS = path.join(ROOT, "tools", "motion");
const BROWSERS = path.join(MOTION_TOOLS, "browsers");
const LOCK = path.join(MOTION_TOOLS, "chromium.lock.json");
const STAMP = path.join(BROWSERS, ".verified.json");
// A platform the lock file does not list yet (the Linux server): the first verified download is recorded here
// (trust on first use) and its checksum printed, so it can be added to chromium.lock.json.
const LOCAL_LOCK = path.join(BROWSERS, "local-lock.json");

export function playwrightInstalled() {
  return fs.existsSync(path.join(MOTION_TOOLS, "node_modules", "playwright-core", "package.json"));
}

function lockEntry() {
  const lock = JSON.parse(fs.readFileSync(LOCK, "utf8"));
  let f = lock.files[process.platform];
  if (!f && fs.existsSync(LOCAL_LOCK)) f = JSON.parse(fs.readFileSync(LOCAL_LOCK, "utf8")).files?.[process.platform];
  return f ? { file: path.join(BROWSERS, f.path), sha256: f.sha256 } : null;
}

function findShell(dir) {
  for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      const hit = findShell(p);
      if (hit) return hit;
    } else if (/^chrome-headless-shell(\.exe)?$/.test(e.name)) return p;
  }
  return null;
}

function sha256(file) {
  const h = crypto.createHash("sha256");
  const fd = fs.openSync(file, "r");
  const buf = Buffer.alloc(8 << 20);
  try {
    for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0; ) h.update(buf.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
  return h.digest("hex");
}

/** True if the pinned Chromium is present and matches its checksum (the hash is cached by size + mtime). */
export function pinnedChromiumOk() {
  const e = lockEntry();
  if (!e || !fs.existsSync(e.file)) return false;
  const st = fs.statSync(e.file);
  const key = `${st.size}:${st.mtimeMs}`;
  try {
    const s = JSON.parse(fs.readFileSync(STAMP, "utf8"));
    if (s.key === key && s.sha256 === e.sha256) return true;
  } catch {}
  const ok = sha256(e.file) === e.sha256;
  if (ok) fs.writeFileSync(STAMP, JSON.stringify({ key, sha256: e.sha256 }));
  return ok;
}

export function remotionChrome() {
  const base = path.join(REMOTION_DIR, "node_modules", ".remotion", "chrome-headless-shell");
  const exe = process.platform === "win32" ? path.join(base, "win64", "chrome-headless-shell-win64", "chrome-headless-shell.exe") : path.join(base, "linux64", "chrome-headless-shell-linux64", "chrome-headless-shell");
  return fs.existsSync(exe) ? exe : null;
}

/** Installs Playwright and its Chromium (needs the internet once). Returns a short report. */
export function setupMotionBrowser(log = console.log) {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  if (!playwrightInstalled()) {
    log("Installing Playwright (tools/motion)...");
    const r = spawnSync(npm, ["install", "--no-audit", "--no-fund"], { cwd: MOTION_TOOLS, stdio: "inherit", shell: process.platform === "win32" });
    if (r.status !== 0) throw new Error("npm install in tools/motion failed (no internet?). The renderer will use Remotion's Chrome instead.");
  }
  if (pinnedChromiumOk()) return "Playwright Chromium already installed and verified.";
  log("Downloading Chromium for Playwright (once, about 150 MB)...");
  const cli = path.join(MOTION_TOOLS, "node_modules", "playwright-core", "cli.js");
  const r = spawnSync(process.execPath, [cli, "install", "--only-shell", "--no-progress", "chromium"], { cwd: MOTION_TOOLS, stdio: "inherit", env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: BROWSERS } });
  if (r.status !== 0) throw new Error("The Chromium download failed (no internet?). The renderer will use Remotion's Chrome instead.");
  fs.rmSync(STAMP, { force: true });
  if (!lockEntry()) {
    const exe = findShell(BROWSERS);
    if (!exe) throw new Error("Chromium was downloaded but its program was not found in tools/motion/browsers.");
    const entry = { path: path.relative(BROWSERS, exe).split(path.sep).join("/"), sha256: sha256(exe) };
    fs.writeFileSync(LOCAL_LOCK, JSON.stringify({ files: { [process.platform]: entry } }, null, 1));
    log(`No pinned checksum for ${process.platform} yet: recorded ${entry.sha256} in ${LOCAL_LOCK}. Add it to tools/motion/chromium.lock.json.`);
  }
  if (!pinnedChromiumOk()) {
    const e = lockEntry();
    if (e) fs.rmSync(path.dirname(e.file), { recursive: true, force: true });
    throw new Error("The downloaded Chromium does not match the checksum in tools/motion/chromium.lock.json, so it was deleted. The renderer will use Remotion's Chrome instead.");
  }
  return "Playwright Chromium installed and verified.";
}

/** Launches a headless browser for rendering. Returns { browser, engine }. */
export async function launchBrowser() {
  if (!playwrightInstalled()) throw new Error("Playwright is not installed. Run: node studio/cli.mjs motion-setup (or Install.bat).");
  const { chromium } = createRequire(path.join(MOTION_TOOLS, "package.json"))("playwright-core");
  let executablePath;
  let engine;
  if (pinnedChromiumOk()) {
    executablePath = lockEntry().file;
    engine = "playwright-chromium";
  } else if (remotionChrome()) {
    executablePath = remotionChrome();
    engine = "remotion-chrome (fallback)";
  } else throw new Error("No browser for rendering. Run: node studio/cli.mjs motion-setup (needs the internet once).");
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--force-device-scale-factor=1", "--font-render-hinting=none", "--disable-lcd-text", "--hide-scrollbars", "--disable-gpu-vsync", "--run-all-compositor-stages-before-draw"],
  });
  return { browser, engine };
}
