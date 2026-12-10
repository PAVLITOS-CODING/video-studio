// Reference render of the studio's own StudioVideo with the old renderer, for the Comparison Lab (engine/lab).
// Black-box use of the public Node API only, with the same options as studio/lib/pipeline.mjs (h264, crf 16,
// jpeg frames, muted). The output is full-range BT.601 (yuvj420p), as recorded in specs/core-render.md.
import { createRequire } from "node:module";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const STUDIO = path.join(ROOT, "video-projects/remotion-studio");

/** Renders StudioVideo with `props` and `publicDir` to `output`. Returns { ms, bundleMs, concurrency }. */
export async function renderStudioReference({ props, publicDir, output, concurrency = 4, onProgress = () => {} }) {
  const req = createRequire(path.join(STUDIO, "package.json"));
  const { bundle } = req("@remotion/bundler");
  const { ensureBrowser, selectComposition, renderMedia } = req("@remotion/renderer");
  const t0 = Date.now();
  await ensureBrowser();
  const serveUrl = await bundle({ entryPoint: path.join(STUDIO, "src", "index.ts"), publicDir });
  const bundleMs = Date.now() - t0;
  const composition = await selectComposition({ serveUrl, id: "StudioVideo", inputProps: props });
  await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: output, inputProps: props, crf: 16, imageFormat: "jpeg", muted: true, concurrency, onProgress: ({ progress }) => onProgress(progress) });
  return { ms: Date.now() - t0, bundleMs, concurrency };
}
