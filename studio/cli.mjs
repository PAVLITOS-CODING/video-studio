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
// Motion design (studio/MOTION.md; never video.json):
//   node studio/cli.mjs motion new "what it shows" [--states "button,loader,..."] [--accent #hex] [--format 1:1|16:9|9:16]
//                                  [--song file.mp3] [--bars 7] [--bpm 120] [--mood bright|calm|dark] [--reference ref.mp4]
//   node studio/cli.mjs motion <job> [--approve] [--yes] [--change "..."] [--step beats|plan|html|beatcheck|render] [--again]
//        steps: beats -> plan -> (approve) -> html -> beatcheck -> (approve) -> render. Without --approve/--yes it stops at each gate.
//   node studio/cli.mjs motion-batch <folder-of-mp4> [--mix] [--parallel 1|2] [--yes] [--format auto|1:1|16:9|9:16] [--song f]
//   node studio/cli.mjs motion-batch --resume <batch-id> [--approve-all]
//   node studio/cli.mjs motion-setup       install Playwright + its Chromium once (checksummed)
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
  } else if (cmd === "motion" || cmd === "motion-batch" || cmd === "motion-setup") {
    await motionCommand(cmd, target, rest);
  } else {
    console.log("Usage: node studio/cli.mjs <doctor|validate|preview|build|animate|finish|edit|motion|motion-batch|motion-setup> [job-folder | photo] [--json]");
    process.exit(2);
  }
} catch (e) {
  if (json) console.log(JSON.stringify({ event: "error", message: e.message, errors: e.errors }));
  else console.error("\nFAILED: " + e.message);
  process.exit(1);
}

async function motionCommand(cmd, target, rest) {
  const flag = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d);
  const emit = (e) => say({ event: "progress", ...e });
  if (cmd === "motion-setup") {
    const { setupMotionBrowser } = await import("./lib/motion/browser.mjs");
    const msg = setupMotionBrowser((m) => console.log(m));
    if (json) console.log(JSON.stringify({ event: "done", cmd, msg }));
    else console.log(msg);
    return;
  }
  const M = await import("./lib/motion/pipeline.mjs");
  if (cmd === "motion" && target === "new") {
    const valueFlags = ["--states", "--accent", "--format", "--song", "--bars", "--bpm", "--mood", "--reference", "--notes"];
    const about = rest.find((x, i) => !x.startsWith("--") && !valueFlags.includes(rest[i - 1])) ?? "";
    const { id, dir } = newJobDir(JOBS_DIR, about.split(/\s+/).slice(0, 4).join(" ") || "motion");
    const brief = { about, states: (flag("--states", "") || "").split(",").map((s) => s.trim()).filter(Boolean), accent: flag("--accent", null), format: flag("--format", "1:1"), song: flag("--song", null), bars: flag("--bars") ? Number(flag("--bars")) : null, bpm: Number(flag("--bpm", 120)), mood: flag("--mood", "bright"), notes: flag("--notes", "") };
    if (flag("--reference")) {
      const R = await import("./lib/motion/reference.mjs");
      const ref = await R.analyzeReference(path.resolve(flag("--reference")), emit);
      brief.style = await R.styleFromReference(ref, emit);
      brief.reference = { name: ref.analysis.name, sha1: ref.sha1 };
      brief.bars ??= brief.style.bars;
      brief.bpm = brief.style.bpm;
      if (!flag("--format")) brief.format = brief.style.format;
    }
    M.writeBrief(dir, brief);
    fs.writeFileSync(path.join(dir, "job.json"), JSON.stringify({ id, kind: "motion", status: "motion", createdAt: Date.now(), title: about.slice(0, 60) || "Motion design" }, null, 1));
    say({ stage: "info", msg: `Job ${id} (${dir})` });
    const s = await M.runMotion(dir, emit, { yes: rest.includes("--yes") });
    report({ job: id, dir, ...s });
    return;
  }
  if (cmd === "motion") {
    const dir = jobDirOf(target);
    if (!dir || !fs.existsSync(path.join(dir, "motion.json"))) throw new Error("Usage: node studio/cli.mjs motion <job-folder> [--approve] [--yes] [--change \"...\"] [--step ...]   (or: motion new \"what it shows\")");
    const s = await M.runMotion(dir, emit, { step: flag("--step", "all"), approveGate: rest.includes("--approve") ? "auto" : null, yes: rest.includes("--yes"), change: flag("--change", null), again: rest.includes("--again") });
    report({ dir, ...s });
    return;
  }
  // motion-batch
  const B = await import("./lib/motion/batch.mjs");
  let b;
  if (target === "--resume") b = B.readBatch(rest[0]);
  else {
    const folder = target && path.resolve(target);
    if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) throw new Error("Usage: node studio/cli.mjs motion-batch <folder-of-mp4> [--mix] [--parallel 1|2] [--yes]   or   motion-batch --resume <batch-id> [--approve-all]");
    b = B.createBatchFromFolder(folder, { mode: rest.includes("--mix") ? "mix" : "each", parallel: Number(flag("--parallel", 1)), autoApprove: rest.includes("--yes"), format: flag("--format", "auto"), song: flag("--song", null) && path.resolve(flag("--song")), accent: flag("--accent", null), about: flag("--about", ""), notes: flag("--notes", "") });
    say({ stage: "info", msg: `Batch ${b.id}: ${b.items.length} reference(s), mode ${b.mode}` });
  }
  if (rest.includes("--approve-all")) B.approveBatch(b.id);
  const done = await B.runBatch(b.id, (e) => say({ event: "progress", ...e, msg: `[${e.name ?? e.item}] ${e.msg}` }));
  const summary = B.writeSummary(b.id);
  if (json) console.log(JSON.stringify({ event: "done", cmd, batch: done.id, status: done.status, summary, items: done.items.map((x) => ({ name: x.name, status: x.status, job: x.job, error: x.error })) }));
  else {
    console.log(`\nBatch ${done.id}: ${done.status}`);
    for (const x of done.items) console.log(`  ${x.status.padEnd(14)} ${x.name}${x.job ? `  -> jobs/${x.job}` : ""}${x.error ? `\n      ${x.error.split("\n")[0]}` : ""}`);
    console.log(`Summary: ${summary}`);
    if (done.status === "review") console.log(`Waiting for approval. Check the plans/stills, then: node studio/cli.mjs motion-batch --resume ${done.id} --approve-all`);
  }
}

function report(s) {
  const gate = s.stage === "plan-review" ? "The plan (work/plan.json) waits for approval: node studio/cli.mjs motion <job> --approve   (or --change \"...\")" : s.stage === "stills-review" ? "The beat stills (work/beatcheck/*.png) wait for approval: node studio/cli.mjs motion <job> --approve   (or --change \"...\")" : null;
  if (json) console.log(JSON.stringify({ event: "done", cmd: "motion", ...s }));
  else {
    console.log(`\nStage: ${s.stage}${s.outputs?.length ? `\nVideo: ${path.join(s.dir ?? "", "output", s.outputs.at(-1).video)}` : ""}`);
    for (const w of [...(s.planWarnings ?? []), ...(s.warnings ?? [])]) console.log("warning " + w);
    if (gate) console.log(gate);
  }
}
