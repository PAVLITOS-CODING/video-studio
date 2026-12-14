// Locations of tools and machine settings. Nothing here is hard-coded to one PC.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const REMOTION_DIR = path.join(ROOT, "video-projects", "remotion-studio");
export const JOBS_DIR = path.join(ROOT, "jobs");
export const TTS_PY = path.join(ROOT, "tools", "tts-venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
export const DEFAULT_MUSIC = path.join(ROOT, "background_music.mp3");
export const requireRemotion = createRequire(path.join(REMOTION_DIR, "package.json"));

/** Windows: refresh PATH from the registry so tools installed by winget are found without reopening the terminal. */
function refreshPath() {
  if (process.platform !== "win32") return;
  const r = spawnSync("powershell", ["-NoProfile", "-Command", "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"], { encoding: "utf8" });
  if (r.status === 0 && r.stdout) process.env.PATH = `${r.stdout.trim()};${process.env.PATH}`;
}
refreshPath();

export function which(cmd) {
  const r = spawnSync(process.platform === "win32" ? "where" : "which", [cmd], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : null;
}

export function concurrency() {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(ROOT, "tools", "hardware-profile.json"), "utf8").replace(/^﻿/, ""));
    if (p.renderConcurrency) return p.renderConcurrency;
  } catch {}
  return Math.max(2, Math.min(6, Math.floor(os.cpus().length / 3)));
}

export function kokoroModelsPresent() {
  const home = os.homedir();
  const pairs = [
    [path.join(ROOT, "tools", "models", "kokoro", "kokoro-v1.0.onnx"), path.join(ROOT, "tools", "models", "kokoro", "voices-v1.0.bin")],
    [path.join(home, ".cache", "hyperframes", "tts", "models", "kokoro-v1.0.onnx"), path.join(home, ".cache", "hyperframes", "tts", "voices", "voices-v1.0.bin")],
  ];
  return pairs.some(([a, b]) => fs.existsSync(a) && fs.existsSync(b));
}

/** What is missing on this PC? Returns a list of {id, ok, fix} used by the UI and `cli doctor`. */
export function doctor() {
  const checks = [];
  const add = (id, label, ok, fix) => checks.push({ id, label, ok: Boolean(ok), fix: ok ? "" : fix });
  add("node", "Node.js", true, "");
  add("ffmpeg", "FFmpeg (video/audio tool)", which("ffmpeg"), "Run Install.bat again.");
  // online studio (docs/SERVER.md): story videos are off until the native engine replaces Remotion, and Claude is the API
  const online = process.env.STUDIO_SERVER === "1";
  if (!online || process.env.STUDIO_STORY === "on") add("remotion", "Video engine (Remotion)", fs.existsSync(path.join(REMOTION_DIR, "node_modules", "remotion")), "Run Install.bat again.");
  add("tts", "Voice engine (Kokoro)", fs.existsSync(TTS_PY) && kokoroModelsPresent(), "Run Install.bat again.");
  add("gen", "AI studio packages (fal.ai, Claude API)", fs.existsSync(path.join(ROOT, "studio", "node_modules", "@fal-ai", "client")) && fs.existsSync(path.join(ROOT, "studio", "node_modules", "@anthropic-ai", "sdk")), "Run Install.bat again.");
  if (online) add("claude", "Claude API key (writes the scripts)", Boolean(process.env.ANTHROPIC_API_KEY), "The administrator adds ANTHROPIC_API_KEY to /etc/xflow-studio/studio.env and restarts the studio.");
  else add("claude", "Claude Code (writes the script)", which("claude"), "Run Install.bat again, then sign in to Claude when asked.");
  const cv = fs.existsSync(TTS_PY) && spawnSync(TTS_PY, ["-I", "-c", "import cv2, numpy"], { windowsHide: true }).status === 0;
  add("animate", "Letter animations (OpenCV)", cv, "Run Install.bat again (it installs the animation tools).");
  // motion design (studio/MOTION.md)
  add("ffprobe", "FFprobe (measures reference videos)", which("ffprobe"), "Run Install.bat again (it comes with FFmpeg).");
  const np = fs.existsSync(TTS_PY) && spawnSync(TTS_PY, ["-I", "-c", "import numpy"], { windowsHide: true }).status === 0;
  add("numpy", "Beat grid and UI sounds (numpy)", np, "Run Install.bat again (numpy is in requirements-tts.txt).");
  const mt = path.join(ROOT, "tools", "motion");
  const lock = (() => {
    try {
      const local = path.join(mt, "browsers", "local-lock.json");
      return JSON.parse(fs.readFileSync(path.join(mt, "chromium.lock.json"), "utf8")).files[process.platform]?.path ?? (fs.existsSync(local) ? JSON.parse(fs.readFileSync(local, "utf8")).files?.[process.platform]?.path : null);
    } catch {
      return null;
    }
  })();
  const pw = fs.existsSync(path.join(mt, "node_modules", "playwright-core", "package.json"));
  const chromium = lock && fs.existsSync(path.join(mt, "browsers", lock));
  const fallback = fs.existsSync(path.join(REMOTION_DIR, "node_modules", ".remotion", "chrome-headless-shell"));
  add("playwright", `Motion renderer (Playwright${chromium ? " + Chromium" : fallback ? ", using Remotion's Chrome until Chromium is installed" : ""})`, pw && (chromium || fallback), "Run: node studio/cli.mjs motion-setup (needs the internet once), or Install.bat again.");
  return checks;
}
