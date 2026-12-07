// "product" scenes: one product photo shown like a 3D studio shot.
//   1. product_cut.py cuts the product out and estimates its depth and surface direction
//      (free local ISNet + Depth Anything V2 Small, CPU, a few seconds; cached until the photo changes)
//   2. the three pictures are copied into the job's public assets and recorded on the scene as `product`
//   3. the Remotion block (src/studio/Product3D.tsx) builds the relief, the moving lights and the camera move
// Nothing is invented: the colours are the photo's own pixels.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT, TTS_PY } from "./env.mjs";

export const PRODUCT_VERSION = 1; // bump when product_cut.py changes in a way that should redo cached cuts
const PY = path.join(ROOT, "studio", "py", "product_cut.py");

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

/** Prepares every product scene (cached) and records its layers on the scene as `product`. */
export async function prepareProducts(props, jobDir, pub, emit) {
  const scenes = props.scenes.filter((s) => s.type === "product");
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const step = (frac, msg) => emit({ stage: "product", pct: (i + frac) / scenes.length, msg });
    if (!s.image) throw new Error(`Scene "${s.id}" (product) has no product photo.`);
    const photo = path.join(jobDir, s.image); // timeline already made it "assets/<file>"
    const dir = path.join(jobDir, "work", "product", s.id);
    fs.mkdirSync(dir, { recursive: true });
    const key = crypto.createHash("sha1").update(fs.readFileSync(photo)).update(String(PRODUCT_VERSION)).digest("hex").slice(0, 16);
    const keyFile = path.join(dir, "cut.key");
    const metaFile = path.join(dir, "meta.json");
    if (!fs.existsSync(metaFile) || !fs.existsSync(keyFile) || fs.readFileSync(keyFile, "utf8") !== key) {
      step(0.1, "Cutting out the product and measuring its depth");
      await run(TTS_PY, ["-I", PY, photo, dir]);
      fs.writeFileSync(keyFile, key);
    }
    const m = JSON.parse(fs.readFileSync(metaFile, "utf8"));
    const target = path.join(pub, "assets", "_product", s.id);
    fs.rmSync(target, { recursive: true, force: true });
    fs.mkdirSync(target, { recursive: true });
    for (const f of ["product.png", "depth.png", "normal.png"]) fs.copyFileSync(path.join(dir, f), path.join(target, f));
    const at = (f) => `assets/_product/${s.id}/${f}`;
    s.product = { src: at("product.png"), depth: at("depth.png"), normal: at("normal.png"), w: m.width, h: m.height, relief: m.relief, color: m.color, lum: m.lum };
    step(1, `Product ready (${m.depthModel === "outline" ? "shape from the outline" : "depth from Depth Anything"})`);
  }
}
