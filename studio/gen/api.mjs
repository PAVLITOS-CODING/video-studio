// HTTP routes of the generative engine, mounted by studio/ui/server.mjs under /api/gen/ and /gen-files/.
// The browser never sees an API key: keys are set here and stay in secrets.mjs.
import fs from "node:fs";
import path from "node:path";
import { dirs, getSettings, saveSettings, listProjects, saveProject, newId, readLedger } from "./core/store.mjs";
import { secretStatus, setSecret, deleteSecret, getSecret } from "./core/secrets.mjs";
import { loadCatalog, syncCatalog, acceptLive } from "./catalog/catalog.mjs";
import { presetLibrary } from "./presets.mjs";
import { compareModels } from "./pricing.mjs";
import { spendSummary, claudeSpend, thisMonth, jobCharge, creditCharge, creditSummary } from "./budget.mjs";
import { listProviders, getProvider } from "./providers/index.mjs";
import { flowConnection } from "./providers/flow.mjs";
import * as engine from "./engine.mjs";
import * as director from "./director.mjs";
import * as post from "./post.mjs";

// ------------------------------------------------------------------ background tasks (renders, syncs)
const tasks = new Map();
function startTask(kind, fn) {
  const id = newId("task");
  const t = { id, kind, status: "running", progress: 0, result: null, error: null, startedAt: Date.now() };
  tasks.set(id, t);
  fn((p) => (t.progress = Math.max(0, Math.min(1, p))))
    .then((r) => Object.assign(t, { status: "done", result: r, progress: 1 }))
    .catch((e) => Object.assign(t, { status: "error", error: e.message }));
  return t;
}

const lightJob = (j) => ({ id: j.id, title: j.title, kind: j.kind, mode: j.mode, modelId: j.modelId, modelName: j.modelName, mock: j.mock, status: j.status, group: engine.STATUS_GROUP[j.status], thumb: j.thumb, outputs: j.outputs, favorite: j.favorite, projectId: j.projectId, parentId: j.parentId, createdAt: j.createdAt, cost: j.cost, charge: jobCharge(j), credits: creditCharge(j), queuePosition: j.queuePosition, request: j.request, error: j.error, lastError: j.lastError });

function usageReport() {
  const jobs = engine.listJobs();
  const months = [...new Set(jobs.map((j) => new Date(j.createdAt).toISOString().slice(0, 7)))].sort().reverse();
  const byModel = {};
  for (const j of jobs) {
    if (j.mock) continue;
    const c = jobCharge(j);
    const k = j.modelName ?? j.modelId;
    byModel[k] ??= { model: k, generations: 0, estimated: 0, confirmed: 0, credits: 0, seconds: 0 };
    byModel[k].generations++;
    if (j.cost?.currency === "credits") {
      byModel[k].credits += creditCharge(j);
      byModel[k].seconds += j.outputs?.[0]?.seconds ?? 0;
      continue;
    }
    if (j.cost?.confirmed !== null && j.cost?.confirmed !== undefined) byModel[k].confirmed += j.cost.confirmed;
    else byModel[k].estimated += c;
    byModel[k].seconds += j.outputs?.[0]?.seconds ?? 0;
  }
  const claudeRows = readLedger("claude");
  const claudeByPurpose = {};
  for (const r of claudeRows.filter((x) => x.at.slice(0, 7) === thisMonth())) {
    claudeByPurpose[r.purpose] ??= { purpose: r.purpose, calls: 0, cost: 0, inputTokens: 0, outputTokens: 0 };
    const p = claudeByPurpose[r.purpose];
    p.calls++;
    p.cost += r.cost;
    p.inputTokens += r.inputTokens;
    p.outputTokens += r.outputTokens;
  }
  return {
    month: thisMonth(),
    generation: spendSummary(jobs),
    credits: creditSummary(jobs),
    creditLimits: getSettings().credits,
    history: months.slice(0, 12).map((m) => ({ ...spendSummary(jobs, { month: m }), credits: creditSummary(jobs, { month: m }).used, claude: claudeSpend(m).cost })),
    byModel: Object.values(byModel).sort((a, b) => b.confirmed + b.estimated - (a.confirmed + a.estimated)),
    claude: claudeSpend(),
    claudeByPurpose: Object.values(claudeByPurpose),
    recent: jobs.slice(0, 40).map((j) => ({ id: j.id, title: j.title, model: j.modelName, status: j.status, mock: j.mock, at: j.createdAt, estimated: j.cost?.estimated ?? 0, confirmed: j.cost?.confirmed ?? null, currency: j.cost?.currency ?? "USD", charge: jobCharge(j), credits: creditCharge(j), billingNote: j.billingNote ?? null })),
    recentClaude: claudeRows.slice(-30).reverse(),
    budgets: getSettings().budgets,
    claudeBudget: getSettings().claude.monthlyBudget,
  };
}

// ------------------------------------------------------------------ router
/** Returns true when the request was handled. */
export async function handleGen(req, res, url, { send, readBody, receiveFile, serveFile }) {
  const p = decodeURIComponent(url.pathname);
  const m = (re) => re.exec(p);
  const body = async () => readBody(req);

  if (req.method === "GET" && p === "/api/gen/bootstrap") {
    return send(res, 200, { catalog: engine.catalogForUi(), presets: presetLibrary(), settings: getSettings(), secrets: secretStatus(), providers: listProviders(), spend: spendSummary(engine.listJobs()), credits: creditSummary(engine.listJobs()), claude: claudeSpend(), projects: listProjects(), directorModels: director.DIRECTOR_MODELS }), true;
  }

  // ---------- generation
  if (req.method === "POST" && p === "/api/gen/quote") return send(res, 200, engine.createQuote(await body())), true;
  if (req.method === "POST" && p === "/api/gen/approve") {
    const b = await body();
    return send(res, 200, { jobs: engine.approveQuote(String(b.quoteId), { by: b.auto ? "auto" : "user", acceptDuplicate: Boolean(b.acceptDuplicate) }).map(lightJob) }), true;
  }
  if (req.method === "POST" && p === "/api/gen/compare") {
    const b = await body();
    const models = loadCatalog().models.filter((x) => x.available && (!b.mode || x.mode === b.mode || (b.kind && x.kind === b.kind)));
    return send(res, 200, { rows: compareModels(models, { duration: Number(b.duration) || 5, resolution: b.resolution, audio: b.audio }) }), true;
  }
  if (req.method === "GET" && p === "/api/gen/jobs") {
    let jobs = engine.listJobs();
    const proj = url.searchParams.get("project");
    if (proj) jobs = jobs.filter((j) => j.projectId === proj);
    if (url.searchParams.get("favorites")) jobs = jobs.filter((j) => j.favorite);
    return send(res, 200, { jobs: jobs.map(lightJob) }), true;
  }
  let r = m(/^\/api\/gen\/jobs\/(gen_[a-z0-9]+)(?:\/(\w+))?$/);
  if (r) {
    const [, id, action] = r;
    if (req.method === "GET" && !action) {
      const j = engine.readJob(id);
      if (!j) return send(res, 404, { error: "Unknown generation." }), true;
      return send(res, 200, { ...lightJob(j), history: j.history, applied: j.applied, presets: j.presets, estimateLines: j.cost?.estimateLines, billingNote: j.billingNote, logs: j.logs, edits: j.status === "completed" ? post.listEdits(id) : [], provider: { id: j.provider.id, endpoint: j.provider.endpoint, requestId: j.provider.requestId ?? null }, seed: j.seed ?? null }), true;
    }
    if (req.method === "POST" && action === "cancel") return send(res, 200, lightJob(await engine.cancelJob(id))), true;
    if (req.method === "POST" && action === "resolve") return send(res, 200, lightJob(engine.resolveNeedsCheck(id, await body()))), true;
    if (req.method === "POST" && action === "update") return send(res, 200, lightJob(engine.updateJob(id, await body()))), true;
    if (req.method === "POST" && action === "delete") return engine.deleteJob(id), send(res, 200, { ok: true }), true;
    if (req.method === "POST" && action === "regenerate") return send(res, 200, engine.createQuote(engine.respecFromJob(id))), true;
    if (req.method === "POST" && action === "variation") return send(res, 200, engine.createQuote(engine.respecFromJob(id, { variation: true }))), true;
    if (req.method === "GET" && action === "respec") return send(res, 200, engine.respecFromJob(id)), true;
    if (req.method === "POST" && action === "edit") {
      const b = await body();
      return send(res, 200, startTask("edit", (prog) => post.renderEdit(id, b.recipe ?? {}, { onProgress: prog }))), true;
    }
  }

  // ---------- uploads
  if (req.method === "PUT" && p === "/api/gen/uploads") {
    const name = String(url.searchParams.get("name") ?? "");
    const tmp = path.join(dirs.uploads, `incoming-${newId("u")}${path.extname(name).toLowerCase()}`);
    await receiveFile(req, tmp);
    try {
      return send(res, 200, engine.registerUpload(tmp, name)), true;
    } catch (e) {
      fs.rmSync(tmp, { force: true });
      throw e;
    }
  }
  r = m(/^\/api\/gen\/uploads\/([a-f0-9]{24}\.[a-z0-9]+)$/);
  if (req.method === "GET" && r) return serveFile(req, res, path.join(dirs.uploads, engine.describeUpload(r[1]).id)), true;

  r = m(/^\/gen-files\/(gen_[a-z0-9]+)\/(.+)$/);
  if (req.method === "GET" && r) return serveFile(req, res, engine.creationFile(r[1], r[2])), true;
  r = m(/^\/gen-comp\/(comp_[a-z0-9]+\.mp4)$/);
  if (req.method === "GET" && r) return serveFile(req, res, post.compositionFile(r[1])), true;

  // ---------- post-production
  if (req.method === "POST" && p === "/api/gen/compose") {
    const b = await body();
    return send(res, 200, startTask("compose", (prog) => post.compose(b, { onProgress: prog }))), true;
  }
  if (req.method === "GET" && p === "/api/gen/compositions") return send(res, 200, { compositions: post.listCompositions() }), true;
  r = m(/^\/api\/gen\/tasks\/(task_[a-z0-9]+)$/);
  if (req.method === "GET" && r) {
    const t = tasks.get(r[1]);
    return send(res, t ? 200 : 404, t ?? { error: "Unknown task." }), true;
  }

  // ---------- Creative Director (Claude API)
  r = m(/^\/api\/gen\/director\/(analyze|plan|enhance|critique|chat)$/);
  if (req.method === "POST" && r) {
    const b = await body();
    const fn = { analyze: director.analyzeAssets, plan: director.planConcepts, enhance: director.enhancePrompt, critique: director.critiqueClip, chat: director.chat }[r[1]];
    return send(res, 200, await fn(b)), true;
  }
  if (req.method === "GET" && p === "/api/gen/director/conversations") return send(res, 200, { conversations: director.listConversations() }), true;
  r = m(/^\/api\/gen\/director\/conversations\/(chat_[a-z0-9]+)$/);
  if (req.method === "GET" && r) return send(res, 200, director.getConversation(r[1]) ?? { error: "Unknown conversation." }), true;

  // ---------- settings, keys, projects
  if (req.method === "POST" && p === "/api/gen/settings") return send(res, 200, saveSettings(await body())), true;
  if (req.method === "POST" && p === "/api/gen/secrets") {
    const b = await body();
    if (b.delete) deleteSecret(String(b.name));
    else setSecret(String(b.name), b.value);
    return send(res, 200, { secrets: secretStatus(), providers: listProviders() }), true;
  }
  if (req.method === "POST" && p === "/api/gen/secrets/test") {
    const b = await body();
    if (b.name === "fal") {
      const bal = await getProvider("fal").balance();
      return send(res, 200, { ok: true, balance: bal }), true;
    }
    if (b.name === "anthropic") {
      if (!getSecret("anthropic")) throw new Error("No Claude API key saved.");
      const Anthropic = (await import("@anthropic-ai/sdk")).default;
      const models = await new Anthropic({ apiKey: getSecret("anthropic") }).models.list({ limit: 3 });
      return send(res, 200, { ok: true, note: `Key works (${models.data.length} models visible). No tokens were used.` }), true;
    }
  }
  if (req.method === "POST" && p === "/api/gen/projects") {
    const b = await body();
    if (!String(b.name ?? "").trim()) throw new Error("Give the project a name.");
    return send(res, 200, saveProject({ id: b.id || newId("proj"), name: String(b.name).trim().slice(0, 80), budget: b.budget === "" || b.budget === null || b.budget === undefined ? null : Number(b.budget) })), true;
  }

  // ---------- Google Flow connection (the window stays hidden; shown only to sign in)
  if (req.method === "GET" && p === "/api/gen/flow") return send(res, 200, await flowConnection.status()), true;
  const fm = req.method === "POST" && /^\/api\/gen\/flow\/(connect|signin|show|hide)$/.exec(p);
  if (fm) {
    const act = fm[1];
    if (act === "connect") return send(res, 200, await flowConnection.connect()), true;
    if (act === "signin") return send(res, 200, await flowConnection.signIn()), true;
    await flowConnection[act]();
    return send(res, 200, await flowConnection.status()), true;
  }

  // ---------- usage, balance, catalog
  if (req.method === "GET" && p === "/api/gen/usage") return send(res, 200, usageReport()), true;
  if (req.method === "GET" && p === "/api/gen/balance") {
    const id = url.searchParams.get("provider") === "flow" ? "flow" : "fal";
    const pr = getProvider(id);
    const ready = pr.ready();
    return send(res, 200, ready.ok ? await pr.balance() : { available: false, reason: ready.reason }), true;
  }
  if (req.method === "POST" && p === "/api/gen/catalog/sync") {
    return send(res, 200, startTask("sync", async () => {
      await syncCatalog({ falKey: getSecret("fal") });
      return { models: loadCatalog().models.map((x) => ({ id: x.id, available: x.available, problem: x.problem })) };
    })), true;
  }
  if (req.method === "POST" && p === "/api/gen/catalog/accept") {
    const b = await body();
    return send(res, 200, { accepted: acceptLive([String(b.id)]) }), true;
  }
  return false;
}
