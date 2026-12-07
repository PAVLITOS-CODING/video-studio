#!/usr/bin/env node
// Studio command line. The web UI calls this, and so can you.
//   node studio/cli.mjs doctor
//   node studio/cli.mjs validate <job-folder | video.json>
//   node studio/cli.mjs preview  <job-folder>      quick storyboard images (no voice)
//   node studio/cli.mjs build    <job-folder>      the real video
//   node studio/cli.mjs animate  <photo> "what the letters should do" [--seconds 10] [--format 9:16] [--preview]
//                                          a photo of a sign/logo -> a video where its letters come alive
//   node studio/cli.mjs finish   <video.mp4> [--preset film|glow|clean] [--fps 60] [--out file.mp4]
//                                          polish an existing video through xFlow (needs xFlow installed)
//   node studio/cli.mjs edit     <job-folder> [--no-open]
//                                          turn a built job into a xFlow timeline project and open it (needs xFlow)
// Add --json to get one JSON object per line (used by the UI).
import fs from "node:fs";
import path from "node:path";
import { doctor, JOBS_DIR } from "./lib/env.mjs";
import os from "node:os";
import { build, loadJob, newJobDir, preview } from "./lib/pipeline.mjs";
import { finishVideo } from "./lib/finish.mjs";
import { exportToEditor, openInEditor } from "./lib/editor.mjs";

const [cmd, target, ...rest] = process.argv.slice(2);
const json = rest.includes("--json") || target === "--json";
const say = (o) => (json ? console.log(JSON.stringify(o)) : o.msg && console.log(`[${o.stage ?? "info"}] ${o.msg}`));

function jobDirOf(t) {
  if (!t) return null;
  if (t.endsWith(".json")) return path.dirname(path.resolve(t));
  const direct = path.resolve(t);
  return fs.existsSync(direct) ? direct : path.join(JOBS_DIR, t);
}

try {
  if (cmd === "doctor") {
    const checks = doctor();
    if (json) console.log(JSON.stringify({ event: "doctor", checks }));
    else checks.forEach((c) => console.log(`${c.ok ? "OK     " : "MISSING"} ${c.label}${c.ok ? "" : "  -> " + c.fix}`));
    process.exit(checks.every((c) => c.ok) ? 0 : 1);
  } else if (cmd === "gen") {
    // AI studio maintenance. Nothing here spends money: generations are made in the web UI with a price check.
    const { loadCatalog, syncCatalog, acceptLive } = await import("./gen/catalog/catalog.mjs");
    const { getSecret } = await import("./gen/core/secrets.mjs");
    if (target === "sync") {
      const snapshot = rest.includes("--snapshot");
      await syncCatalog({ falKey: getSecret("fal"), target: snapshot ? "snapshot" : "live", log: (m) => console.log(m) });
      console.log(snapshot ? "Snapshot updated (commit studio/gen/catalog/snapshot.json)." : "Live schemas/prices saved to studio-data/cache/live-models.json.");
    } else if (target === "accept") {
      const ids = rest[0] === "all" ? loadCatalog().models.filter((m) => m.priceStale).map((m) => m.id) : rest.filter((x) => !x.startsWith("--"));
      console.log(`Accepted: ${acceptLive(ids).join(", ") || "nothing"}. Update the rates in studio/gen/catalog/models.json if the price itself changed.`);
    }
    for (const m of loadCatalog().models) console.log(`${m.available ? "OK     " : m.priceStale ? "PRICE? " : "OFF    "} ${m.id.padEnd(24)} ${m.endpoint}${m.problem ? `  -> ${m.problem}` : ""}`);
  } else if (cmd === "validate") {
    const dir = jobDirOf(target);
    const r = loadJob(dir);
    if (json) console.log(JSON.stringify({ event: "validate", ok: r.errors.length === 0, errors: r.errors, warnings: r.warnings }));
    else {
      r.errors.forEach((e) => console.log("ERROR  " + e));
      r.warnings.forEach((w) => console.log("warning " + w));
      if (!r.errors.length) console.log(`OK - ${r.video.scenes.length} scenes.`);
    }
    process.exit(r.errors.length ? 1 : 0);
  } else if (cmd === "preview" || cmd === "build") {
    const dir = jobDirOf(target);
    const fn = cmd === "preview" ? preview : build;
    const result = await fn(dir, (e) => say({ event: "progress", ...e }));
    if (json) console.log(JSON.stringify({ event: "done", cmd, ...result }));
    else console.log("\nDone:", JSON.stringify(result, null, 2));
  } else if (cmd === "animate") {
    const photo = target && path.resolve(target);
    if (!photo || !fs.existsSync(photo)) throw new Error('Usage: node studio/cli.mjs animate <photo> "what the letters should do" [--seconds 10] [--format 9:16] [--preview]');
    const valueFlags = ["--seconds", "--format"];
    const flag = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d);
    const prompt = rest.find((x, i) => !x.startsWith("--") && !valueFlags.includes(rest[i - 1])) ?? "";
    const base = path.basename(photo, path.extname(photo));
    const { id, dir } = newJobDir(JOBS_DIR, `${base}-alive`);
    const asset = `photo${path.extname(photo).toLowerCase()}`;
    fs.copyFileSync(photo, path.join(dir, "assets", asset));
    const scene = { type: "animate", image: asset, duration: Number(flag("--seconds", 10)), ...(prompt ? { direction: prompt } : {}) };
    fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ title: `${base} alive`, format: flag("--format", "9:16"), theme: "night", music: false, captions: false, scenes: [scene] }, null, 2));
    say({ stage: "info", msg: `Job ${id}` });
    const r = loadJob(dir);
    if (r.errors.length) throw Object.assign(new Error("The script has problems:\n- " + r.errors.join("\n- ")), { errors: r.errors });
    const fn = rest.includes("--preview") ? preview : build;
    const result = await fn(dir, (e) => say({ event: "progress", ...e }));
    if (json) console.log(JSON.stringify({ event: "done", cmd, job: id, ...result }));
    else console.log("\nDone:", JSON.stringify({ job: id, ...result }, null, 2));
  } else if (cmd === "edit") {
    const dir = jobDirOf(target);
    const r = await exportToEditor(dir, (e) => say({ event: "progress", ...e }));
    if (!rest.includes("--no-open")) openInEditor(r.project);
    if (json) console.log(JSON.stringify({ event: "done", cmd, ...r }));
    else console.log(`
Editor project: ${r.project}
${r.scenes} scene clips, ${r.voiceClips} voice clips, ${r.captions} captions${r.music ? ", music" : ""}.`);
  } else if (cmd === "finish") {
    const input = target && path.resolve(target);
    if (!input || !fs.existsSync(input)) throw new Error("Usage: node studio/cli.mjs finish <video.mp4> [--preset film|glow|clean] [--fps 60] [--out file.mp4]");
    const flag = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d);
    const preset = flag("--preset", "film");
    const out = path.resolve(flag("--out", path.join(path.dirname(input), `${path.basename(input, path.extname(input))}-${preset}.mp4`)));
    if (fs.existsSync(out)) throw new Error(`${out} already exists; choose another --out (finished exports are never overwritten).`);
    const work = fs.mkdtempSync(path.join(os.homedir(), ".studio-finish-"));
    try {
      await finishVideo({ input, output: out, workDir: work, preset, fps: Number(flag("--fps", 60)), emit: (e) => say({ event: "progress", ...e }) });
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
    if (json) console.log(JSON.stringify({ event: "done", cmd, video: out }));
    else console.log("\nDone:", out);
  } else {
    console.log("Usage: node studio/cli.mjs <doctor|validate|preview|build|animate|finish|edit> [job-folder | photo] [--json]");
    process.exit(2);
  }
} catch (e) {
  if (json) console.log(JSON.stringify({ event: "error", message: e.message, errors: e.errors }));
  else console.error("\nFAILED: " + e.message);
  process.exit(1);
}
