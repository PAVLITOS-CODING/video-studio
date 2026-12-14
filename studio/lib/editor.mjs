// "Edit in xFlow": turns a built job into a xFlow project so a person can fine-tune it on a real timeline
// (trim and reorder scenes, move voice lines, restyle captions, add effects) and export from there.
//   lane layout: scene clips (picture) | captions | one voice clip per scene | music
// Needs a finished `build` (it reuses jobs/<id>/work/*). xFlow is a separate program, see lib/xflow.mjs.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { findEditor, openEditor } from "./xflow.mjs";
import { DEFAULT_MUSIC } from "./env.mjs";
import { loadJob, readJson, renderEditorPicture } from "./pipeline.mjs";

const fwd = (p) => path.resolve(p).replaceAll("\\", "/");

export function editorAvailable() {
  return Boolean(findEditor());
}

/** Builds jobs/<id>/editor/<name>/ and returns { project, scenes, captions }. */
export async function exportToEditor(jobDir, emit = () => {}) {
  const work = path.join(jobDir, "work");
  const propsFile = path.join(work, "props.json");
  if (!fs.existsSync(propsFile)) throw new Error("Build the video first (there is nothing to edit yet).");
  const props = readJson(propsFile);
  const { video } = loadJob(jobDir);
  // Captions must not be burned into the picture, or they could not be edited (and would show twice).
  let picture = props.captions ? null : path.join(work, "silent.mp4");
  if (!picture) {
    const cached = path.join(work, "silent-nocaptions.mp4");
    const fresh = fs.existsSync(cached) && fs.statSync(cached).mtimeMs >= fs.statSync(propsFile).mtimeMs;
    picture = fresh ? cached : await renderEditorPicture(jobDir, emit);
  }
  if (!fs.existsSync(picture)) throw new Error("The rendered picture is missing; build the video again.");

  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
  const location = path.join(jobDir, "editor");
  const name = `project-${stamp}`;
  fs.mkdirSync(location, { recursive: true });
  const project = fwd(path.join(location, name));
  const fps = props.fps;
  const at = (frame) => frame / fps;

  emit({ stage: "editor", pct: 0, msg: "Starting xFlow" });
  const c = await openEditor({ roots: [location, jobDir] });
  try {
    await c.tool("project_create", { location: fwd(location), name, video: { width: props.width, height: props.height, rateNum: fps, rateDen: 1 } });
    const media = {};
    const importFile = async (file) => (media[file] ??= (await c.tool("media_import", { path: project, file: fwd(file) })).createdId);

    // picture, cut into one clip per scene
    const first = await c.tool("media_import", { path: project, file: fwd(picture) });
    const lowest = [...first.timeline.tracks].sort((a, b) => b.index - a.index)[0].id;
    let tl = (await c.tool("clip_add", { path: project, mediaId: first.createdId, trackId: lowest, start: 0 })).timeline;
    for (const s of props.scenes.slice(1)) {
      const ids = tl.clips.filter((k) => k.track === lowest).map((k) => k.id);
      tl = (await c.tool("clips_split", { path: project, clipIds: ids, time: at(s.startFrame) })).timeline;
    }
    emit({ stage: "editor", pct: 0.4, msg: "Adding voice and music" });

    // voice: one clip per scene, where the pipeline placed it
    const voiceLane = (await c.tool("track_add", { path: project, bottom: true })).createdId;
    let voiceClips = 0;
    for (const s of props.scenes) {
      const wav = path.join(work, "voice", `${s.id}.wav`);
      if (!s.voiceFrames || !fs.existsSync(wav)) continue;
      await c.tool("clip_add", { path: project, mediaId: await importFile(wav), trackId: voiceLane, start: at(s.startFrame + s.leadFrames) });
      voiceClips++;
    }

    // music
    let music = null;
    if (video?.music === true && fs.existsSync(DEFAULT_MUSIC)) music = DEFAULT_MUSIC;
    else if (typeof video?.music === "string" && fs.existsSync(path.join(jobDir, "assets", video.music))) music = path.join(jobDir, "assets", video.music);
    else if (video?.music && typeof video.music === "object") {
      // composed by the build (lib/music.mjs): take the newest track, else the default music
      const dir = path.join(work, "music");
      const made = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^gen-.*\.wav$/.test(f)).map((f) => path.join(dir, f)) : [];
      made.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
      music = made[0] ?? (fs.existsSync(DEFAULT_MUSIC) ? DEFAULT_MUSIC : null);
    }
    if (music) {
      const lane = (await c.tool("track_add", { path: project, bottom: true })).createdId;
      const total = props.durationInFrames / fps;
      const added = await c.tool("clip_add", { path: project, mediaId: await importFile(music), trackId: lane, start: 0 });
      const clip = added.timeline.clips.find((k) => k.track === lane);
      if (clip) {
        await c.tool("clip_update", { path: project, clipId: clip.id, patch: { volume: 0.35, fadeIn: 1.5, fadeOut: 3 } });
        const over = clip.start + clip.duration - total;
        if (over > 0.1) await c.tool("clip_trim", { path: project, clipId: clip.id, edge: "end", delta: -over });
      }
    }

    // captions
    const captions = [];
    if (props.captions) for (const s of props.scenes) for (const k of s.caption ?? []) captions.push({ start: at(s.startFrame + k.from), end: at(s.startFrame + k.to), text: k.text });
    if (captions.length) await c.tool("captions_add", { path: project, captions, style: { fontSize: props.height > props.width ? 0.034 : 0.05, fontWeight: 800, background: "#000000aa" } });

    await c.tool("project_save", { path: project });
    emit({ stage: "editor", pct: 1, msg: "Editor project ready" });
    return { project, scenes: props.scenes.length, voiceClips, captions: captions.length, music: Boolean(music) };
  } finally {
    c.close();
  }
}

/** Opens the project in xFlow's own window (detached, so it keeps running after the CLI/UI call returns). */
export function openInEditor(project) {
  const exe = findEditor();
  if (!exe) throw new Error("xFlow is not installed.");
  // `start` gives the new window focus; a plain detached spawn opens it minimized on Windows.
  const p = process.platform === "win32"
    ? spawn("cmd", ["/c", "start", "", exe, "--project", path.resolve(project)], { detached: true, stdio: "ignore", windowsHide: true })
    : spawn(exe, ["--project", path.resolve(project)], { detached: true, stdio: "ignore" });
  p.unref();
}
