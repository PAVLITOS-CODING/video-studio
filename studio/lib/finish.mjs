// Optional finishing pass: takes the rendered (silent) video and runs it through Concat for the
// things Remotion does not do: film grain, halation/glow, vignette, grading, true 60 fps export.
// Audio is not touched here; the pipeline muxes it afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { findConcat, openConcat } from "./concat.mjs";

/** Named looks. Each entry is a Concat effect id (see `effects_list`) laid over the whole clip. */
export const FINISH_PRESETS = {
  clean: { label: "Smooth 60 fps only", effects: [] },
  film: {
    // No film grain on purpose: moving grain cannot be compressed (800+ MB for one minute at 1080p60).
    label: "Subtle film look (warm highlight halo, soft corners)",
    effects: [
      ["concat.halation", "Halation", { threshold: 88, radius: 16, amount: 14 }],
      ["concat.vignette", "Vignette", { strength: 22 }],
    ],
  },
  glow: {
    label: "Soft glow and bloom",
    effects: [
      ["concat.glow", "Glow", { amount: 18 }],
      ["concat.vignette", "Vignette", { strength: 20 }],
    ],
  },
};

export const finishAvailable = () => Boolean(findConcat());

function probe(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,duration", "-of", "json", file], { encoding: "utf8", windowsHide: true });
  const s = JSON.parse(r.stdout).streams[0];
  return { width: Number(s.width), height: Number(s.height), seconds: Number(s.duration) };
}

/**
 * finishVideo({ input, output, workDir, preset, fps, emit }) -> output path (video only, limited-range BT.709).
 * Concat may write only under the home folder plus the folders we pass it, which openConcat arranges.
 */
export async function finishVideo({ input, output, workDir, preset = "film", fps = 60, crf = 23, emit = () => {} }) {
  const look = FINISH_PRESETS[preset];
  if (!look) throw new Error(`Unknown finish preset "${preset}". Use: ${Object.keys(FINISH_PRESETS).join(", ")}`);
  const { width, height, seconds } = probe(input);
  const root = path.resolve(workDir);
  fs.rmSync(path.join(root, "proj"), { recursive: true, force: true });
  fs.mkdirSync(root, { recursive: true });
  const project = path.join(root, "proj").replaceAll("\\", "/");

  emit({ stage: "finish", pct: 0, msg: "Starting Concat" });
  const c = await openConcat({ roots: [root, path.dirname(path.resolve(output)), path.dirname(path.resolve(input))] });
  try {
    await c.tool("project_create", { location: root.replaceAll("\\", "/"), name: "proj", video: { width, height, rateNum: 30, rateDen: 1 } });
    const media = await c.tool("media_import", { path: project, file: path.resolve(input).replaceAll("\\", "/") });
    const tl = media.timeline;
    const [videoTrack, ...above] = [...tl.tracks].sort((a, b) => b.index - a.index).map((t) => t.id); // lowest lane first
    await c.tool("clip_add", { path: project, mediaId: media.createdId, trackId: videoTrack, start: 0 });
    for (const [effectId, name, params] of look.effects) {
      const layer = await c.tool("effect_layer_add", { path: project, start: 0, duration: seconds, effectId, name, trackId: above[0] });
      for (const [key, value] of Object.entries(params ?? {})) await c.tool("effect_key_set", { path: project, clipId: layer.createdId, entry: 0, key, at: 0, value });
    }
    const job = await c.tool("export_start", { path: project, output: path.resolve(output).replaceAll("\\", "/"), rateNum: fps, rateDen: 1, crf });
    const jobId = job.job ?? job.name ?? job.id;
    for (;;) {
      const s = await c.tool("export_wait", { job: jobId, timeoutSeconds: 20 });
      const state = String(s.state ?? s.status ?? "");
      if (typeof s.progress === "number") emit({ stage: "finish", pct: s.progress, msg: `Finishing video ${Math.round(s.progress * 100)}%` });
      if (/done|complete|finished/i.test(state) || s.done) break;
      if (/fail|error|cancel/i.test(state)) throw new Error(`Concat export failed: ${JSON.stringify(s).slice(0, 400)}`);
    }
  } finally {
    c.close();
  }
  if (!fs.existsSync(output)) throw new Error("Concat finished but wrote no file.");
  return output;
}
