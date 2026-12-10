// Bundles video code for the page with esbuild (one file + index.html). Old-API imports in our existing scene code
// are pointed at the internal migration adapter (engine/adapters/legacy), fonts at the local font loader.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { ROOT } from "./browser.mjs";

export const ENGINE = path.join(ROOT, "engine");
export const SCENES_PROJECT = path.join(ROOT, "video-projects", "remotion-studio");

/** esbuild: engine/node_modules first (engine/package.json), else the copy the scene project already has. */
export function loadEsbuild() {
  for (const base of [ENGINE, SCENES_PROJECT]) {
    try {
      return createRequire(path.join(base, "package.json"))("esbuild");
    } catch {}
  }
  throw new Error("esbuild is missing. Run: npm install --prefix engine");
}

const LEGACY = path.join(ENGINE, "adapters", "legacy");
const familyName = (s) => s.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/([0-9])([A-Z])/g, "$1 $2");

function legacyPlugin() {
  return {
    name: "engine-legacy-imports",
    setup(b) {
      b.onResolve({ filter: /^remotion$/ }, () => ({ path: path.join(LEGACY, "api.tsx") }));
      b.onResolve({ filter: /^@remotion\/google-fonts\/[A-Za-z0-9]+$/ }, (a) => ({ path: a.path.split("/").pop(), namespace: "engine-font" }));
      b.onLoad({ filter: /.*/, namespace: "engine-font" }, (a) => ({
        resolveDir: LEGACY,
        loader: "ts",
        contents: `import { makeLoader } from "./google-fonts.ts";\nexport const loadFont = makeLoader(${JSON.stringify(familyName(a.path))});\nexport const fontFamily = ${JSON.stringify(familyName(a.path))};\n`,
      }));
      b.onResolve({ filter: /^@remotion\/transitions(\/.*)?$/ }, () => ({ path: path.join(LEGACY, "transitions-stub.tsx") }));
    },
  };
}

// box-sizing: border-box on every element, measured EXP-LAY-02 (specs/core-render.md): with it the studio scenes match the
// old renderer at SSIM 0.98-0.99 per frame, without it 0.80-0.95 (padded cards grow).
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>*,*::before,*::after{box-sizing:border-box}html,body{margin:0;padding:0;overflow:hidden;background:transparent}#root{position:absolute;left:0;top:0}</style></head><body><div id="root"></div><script src="bundle.js"></script></body></html>`;

/**
 * Bundles `entry` (a file that registers videos) into a new folder with index.html + bundle.js.
 * Returns { dir, ms, bytes }. The folder is removed by the caller (or with `cleanup()`).
 */
export async function bundle(entry, { outDir, minify = false } = {}) {
  const esbuild = loadEsbuild();
  const dir = outDir ?? fs.mkdtempSync(path.join(os.tmpdir(), "vs-engine-bundle-"));
  fs.mkdirSync(dir, { recursive: true });
  const t0 = performance.now();
  const r = await esbuild.build({
    stdin: { contents: `import ${JSON.stringify(path.join(ENGINE, "core", "host.tsx"))};\nimport ${JSON.stringify(path.resolve(entry))};\n`, resolveDir: ENGINE, loader: "ts" },
    bundle: true,
    outfile: path.join(dir, "bundle.js"),
    format: "iife",
    platform: "browser",
    target: "chrome120",
    jsx: "automatic",
    nodePaths: [path.join(SCENES_PROJECT, "node_modules")],
    define: { "process.env.NODE_ENV": '"production"' },
    minify,
    legalComments: "none",
    logLevel: "silent",
    plugins: [legacyPlugin()],
  });
  if (r.errors.length) throw new Error("bundling failed:\n" + r.errors.map((e) => e.text).join("\n"));
  fs.writeFileSync(path.join(dir, "index.html"), HTML);
  return { dir, ms: Math.round(performance.now() - t0), bytes: fs.statSync(path.join(dir, "bundle.js")).size, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
