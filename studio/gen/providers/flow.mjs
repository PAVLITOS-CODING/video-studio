import { pathToFileURL, fileURLToPath } from "node:url";
// Google Flow through the user's own subscription, driven by the local flow-mcp program
// (https://github.com/GTAI-1/flow-mcp, installed in ~/flow-mcp). Costs Flow credits, not money.
//
// flow-mcp runs ONE "owner" process that drives a dedicated Chrome window and keeps a paced queue (one generation at a
// time). Every other client (Claude Code's MCP, its own Studio panel, this studio) talks to that owner over its
// localhost HTTP API with a token, so two programs can never drive Flow at once. Before spending, flow-mcp reads
// Flow's own credit quote and refuses a scene that costs more than max_credits: we pass our approved estimate.
//
// Personal use only: automating Flow's web interface may be against Google's terms (flow-mcp's README says so), and a
// personal subscription cannot power a service sold to others. See docs/LEGAL-COMPLIANCE.md.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { ProviderError } from "./fal.mjs";
import { dirs, readJson, writeJson } from "../core/store.mjs";
import * as win from "./flow-window.mjs";

const FLOW_DIR = () => process.env.FLOW_MCP_DIR ?? path.join(os.homedir(), "flow-mcp");
const FLOW_HOME = () => process.env.FLOW_MCP_HOME ?? path.join(os.homedir(), ".flow-mcp");
const PORT = () => Number(process.env.FLOW_MCP_PORT ?? 8787);
const BASE = () => `http://127.0.0.1:${PORT()}`;
const PROJECT = "xflow-studio"; // folder name flow-mcp uses for downloads
const VIDEO_EXT = /\.(mp4|mov|webm)$/i;
// flow-mcp passes Playwright errors through; drop their terminal colour codes and keep the first lines
const clean = (m) => String(m ?? "").replace(/\x1b\[[0-9;]*m/g, "").split("\n").filter(Boolean).slice(0, 3).join(" ").slice(0, 400);

const installed = () => fs.existsSync(path.join(FLOW_DIR(), "dist", "server.js"));
const token = () => {
  try {
    return fs.readFileSync(path.join(FLOW_HOME(), "token"), "utf8").trim();
  } catch {
    return "";
  }
};

async function health() {
  try {
    const r = await fetch(`${BASE()}/api/health`, { signal: AbortSignal.timeout(3000) });
    return (await r.json())?.name === "flow-mcp";
  } catch {
    return false;
  }
}

let starting = null;
/** Makes sure a flow-mcp owner is running (Claude Code's, the Flow Studio panel, or one we start in the background). */
async function ensureOwner() {
  if (await health()) return;
  if (!fs.existsSync(path.join(FLOW_DIR(), "dist", "server.js"))) throw new ProviderError("flow-mcp is not installed (expected in ~/flow-mcp).", { accepted: false });
  starting ??= (async () => {
    const dist = path.join(FLOW_DIR(), "dist").replace(/\\/g, "/");
    const code = `import { LocalCore } from "file:///${dist}/core.js"; import { startServer } from "file:///${dist}/server.js"; const role = await startServer(new LocalCore()); if (role !== "owner") process.exit(0);`;
    const p = spawn(process.execPath, ["--input-type=module", "-e", code], { cwd: FLOW_DIR(), detached: true, stdio: "ignore", windowsHide: true });
    p.unref();
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      if (await health()) return;
    }
    throw new ProviderError("flow-mcp did not start. Open 'Flow Studio.cmd' in the flow-mcp folder and try again.", { accepted: false });
  })().finally(() => (starting = null));
  return starting;
}

/** POST /api/<method> on the owner. sent=true once the request may have reached it (for the "lost answer" rule). */
async function api(method, args, { timeout = 60000 } = {}) {
  let r;
  try {
    r = await fetch(`${BASE()}/api/${method}`, { method: "POST", headers: { "content-type": "application/json", "x-flow-token": token() }, body: JSON.stringify(args ?? {}), signal: AbortSignal.timeout(timeout) });
  } catch (e) {
    throw new ProviderError(`flow-mcp did not answer (${e.message}).`, { accepted: null, retryable: true });
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new ProviderError(clean(body.error) || `flow-mcp answered ${r.status}.`, { status: r.status, accepted: false });
  return body;
}

function sceneFrom(endpoint, input, job) {
  // endpoint: "flow:<video|image>:<Flow model label>"
  const [, type, model] = endpoint.split(":");
  const scene = { type, prompt: input.prompt, ...(model && model !== "auto" ? { model } : {}), retries: 0, variants: 1, max_credits: Math.max(0, Math.ceil(job?.cost?.estimated ?? 0)) };
  for (const k of ["duration", "resolution", "aspect_ratio", "first_frame", "last_frame", "reference_images", "download_quality"]) if (input[k] !== undefined && input[k] !== null) scene[k] = input[k];
  return scene;
}

// The studio keeps the Flow window to itself: started off-screen, returned to the studio's own Flow project, shown only
// for the one-time Google sign-in. FLOW_STUDIO_WINDOW=off leaves the window alone (tests, or someone who wants to watch).
const manageWindow = () => process.env.FLOW_STUDIO_WINDOW !== "off";
const PROJECT_FILE = () => path.join(dirs.cache, "flow-project.json");
const SIGN_IN = "Sign in to Google Flow once: AI Studio → Settings → Google Flow → Sign in.";
let preparing = null;

/** Flow's state as flow-mcp sees it (fast: no account panel). */
async function flowState() {
  const r = await api("status", { detailed: false }, { timeout: 45000 });
  return { ...(r.flow ?? { signedIn: true, inProject: true }), queue: (r.jobs ?? []).filter((j) => ["queued", "running"].includes(j.status)).length, pacing: r.pacing ?? null };
}

/**
 * Makes Flow ready to generate without the person touching it: Chrome running (off-screen), flow-mcp running,
 * signed in, and inside the studio's project (re-opened, or created once as "xFlow Studio").
 * Throws a ProviderError with accepted:false (nothing was sent) when the person has to sign in.
 */
async function prepare() {
  preparing ??= (async () => {
    if (manageWindow()) await win.ensureChrome();
    await ensureOwner();
    let st = await flowState();
    if (!st.signedIn) throw new ProviderError(SIGN_IN, { accepted: false });
    if (!st.inProject && !st.queue) {
      const saved = readJson(PROJECT_FILE(), null)?.url;
      if (saved && manageWindow()) {
        await win.openUrl(saved);
        for (let i = 0; i < 15 && !st.inProject; i++) {
          await new Promise((res) => setTimeout(res, 1000));
          st = await flowState();
        }
      }
      if (!st.inProject) {
        await api("new_project", { title: "xFlow Studio" }, { timeout: 90000 });
        st = await flowState();
      }
      if (!st.inProject) throw new ProviderError("Could not open a Flow project. Use Settings → Google Flow → Show Flow window and open one.", { accepted: false });
    }
    if (st.inProject && st.url) writeJson(PROJECT_FILE(), { url: st.url, at: Date.now() });
    if (manageWindow()) await win.hideWindow().catch(() => {});
    return st;
  })().finally(() => (preparing = null));
  return preparing;
}

/** For the studio's Google Flow panel. Never starts anything unless asked (connect / signIn). */
export const flowConnection = {
  async status() {
    if (!installed()) return { installed: false, reason: "flow-mcp is not installed in your user folder (~/flow-mcp)." };
    const window = manageWindow() ? await win.windowInfo().catch(() => ({ running: false })) : { running: null };
    if (!(await health())) return { installed: true, running: false, window, project: readJson(PROJECT_FILE(), null) };
    const st = await flowState().catch((e) => ({ error: e.message }));
    return { installed: true, running: true, window, ...st, project: readJson(PROJECT_FILE(), null) };
  },
  /** Starts everything hidden and opens the studio's project; reports "needs sign-in" instead of failing. */
  async connect() {
    try {
      await prepare();
    } catch (e) {
      if (e.message !== SIGN_IN) throw e;
    }
    return this.status();
  },
  /** Shows the Flow window on Google's sign-in (or Flow's start page); the panel calls connect() once signed in. */
  async signIn() {
    if (manageWindow()) await win.ensureChrome();
    await ensureOwner();
    await win.showWindow(win.FLOW_URL);
    return this.status();
  },
  show: () => win.showWindow(),
  hide: () => win.hideWindow(),
};

export const flow = {
  id: "flow",
  label: "Google Flow (your subscription)",
  real: true,
  unit: "credits",

  ready() {
    if (!installed()) return { ok: false, reason: "flow-mcp is not installed in your user folder (~/flow-mcp)." };
    return { ok: true };
  },

  /** Flow takes local file paths; flow-mcp uploads them into the Flow project itself. */
  async uploadFile(file) {
    return path.resolve(file);
  },

  /** Called by the engine before "submitting": a failure here means nothing was sent. */
  prepare: () => prepare(),

  async submit({ endpoint, input, job }) {
    await ensureOwner();
    const r = await api("generate", { project: PROJECT, scenes: [sceneFrom(endpoint, input, job)] });
    const id = r.jobs?.[0]?.id;
    if (!id) throw new ProviderError("flow-mcp answered without a job id.", { accepted: null });
    return { requestId: id, outputDir: r.output_dir ?? null, queuePosition: null };
  },

  async status(job) {
    if (!(await health())) throw new ProviderError("flow-mcp is not running right now (waiting for it to come back).", { retryable: true, accepted: true });
    const r = await api("status", { detailed: false });
    const j = (r.jobs ?? []).find((x) => x.id === job.provider.requestId);
    // flow-mcp keeps its queue in memory: if it restarted, the job is gone and we cannot know whether Flow spent credits
    if (!j) return { state: "lost", error: "flow-mcp no longer knows this job (it was restarted). Check the Flow project in Chrome: the clip may be there." };
    const logs = [j.progress, j.note, r.pacing].filter(Boolean);
    if (j.status === "queued") return { state: "queued", logs, note: r.pacing ?? null };
    if (j.status === "running") return { state: "processing", logs };
    if (j.status === "done") return { state: "completed", logs };
    if (j.status === "cancelled") return { state: "failed", error: "Cancelled before it started (no credits spent).", logs, cancelled: true };
    return { state: "failed", error: clean(j.error) || "Flow reported a failure.", logs };
  },

  async result(job) {
    const r = await api("status", { detailed: false });
    const j = (r.jobs ?? []).find((x) => x.id === job.provider.requestId);
    const files = (j?.files ?? []).filter((f) => fs.existsSync(f));
    if (!files.length) throw new ProviderError("Flow finished but the file is not on disk yet.", { accepted: true, retryable: true });
    return { outputs: files.map((f) => ({ url: pathToFileURL(f).href, type: VIDEO_EXT.test(f) ? "video" : "image", contentType: null })), seed: null, credits: j.credits ?? null };
  },

  async cancel(job) {
    try {
      const j = await api("cancel", { job_id: job.provider.requestId });
      return { result: j.status === "cancelled" ? "removed_from_queue" : "cancellation_requested" };
    } catch (e) {
      if (/No job/.test(e.message)) return { result: "not_found" };
      throw e;
    }
  },

  /** Credits Flow actually took (flow-mcp measures the balance before and after). */
  async billing(requestIds) {
    const r = await api("status", { detailed: false });
    return (r.jobs ?? []).filter((j) => requestIds.includes(j.id) && j.status === "done" && typeof j.credits === "number").map((j) => ({ requestId: j.id, costTotal: j.credits, currency: "credits" }));
  },

  async balance() {
    try {
      await prepare();
    } catch (e) {
      return { available: false, reason: e.message };
    }
    const r = await api("status", { detailed: true }, { timeout: 45000 });
    const f = r.flow ?? {};
    if (!f.signedIn) return { available: false, reason: SIGN_IN };
    if (!f.inProject) return { available: false, reason: "No Flow project is open.", plan: f.plan ?? null };
    return { available: true, amount: f.credits_remaining ?? null, currency: "credits", plan: f.plan ?? null };
  },

  /** flow-mcp already downloaded the file to this PC: copy it into the creation folder. */
  async download(url, dest) {
    const src = url.startsWith("file:") ? fileURLToPath(url) : url;
    fs.copyFileSync(src, `${dest}.part`);
    fs.renameSync(`${dest}.part`, dest);
  },
};
