#!/usr/bin/env node
// Studio command line. The web UI calls this, and so can you.
//   node studio/cli.mjs doctor
//   node studio/cli.mjs validate <job-folder | video.json>
//   node studio/cli.mjs preview  <job-folder>      quick storyboard images (no voice)
//   node studio/cli.mjs build    <job-folder>      the real video
// Add --json to get one JSON object per line (used by the UI).
import fs from "node:fs";
import path from "node:path";
import { doctor, JOBS_DIR } from "./lib/env.mjs";
import { build, loadJob, preview } from "./lib/pipeline.mjs";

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
  } else {
    console.log("Usage: node studio/cli.mjs <doctor|validate|preview|build> [job-folder] [--json]");
    process.exit(2);
  }
} catch (e) {
  if (json) console.log(JSON.stringify({ event: "error", message: e.message, errors: e.errors }));
  else console.error("\nFAILED: " + e.message);
  process.exit(1);
}
