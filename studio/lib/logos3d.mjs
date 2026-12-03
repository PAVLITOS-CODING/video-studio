// "logos3d" scenes: a logo whose pieces (letters, emblem...) fly in from the horizon in real 3D and land as in the picture.
//   1. logo_pieces.py cuts the logo into transparent pieces       (OpenCV + the free local ISNet / Real-ESRGAN models, CPU, cached)
//   2. the pieces are copied into the job's public assets and listed on the scene
//   3. the Remotion block (src/studio/Logos3D.tsx) draws them with three.js
// Nothing is invented: the pieces are the real pixels of the logo.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT, TTS_PY } from "./env.mjs";

export const LOGOS3D_VERSION = 2; // bump when logo_pieces.py changes in a way that should redo cached cuts
const PY = path.join(ROOT, "studio", "py", "logo_pieces.py");

const sha = (...parts) => {
  const h = crypto.createHash("sha1");
  for (const p of parts) h.update(Buffer.isBuffer(p) ? p : String(p));
  return h.digest("hex").slice(0, 16);
};

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let tail = "";
    const feed = (d) => (tail = (tail + d.toString()).slice(-3000));
    p.stdout.on("data", feed);
    p.stderr.on("data", feed);
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(tail) : reject(new Error(`${path.basename(cmd)} failed (exit ${code}):\n${tail.slice(-1200)}`))));
  });
}

/** Cuts every logos3d scene's logo into pieces (cached) and records them on the scene as `pieces`, `piecesW`, `piecesH`. */
export async function prepareLogos3d(props, jobDir, pub, emit) {
  const scenes = props.scenes.filter((s) => s.type === "logos3d");
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const step = (frac, msg) => emit({ stage: "logos", pct: (i + frac) / scenes.length, msg });
    if (!s.image) throw new Error(`Scene "${s.id}" (logos3d) has no logo picture.`);
    const photo = path.join(jobDir, s.image);
    const mode = s.pieceMode === "whole" ? "whole" : "letters";
    const dir = path.join(jobDir, "work", "logos3d", s.id);
    fs.mkdirSync(dir, { recursive: true });
    const key = sha(fs.readFileSync(photo), mode, LOGOS3D_VERSION);
    const keyFile = path.join(dir, "cut.key");
    const manifest = path.join(dir, "pieces", "pieces.json");
    if (!fs.existsSync(manifest) || !fs.existsSync(keyFile) || fs.readFileSync(keyFile, "utf8") !== key) {
      step(0.1, "Cutting the logo into pieces");
      await run(TTS_PY, ["-I", PY, photo, path.join(dir, "pieces"), ...(mode === "whole" ? ["--whole"] : [])]);
      fs.writeFileSync(keyFile, key);
    }
    const m = JSON.parse(fs.readFileSync(manifest, "utf8"));
    const target = path.join(pub, "assets", "_logos3d", s.id);
    fs.rmSync(target, { recursive: true, force: true });
    fs.mkdirSync(target, { recursive: true });
    s.pieces = m.pieces.map((p) => {
      fs.copyFileSync(path.join(dir, "pieces", p.file), path.join(target, p.file));
      return { src: `assets/_logos3d/${s.id}/${p.file}`, x: p.x, y: p.y, w: p.w, h: p.h };
    });
    s.logoBg = m.bg ?? undefined; // the logo's own plain background colour, if it had one
    s.logoLum = m.lum;
    s.piecesW = m.width;
    s.piecesH = m.height;
    step(1, `Logo cut into ${s.pieces.length} piece${s.pieces.length === 1 ? "" : "s"}`);
  }
}
