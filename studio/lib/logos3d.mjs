// "logos3d" scenes: a logo whose pieces (letters, emblem...) fly in from the horizon in real 3D and land as in the picture.
//   1. logo_pieces.py cuts the logo into transparent pieces       (OpenCV + the free local ISNet / Real-ESRGAN models, CPU, cached)
//   2. the pieces are copied into the job's public assets and listed on the scene
//   3. the Remotion block (src/studio/Logos3D.tsx) draws them with three.js
// Nothing is invented: the pieces are the real pixels of the logo.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { groupsFile, locateLetters } from "./animate.mjs";
import { ROOT, TTS_PY } from "./env.mjs";

export const LOGOS3D_VERSION = 4; // bump when logo_pieces.py changes in a way that should redo cached cuts
const PY_DIR = path.join(ROOT, "studio", "py");
const PY = path.join(PY_DIR, "logo_pieces.py");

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

/**
 * Sign mode: the picture is a PHOTO of a shop sign. Claude finds the letters (the same step the animate scene uses),
 * sign_cut.py cuts each one out and repaints the wall behind them, so the wall looks as if the sign was never there.
 */
async function cutSign(s, photo, dir, step) {
  const direction = [s.direction, "Only the lettering and the decorative bars of the main shop sign. No other objects, no camera move, no overlays."].filter(Boolean).join(" ");
  // 1. where are the letters? (Claude; kept until the photo or the wish changes)
  const planKey = sha(fs.readFileSync(photo), direction, "sign-plan");
  const planKeyFile = path.join(dir, "plan.key");
  const groups = path.join(dir, "groups.json");
  if (!fs.existsSync(groups) || !fs.existsSync(planKeyFile) || fs.readFileSync(planKeyFile, "utf8") !== planKey) {
    step(0.05, "Claude is looking for the letters of the sign");
    const plan = await locateLetters(photo, direction, { onStatus: (m) => step(0.08, m) });
    plan.objects = []; // only the sign: the wall and everything else stays as photographed
    fs.writeFileSync(groups, JSON.stringify(groupsFile(plan, photo), null, 1));
    fs.writeFileSync(planKeyFile, planKey);
  }
  // 2. cut them out and repaint the wall (redone when the cutting code changes)
  const key = sha(planKey, fs.readFileSync(groups), "sign-cut", LOGOS3D_VERSION);
  const keyFile = path.join(dir, "sign.key");
  const done = path.join(dir, "cut", "sprites.json");
  if (!fs.existsSync(done) || !fs.existsSync(keyFile) || fs.readFileSync(keyFile, "utf8") !== key) {
    step(0.3, "Cutting the letters out and repainting the wall");
    await run(TTS_PY, ["-I", path.join(PY_DIR, "sign_cut.py"), dir]);
    fs.writeFileSync(keyFile, key);
  }
  const m = JSON.parse(fs.readFileSync(done, "utf8"));
  return { width: m.width, height: m.height, pieces: m.sprites.map((sp) => ({ file: path.join("cut", "sprites", sp.name + ".png"), x: sp.x, y: sp.y, w: sp.w, h: sp.h })), plate: path.join(dir, "cut", "plate.png") };
}

/** Cuts every logos3d scene's logo into pieces (cached) and records them on the scene as `pieces`, `piecesW`, `piecesH`. */
export async function prepareLogos3d(props, jobDir, pub, emit) {
  const scenes = props.scenes.filter((s) => s.type === "logos3d");
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const step = (frac, msg) => emit({ stage: "logos", pct: (i + frac) / scenes.length, msg });
    if (!s.image) throw new Error(`Scene "${s.id}" (logos3d) has no logo picture.`);
    const photo = path.join(jobDir, s.image);
    const mode = s.pieceMode === "whole" ? "whole" : s.pieceMode === "sign" ? "sign" : "letters";
    const dir = path.join(jobDir, "work", "logos3d", s.id);
    fs.mkdirSync(dir, { recursive: true });
    if (mode === "sign") {
      const cut = await cutSign(s, photo, dir, step);
      const target = path.join(pub, "assets", "_logos3d", s.id);
      fs.rmSync(target, { recursive: true, force: true });
      fs.mkdirSync(target, { recursive: true });
      s.pieces = cut.pieces.map((p, n) => {
        const name = `p${String(n + 1).padStart(2, "0")}.png`;
        fs.copyFileSync(path.join(dir, p.file), path.join(target, name));
        return { src: `assets/_logos3d/${s.id}/${name}`, x: p.x, y: p.y, w: p.w, h: p.h };
      });
      fs.copyFileSync(cut.plate, path.join(target, "plate.png"));
      s.plate = `assets/_logos3d/${s.id}/plate.png`;
      s.piecesW = cut.width;
      s.piecesH = cut.height;
      step(1, `Sign cut into ${s.pieces.length} pieces`);
      continue;
    }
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
