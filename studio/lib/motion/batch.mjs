// Bulk references -> similar videos. One batch = studio-data/batches/<id>/batch.json (resumable: every step is saved,
// analyses and style briefs are cached by the reference's content, jobs are reused when a batch is resumed).
//   mode "each" (default): one original video per reference.   mode "mix": all style briefs merged into one video.
// "Similar" = same structure, pacing, palette feel and motion language, with ORIGINAL content. The reference's
// frames, audio, text, logos and layout are never reused; recognisable brands are abstracted and listed.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { concurrency, JOBS_DIR } from "../env.mjs";
import { newJobDir } from "../pipeline.mjs";
import { analyzeReference, DATA_DIR, mixStyles, styleFromReference } from "./reference.mjs";
import { approve, paths, readState, runMotion, writeBrief } from "./pipeline.mjs";

export const BATCH_DIR = path.join(DATA_DIR, "batches");
const VIDEO = /\.(mp4|mov|m4v|webm|mkv)$/i;
const noop = () => {};

export const batchFile = (id) => path.join(BATCH_DIR, id, "batch.json");
export const readBatch = (id) => JSON.parse(fs.readFileSync(batchFile(id), "utf8"));
function saveBatch(b) {
  b.updatedAt = Date.now();
  const f = batchFile(b.id);
  fs.writeFileSync(f + ".tmp", JSON.stringify(b, null, 1));
  fs.renameSync(f + ".tmp", f);
}
export function listBatches() {
  if (!fs.existsSync(BATCH_DIR)) return [];
  return fs.readdirSync(BATCH_DIR).filter((d) => fs.existsSync(batchFile(d))).map(readBatch).sort((a, b) => b.createdAt - a.createdAt);
}

/** files: reference video paths (copied into the batch folder so the queue survives the originals moving). */
export function createBatch(files, { mode = "each", about = "", accent = null, format = "auto", song = null, notes = "", autoApprove = false, states = [], parallel = 1, owner = null } = {}) {
  const vids = files.filter((f) => VIDEO.test(f) && fs.existsSync(f));
  if (!vids.length) throw new Error("No reference videos (.mp4, .mov, .webm, .mkv) were given.");
  const id = `${new Date().toISOString().slice(0, 10)}-batch-${crypto.randomBytes(3).toString("hex")}`;
  const dir = path.join(BATCH_DIR, id);
  fs.mkdirSync(path.join(dir, "refs"), { recursive: true });
  const used = new Set();
  const items = vids.map((f, i) => {
    let name = path.basename(f).replace(/[^\w.-]+/g, "-");
    while (used.has(name)) name = `${i}-${name}`;
    used.add(name);
    fs.copyFileSync(f, path.join(dir, "refs", name));
    return { i, name, file: `refs/${name}`, status: "queued", job: null, sha1: null, progress: null, error: null };
  });
  let songCopy = null;
  if (song) {
    songCopy = path.join(dir, `song${path.extname(song).toLowerCase()}`);
    fs.copyFileSync(song, songCopy);
  }
  const b = { id, owner, createdAt: Date.now(), mode: mode === "mix" ? "mix" : "each", status: "queued", parallel: Math.max(1, Math.min(2, Number(parallel) || 1)), options: { about, accent, format, song: songCopy, notes, autoApprove: Boolean(autoApprove), states }, items, mixJob: null };
  saveBatch(b);
  return b;
}

/** A batch from a folder of .mp4 files. */
export function createBatchFromFolder(folder, opts) {
  const files = fs.readdirSync(folder).filter((f) => VIDEO.test(f)).sort().map((f) => path.join(folder, f));
  return createBatch(files, opts);
}

function jobFor(b, label) {
  const { id, dir } = newJobDir(JOBS_DIR, label);
  fs.writeFileSync(path.join(dir, "job.json"), JSON.stringify({ id, kind: "motion", status: "motion", createdAt: Date.now(), title: label.startsWith("like-") ? `Like ${label.slice(5)}` : "Mix of the references", batch: b.id, owner: b.owner ?? null }, null, 1));
  return { id, dir };
}

const itemStatus = (stage) => ({ "plan-review": "review-plan", "stills-review": "review-stills", done: "done", error: "error" })[stage] ?? "working";

async function runJob(b, jobId, style, ref, emit) {
  const dir = path.join(JOBS_DIR, jobId);
  if (!fs.existsSync(path.join(dir, "motion.json"))) {
    const o = b.options;
    writeBrief(dir, {
      about: o.about || "An original seamless UI motion loop that moves like the reference: same structure, pacing and motion language, new content.",
      states: o.states,
      accent: o.accent ?? style.palette?.accent ?? null,
      format: o.format && o.format !== "auto" ? o.format : style.format,
      bars: style.bars,
      bpm: style.bpm,
      song: o.song,
      notes: o.notes,
      style,
      reference: ref,
    });
  }
  if (b.options.autoApprove) approve(dir, "all");
  const s = await runMotion(dir, emit, { yes: b.options.autoApprove });
  return s;
}

/** Runs (or resumes) a batch. Stops each item at its approval gates unless the batch auto-approves. */
/** The process working on a batch right now, if any (so the UI and the CLI never run one batch twice). */
export function batchRunner(b) {
  if (!b?.pid || b.status !== "running") return null;
  try {
    process.kill(b.pid, 0);
    return b.pid;
  } catch {
    return null; // that process is gone (closed or crashed): the batch can be resumed
  }
}

export async function runBatch(id, emit = noop) {
  const b = readBatch(id);
  const other = batchRunner(b);
  if (other && other !== process.pid) throw new Error(`Batch ${id} is already being worked on (process ${other}). Wait for it to finish.`);
  b.pid = process.pid;
  b.status = "running";
  b.error = null;
  saveBatch(b);
  const bdir = path.join(BATCH_DIR, id);
  const parallel = b.parallel;
  process.env.STUDIO_RENDER_WORKERS = String(Math.max(2, Math.floor(concurrency() / parallel)));
  let last = 0;
  const progress = (it) => (e) => {
    it.progress = { stage: e.stage, pct: e.pct, msg: e.msg };
    emit({ ...e, item: it.i, name: it.name });
    if (Date.now() - last > 700) {
      last = Date.now();
      const cur = readBatch(id);
      cur.items[it.i] = { ...cur.items[it.i], progress: it.progress, status: it.status };
      saveBatch(cur);
    }
  };
  const update = (it, patch) => {
    Object.assign(it, patch);
    const cur = readBatch(id);
    cur.items[it.i] = { ...it };
    if (patch.mixJob) cur.mixJob = patch.mixJob;
    saveBatch(cur);
  };

  async function prepare(it) {
    if (it.status === "queued" || it.status === "analyzing" || !it.sha1) {
      update(it, { status: "analyzing", error: null });
      const ref = await analyzeReference(path.join(bdir, it.file), progress(it));
      update(it, { sha1: ref.sha1, duration: ref.analysis.duration, format: ref.analysis.format, size: `${ref.analysis.width}x${ref.analysis.height}` });
    }
    const ref = await analyzeReference(path.join(bdir, it.file), noop);
    update(it, { status: "styling" });
    const style = await styleFromReference(ref, progress(it));
    update(it, { abstracted: style.abstracted ?? [] });
    return { ref, style };
  }

  const items = b.items;
  try {
    if (b.mode === "each") {
      const queue = items.filter((it) => it.status !== "done");
      async function worker() {
        for (let it; (it = queue.shift()); ) {
          try {
            const { ref, style } = await prepare(it);
            if (!it.job) update(it, { job: jobFor(b, `like-${it.name.replace(/\.[a-z0-9]+$/i, "")}`).id });
            update(it, { status: "working" });
            const s = await runJob(readBatch(id), it.job, style, { name: it.name, sha1: ref.sha1 }, progress(it));
            update(it, { status: itemStatus(s.stage), progress: null, error: s.error ?? null });
          } catch (e) {
            update(it, { status: "error", error: e.message, progress: null });
          }
        }
      }
      await Promise.all(Array.from({ length: parallel }, worker));
    } else {
      const styles = [];
      for (const it of items) {
        try {
          const { style } = await prepare(it);
          styles.push(style);
          update(it, { status: "analysed" });
        } catch (e) {
          update(it, { status: "error", error: e.message });
        }
      }
      if (!styles.length) throw new Error("No reference could be analysed.");
      let cur = readBatch(id);
      if (!cur.mixJob) {
        const mixed = styles.length > 1 ? await mixStyles(styles) : styles[0];
        fs.writeFileSync(path.join(bdir, "mixed-style.json"), JSON.stringify(mixed, null, 1));
        cur = readBatch(id);
        cur.mixJob = jobFor(cur, "mix-of-references").id;
        saveBatch(cur);
      }
      const mixed = JSON.parse(fs.readFileSync(path.join(bdir, "mixed-style.json"), "utf8"));
      const s = await runJob(readBatch(id), readBatch(id).mixJob, mixed, { name: items.map((x) => x.name).join(", "), sha1: items.map((x) => x.sha1).join(",") }, (e) => emit({ ...e, item: "mix" }));
      for (const it of items) if (it.status !== "error") update(it, { status: itemStatus(s.stage), job: readBatch(id).mixJob });
    }
    const fin = readBatch(id);
    fin.status = fin.items.every((x) => x.status === "done") ? "done" : fin.items.some((x) => x.status.startsWith("review")) ? "review" : fin.items.some((x) => x.status === "error") ? "error" : "stopped";
    saveBatch(fin);
  } catch (e) {
    const fin = readBatch(id);
    fin.status = "error";
    fin.error = e.message;
    saveBatch(fin);
    throw e;
  } finally {
    const end = readBatch(id);
    end.pid = null;
    saveBatch(end);
    writeSummary(id);
  }
  return readBatch(id);
}

/** Approves every job in the batch (plans and renders); run the batch again to continue. */
export function approveBatch(id) {
  const b = readBatch(id);
  const jobs = new Set([...b.items.map((x) => x.job), b.mixJob].filter(Boolean));
  for (const j of jobs) if (fs.existsSync(path.join(JOBS_DIR, j))) approve(path.join(JOBS_DIR, j), "all");
  b.options.autoApprove = true;
  for (const it of b.items) if (it.status.startsWith("review")) it.status = "working";
  saveBatch(b);
  return b;
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/**
 * The summary page: each reference next to its result, plus what was abstracted. `link(kind, x)` makes the address of
 * a contact sheet (kind "contact": x.sha1, x.file) or a result video (kind "video": x.job, x.name, x.file).
 */
export function summaryHtml(id, link) {
  const b = readBatch(id);
  const rows = b.items.map((it) => {
    const contact = it.sha1 ? path.join(DATA_DIR, "references", it.sha1, "contact.png") : null;
    const jobDir = it.job ? path.join(JOBS_DIR, it.job) : null;
    const st = jobDir && fs.existsSync(paths(jobDir).state) ? readState(jobDir) : null;
    const out = st?.outputs?.at(-1);
    const video = out ? path.join(jobDir, "output", out.video) : null;
    return `<tr><td><b>${esc(it.name)}</b><br><small>${esc(it.size ?? "")} ${it.duration ? `${it.duration.toFixed(1)} s` : ""}</small>${contact && fs.existsSync(contact) ? `<br><img src="${esc(link("contact", { sha1: it.sha1, file: contact }))}">` : ""}</td>
      <td>${video ? `<video src="${esc(link("video", { job: it.job, name: out.video, file: video }))}" controls loop muted></video><br><small>${esc(out.video)} · ${out.size} · ${out.fps} fps</small>` : `<i>${esc(it.status)}</i>${it.error ? `<pre>${esc(it.error)}</pre>` : ""}`}</td>
      <td>${(it.abstracted ?? []).length ? `<b>Abstracted:</b><ul>${it.abstracted.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : "<small>Nothing recognisable needed abstracting.</small>"}${it.job ? `<br><small>job ${esc(it.job)}</small>` : ""}</td></tr>`;
  });
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Batch ${esc(b.id)}</title><style>
body{font-family:system-ui,sans-serif;margin:32px;background:#f4f2ef;color:#111}table{border-collapse:collapse;width:100%}td{vertical-align:top;padding:14px;border-bottom:1px solid #ddd;background:#fff}
td:last-child{width:220px}img,video{max-width:100%;max-height:420px;border-radius:8px;margin-top:8px}pre{white-space:pre-wrap;font-size:12px;color:#a00}small{color:#666}</style></head><body>
<h1>Reference vs result</h1><p>Batch ${esc(b.id)} · mode <b>${esc(b.mode)}</b> · ${b.items.length} reference${b.items.length === 1 ? "" : "s"} · ${esc(b.status)}</p>
<p><small>Each result keeps the reference's structure, pacing, palette feel and motion language, with original content. No frames, audio, text, logos or layouts of the references are used; the music is generated royalty-free or the person's own.</small></p>
<table><tr><th>Reference (analysed)</th><th>Result</th><th>Notes</th></tr>${rows.join("\n")}</table></body></html>`;
  return html;
}

/** Writes studio-data/batches/<id>/summary.html with links relative to it, so it opens straight from the folder. */
export function writeSummary(id) {
  const dir = path.join(BATCH_DIR, id);
  const rel = (f) => path.relative(dir, f).split(path.sep).map(encodeURIComponent).join("/");
  const f = path.join(dir, "summary.html");
  fs.writeFileSync(f, summaryHtml(id, (kind, x) => rel(x.file)));
  return f;
}
