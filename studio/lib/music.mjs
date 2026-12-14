// Original background music for story videos, made on this PC with ACE-Step 1.5 (MIT; optional install:
// scripts/install-ace-step.ps1). video.json asks for it with "music": {"style": "...", "bpm": 120, "seed": 42}.
// No side effects on import, so validate.mjs can use musicGeneratorReady().
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ACE_DIR = path.join(ROOT, "tools", "ace-step");
export const ACE_PY = path.join(ACE_DIR, "venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
export const MUSIC_DEFAULTS = { bpm: 110, seed: 42 };
const CLEANUP_VERSION = 2; // bump when the ffmpeg clean-up below changes

/** True when the ACE-Step venv and its three model folders are installed. */
export function musicGeneratorReady() {
  const ck = path.join(ACE_DIR, "src", "checkpoints");
  return fs.existsSync(ACE_PY) && ["acestep-v15-turbo", "vae", "Qwen3-Embedding-0.6B"].every((d) => fs.existsSync(path.join(ck, d)));
}

/** Rough CPU time on a 6-core desktop: ~50 s to load plus ~8 s per second of music (measured 2026-12-09, i5-10400). */
export function estimateMusicSeconds(seconds) {
  return Math.round(50 + 8 * seconds);
}

function run(cmd, args, onLine = () => {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let tail = "";
    const feed = (d) => {
      const s = d.toString();
      tail = (tail + s).slice(-4000);
      s.split(/\r?\n/).forEach((l) => l && onLine(l));
    };
    p.stdout.on("data", feed);
    p.stderr.on("data", feed);
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(tail) : reject(new Error(`${path.basename(cmd)} failed (exit ${code}):\n${tail.slice(-1500)}`))));
  });
}

/**
 * Make (or reuse) a track at least `videoSeconds` + 2 s long. Lengths are rounded up to 10 s so small narration
 * changes reuse the same track. Returns the path of a 48 kHz stereo WAV in work/music/.
 */
export async function generateMusic(music, videoSeconds, work, emit = () => {}) {
  if (!musicGeneratorReady()) throw new Error("The music generator (ACE-Step) is not installed on this PC. Run scripts\\install-ace-step.ps1.");
  const seconds = Math.min(600, Math.max(10, Math.ceil((videoSeconds + 2) / 10) * 10));
  const spec = { style: music.style, bpm: music.bpm ?? MUSIC_DEFAULTS.bpm, seed: music.seed ?? MUSIC_DEFAULTS.seed, seconds };
  const key = crypto.createHash("sha1").update(JSON.stringify({ ...spec, v: 1 })).digest("hex").slice(0, 12);
  const dir = path.join(work, "music");
  const raw = path.join(dir, `raw-${key}.wav`); // kept, so a new clean-up never needs a new composition
  const final = path.join(dir, `gen-${key}-c${CLEANUP_VERSION}.wav`);
  if (fs.existsSync(final)) {
    emit({ stage: "music", pct: 1, msg: "Music unchanged, reusing it" });
    return final;
  }
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(raw)) {
    const specFile = path.join(dir, `gen-${key}.json`);
    fs.writeFileSync(specFile, JSON.stringify(spec, null, 1));
    const eta = estimateMusicSeconds(seconds);
    const minutes = Math.max(1, Math.round(eta / 60));
    emit({ stage: "music", pct: 0, msg: `Composing ${seconds} s of music at ${spec.bpm} BPM (about ${minutes} min on this PC)` });
    const started = Date.now();
    const timer = setInterval(() => {
      const pct = Math.min(0.95, (Date.now() - started) / 1000 / eta);
      emit({ stage: "music", pct, msg: `Composing music ${Math.round(pct * 100)}%` });
    }, 5000);
    const partial = `${raw}.part.wav`;
    try {
      await run(ACE_PY, ["-I", path.join(ROOT, "studio", "py", "music_gen.py"), specFile, partial]);
      fs.renameSync(partial, raw);
    } finally {
      clearInterval(timer);
      fs.rmSync(partial, { force: true });
    }
  }
  // Clean-up: cut the silent tail ACE-Step sometimes leaves; a fast compressor evens out sparse intros (their sharp
  // hits block peak-based levelling); then the same loudness as the default music (-10 LUFS) minus 1 dB, so the
  // voice/music balance of the mix is unchanged. Measured on the 2026-12-09 test: intro vs main part 10 dB -> 2 dB.
  await run("ffmpeg", [
    "-y", "-v", "error", "-i", raw,
    "-af", "areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.1,areverse,acompressor=threshold=0.03:ratio=6:attack=1:release=150:knee=4,loudnorm=I=-11:TP=-1:LRA=7",
    "-ar", "48000", "-ac", "2", final,
  ]);
  emit({ stage: "music", pct: 1, msg: "Music ready" });
  return final;
}
