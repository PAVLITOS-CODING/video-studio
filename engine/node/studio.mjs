// The studio's story video (StudioVideo) rendered by our engine. Used by studio/lib/pipeline.mjs when
// renderer is "native". Output of renderStudioVideo is H.264, BT.709 TV range, tagged (no extra colour pass needed).
import path from "node:path";
import { bundle } from "./bundle.mjs";
import { renderStills, renderVideo } from "./render.mjs";

const ENTRY = path.resolve(import.meta.dirname, "../adapters/studio-entry.tsx");
const ID = "StudioVideo";

/** stills: [{ frame, output }]. PNG, scaled by `scale`. */
export async function renderStudioStills({ publicDir, props, stills, scale = 0.5, onProgress }) {
  const b = await bundle(ENTRY);
  try {
    return await renderStills({ bundleDir: b.dir, publicDir, id: ID, props, stills, scale, format: "png", onProgress });
  } finally {
    b.cleanup();
  }
}

/** The whole video to `output` (mp4, no audio). onProgress(0…1). */
export async function renderStudioVideo({ publicDir, props, output, concurrency, onProgress = () => {}, signal }) {
  const b = await bundle(ENTRY);
  try {
    return await renderVideo({ bundleDir: b.dir, publicDir, id: ID, props, output, concurrency, signal, crf: 16, onProgress: (p) => onProgress(p.progress) });
  } finally {
    b.cleanup();
  }
}
