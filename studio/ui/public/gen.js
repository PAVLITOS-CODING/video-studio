// xFlow AI Studio: the generative part of the app (cinematic AI clips and images through paid providers).
// Plain JS, no build step. Every paid action goes through a quote the person sees and approves.
// Money words used on screen: "estimate" (our calculation before the run) and "confirmed" (what the provider billed).

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = (n, d = 2) => (n === null || n === undefined || Number.isNaN(n) ? "–" : `$${Number(n).toFixed(n > 0 && n < 0.1 ? 3 : d)}`);
/** An amount in its own unit: dollars, or Google Flow credits. */
const amount = (n, cur = "USD", d = 2) => (cur === "credits" ? (n === null || n === undefined ? "–" : `${Math.round(n * 10) / 10} credit${n === 1 ? "" : "s"}`) : money(n, d));
const ago = (t) => {
  const s = (Date.now() - t) / 1000;
  return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString();
};

async function call(path, body, method) {
  const r = await fetch(path, body === undefined && !method ? undefined : { method: method ?? "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}
function toast(m, bad = false) {
  const t = document.getElementById("toast");
  t.textContent = m;
  t.hidden = false;
  t.classList.toggle("bad", bad);
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), bad ? 8000 : 5000);
}
const guard = (fn) => async (...a) => {
  try {
    return await fn(...a);
  } catch (e) {
    toast(e.message, true);
  }
};

const ICON = {
  home: '<path d="M4 11l8-7 8 7v8a1.5 1.5 0 01-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 014 19z"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="3"/><path d="M16 10.5l5-3v9l-5-3z"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
  director: '<path d="M4 6.5A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.5v7a2.5 2.5 0 01-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 014 14.5z"/><path d="M9 9.5h6M9 12.5h4"/>',
  camera: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 3.5v5M20.5 12h-5M12 20.5v-5M3.5 12h5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  cut: '<circle cx="6.5" cy="6.5" r="2.5"/><circle cx="6.5" cy="17.5" r="2.5"/><path d="M8.5 8l11 9M8.5 16l11-9"/>',
  coins: '<ellipse cx="12" cy="6.5" rx="7" ry="2.8"/><path d="M5 6.5v5c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-5M5 11.5v5c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2L5.5 5.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  up: '<path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  star: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/>',
  redo: '<path d="M19 8a8 8 0 10.8 7"/><path d="M19.5 3.5V8H15"/>',
  wand: '<path d="M4 20L15 9M14 4v3M17.5 5.5l-2 2M20 10h-3M12.5 6.5l5 5"/>',
  down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  trash: '<path d="M5 7h14M10 11v6M14 11v6M6.5 7l1 12h9l1-12M9.5 7V4.5h5V7"/>',
  send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  shuffle: '<path d="M4 7h3.5c4.5 0 4.5 10 9 10H20M4 17h3.5c1.6 0 2.6-1.2 3.4-2.8M14.2 9.8C15 8.2 16 7 17.5 7H20M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  key: '<circle cx="8" cy="14" r="4"/><path d="M11 11l8-8M16 6l2.5 2.5M14 8l2 2"/>',
};
const ico = (n, s = 18) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[n] ?? ""}</svg>`;

export const GEN_NAV = [
  ["home", "home", "AI Studio"],
  ["video", "video", "Create Video"],
  ["image", "image", "Create Image"],
  ["director", "director", "AI Director"],
  ["library", "camera", "Camera & Effects"],
  ["creations", "grid", "My Creations"],
  ["editor", "cut", "Video Editor"],
  ["usage", "coins", "Usage & Costs"],
  ["settings", "gear", "Settings & Integrations"],
];
export const genIcon = ico;

// ------------------------------------------------------------------ shared state
let B = null; // bootstrap: catalog, presets, settings, secrets, providers, spend, claude, projects
let $app = null;
let ctx = null; // { setCrumb, onNav }
let timers = [];
const UP = {}; // upload id -> info
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
export function leaveGen() {
  timers.forEach(clearTimeout);
  timers = [];
}
async function boot(force = false) {
  if (!B || force) B = await call("/api/gen/bootstrap");
  return B;
}
const models = () => B.catalog;
const modelById = (id) => B.catalog.find((m) => m.id === id);
const providerReady = (id) => Boolean(B.providers.find((p) => p.id === id)?.ok) && B.settings.providers[id]?.enabled !== false;
const anyRealReady = () => providerReady("flow") || providerReady("fal");
const claudeReady = () => B.secrets.anthropic?.set;
const go = (section, arg) => ctx.onNav(section, arg);

const VIDEO_MODES = [
  { id: "image-to-video", label: "Image → Video", hint: "Bring a product photo to life" },
  { id: "text-to-video", label: "Text → Video", hint: "A clip from words only" },
  { id: "first-last-frame", label: "Start + End frame", hint: "Exact first and last frame" },
  { id: "reference-to-video", label: "Product references", hint: "Several photos keep the product consistent" },
];
const IMAGE_MODES = [
  { id: "text-to-image", label: "Text → Image", hint: "Photoreal key frames from words" },
  { id: "image-edit", label: "Edit / place product", hint: "Put your product into a new scene" },
];
const TIER_OF_MODE = { economy: "economy", balanced: "balanced", max: "premium" };
const QUALITY = [
  ["economy", "Economy", "Cheapest model that does the job"],
  ["balanced", "Balanced", "Good quality for the price"],
  ["max", "Max quality", "Best model, highest cost"],
];

function priceHint(m) {
  const p = m.pricing ?? {};
  if (p.type === "credits") return p.flat !== undefined ? (p.flat ? `${p.flat} credits` : "0 credits") : `from ${Math.min(...Object.values(p.perSecond).map((t) => t[0]))} credit/s`;
  const vals = Object.values(p.rates ?? {}).filter((x) => typeof x === "number");
  if (!vals.length) return "";
  const min = Math.min(...vals);
  return p.type === "per_second" ? `from ${money(min)}/s` : `from ${money(min)}/image`;
}

function statusChip(j) {
  const g = j.group ?? j.status;
  const cls = { Completed: "ok", Failed: "bad", Cancelled: "muted", "Needs checking": "warn", Pending: "live", Processing: "live" }[g] ?? "";
  return `<span class="g-status ${cls}">${esc(g)}</span>`;
}
const mockBadge = (j) => (j.mock ? `<span class="g-mock" title="Made by the free test provider. Not AI-generated.">MOCK · not AI</span>` : "");
const costLine = (j) => (j.mock ? "free test" : j.cost?.confirmed !== null && j.cost?.confirmed !== undefined ? `${amount(j.cost.confirmed, j.cost.currency)} confirmed` : `${amount(j.cost?.estimated, j.cost?.currency)} estimated`);
const fileUrl = (j, name) => `/gen-files/${j.id}/${encodeURIComponent(name)}`;
function media(j, cls = "") {
  const o = j.outputs?.[0];
  if (!o) return j.thumb ? `<img class="${cls}" src="${fileUrl(j, j.thumb)}">` : `<div class="g-ph ${cls}">${ico(j.kind === "image" ? "image" : "video", 30)}</div>`;
  return o.type === "image" ? `<img class="${cls}" src="${fileUrl(j, o.file)}">` : `<video class="${cls}" src="${fileUrl(j, o.file)}" ${j.thumb ? `poster="${fileUrl(j, j.thumb)}"` : ""} controls playsinline loop></video>`;
}
function card(j) {
  return `<div class="g-card" data-job="${j.id}">
    <div class="g-thumb">${j.thumb ? `<img src="${fileUrl(j, j.thumb)}" loading="lazy">` : `<div class="g-ph">${ico(j.kind === "image" ? "image" : "video", 28)}</div>`}
      ${statusChip(j)}${mockBadge(j)}${j.favorite ? `<span class="g-fav">${ico("star", 14)}</span>` : ""}</div>
    <div class="g-card-tx"><b>${esc(j.title)}</b><span>${esc(j.modelName ?? "")} · ${costLine(j)}</span></div></div>`;
}
const wireCards = (root = $app) => $$(".g-card[data-job]", root).forEach((el) => (el.onclick = () => go("creation", el.dataset.job)));

function keyBanner(kind = "fal") {
  if (kind === "fal" && !anyRealReady())
    return `<div class="banner g-banner">${ico("key")} <div><b>Test mode.</b> No AI provider is connected yet, so generations use the free <b>mock provider</b>: placeholder clips stamped “MOCK – NOT AI GENERATED”. Connect Google Flow or add a fal.ai key in <a data-nav="settings">Settings → Integrations</a> (each real run is priced and needs your OK).</div></div>`;
  if (kind === "claude" && !claudeReady())
    return `<div class="banner g-banner">${ico("key")} <div><b>The AI Director needs a Claude API key</b> (console.anthropic.com, pay per use; your Claude Max subscription and Claude Code login cannot be used by an app). Add it in <a data-nav="settings">Settings → Integrations</a>.</div></div>`;
  return "";
}
function wireNavLinks(root = $app) {
  $$("[data-nav]", root).forEach((a) => (a.onclick = (e) => (e.preventDefault(), go(a.dataset.nav, a.dataset.arg))));
}

/** Same rule as studio/gen/shape.mjs: a start/end photo whose shape differs from the clip's gets cropped by the model. */
const arRatio = (ar) => (/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.test(ar ?? "") ? Number(ar.split(":")[0]) / Number(ar.split(":")[1]) : null);
function shapeHint(s, m) {
  const t = m?.kind === "video" ? arRatio(s.aspectRatio) : null;
  if (!t) return "";
  const bad = [["start", s.startImage], ["end", s.endImage]].map(([role, id]) => [role, UP[id]]).filter(([, u]) => u?.w && u?.h && Math.abs(Math.log(u.w / u.h / t)) > Math.log(1.12));
  return bad.map(([role, u]) => `${ico("warn", 14)} The ${role} photo (${u.w}×${u.h}) is not ${esc(s.aspectRatio)}: the model will crop it, so ${u.w / u.h < t ? "the top and bottom" : "the sides"} of the product can be cut off. Use a ${esc(s.aspectRatio)} photo (Create Image makes one).`).join("<br>");
}

// ------------------------------------------------------------------ uploads
async function upload(file) {
  const r = await fetch(`/api/gen/uploads?name=${encodeURIComponent(file.name)}`, { method: "PUT", body: file });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Upload failed");
  UP[j.id] = j;
  return j;
}
const upUrl = (id) => `/api/gen/uploads/${id}`;
function pickFiles(accept, multiple) {
  return new Promise((res) => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = accept;
    i.multiple = multiple;
    i.onchange = () => res([...i.files]);
    i.click();
  });
}
function upThumb(id, onRemove) {
  const u = UP[id];
  const isVid = u?.kind === "video";
  return `<div class="g-up" data-up="${id}">${isVid ? `<video src="${upUrl(id)}" muted></video>` : u?.kind === "audio" ? `<div class="g-ph">♪</div>` : `<img src="${upUrl(id)}">`}${onRemove ? `<button class="g-x" data-rm="${id}" title="Remove">${ico("x", 14)}</button>` : ""}</div>`;
}

// ------------------------------------------------------------------ entry
export async function showGen(section, arg, context) {
  leaveGen();
  ctx = context;
  $app = document.getElementById("app");
  try {
    await boot(section === "home" || section === "settings" || section === "usage");
  } catch (e) {
    $app.innerHTML = `<div class="banner bad">The AI engine did not answer: ${esc(e.message)}</div>`;
    return;
  }
  const fn = { home: pageHome, video: () => pagePlayground("video", arg), image: () => pagePlayground("image", arg), director: () => pageDirector(arg), library: pageLibrary, creations: pageCreations, creation: () => pageCreation(arg), editor: () => pageEditor(arg), usage: pageUsage, settings: pageSettings }[section] ?? pageHome;
  await fn();
  wireNavLinks();
}

// ------------------------------------------------------------------ Home
async function pageHome() {
  ctx.setCrumb("AI Studio");
  const { jobs } = await call("/api/gen/jobs");
  const s = B.spend;
  const monthly = B.settings.budgets.monthly;
  const used = s.total ?? 0;
  $app.innerHTML = `
    ${keyBanner("fal")}
    <section class="g-hero">
      <div><h1>Cinematic AI clips<br><span>from one product photo.</span></h1>
      <p class="lead">Upload a photo, describe the shot, pick a camera move. You always see the price before anything runs.</p>
      <div class="actions"><button class="btn big" data-nav="video">${ico("video")} Create a video</button><button class="btn ghost big" data-nav="director">${ico("director")} Ask the AI Director</button></div></div>
      <div class="g-hero-orb"><div class="orb"><i></i></div></div>
    </section>
    <div class="card g-flowcard" id="flowpanel"></div>
    <div class="g-quick">
      <a class="g-q" data-nav="video" data-arg="image-to-video">${ico("video", 22)}<b>Product to video</b><span>Animate your product photo</span></a>
      <a class="g-q" data-nav="video" data-arg="text-to-video">${ico("wand", 22)}<b>Text to video</b><span>A clip from a description</span></a>
      <a class="g-q" data-nav="image" data-arg="image-edit">${ico("image", 22)}<b>Product in a new scene</b><span>Keep the product, change the world</span></a>
      <a class="g-q" data-nav="library">${ico("camera", 22)}<b>Camera & effects</b><span>Orbit, dolly zoom, splash…</span></a>
    </div>
    <div class="g-two">
      <div class="card"><h3>This month</h3>
        <div class="g-stat"><b>${money(used)}</b><span>AI generation (${s.generations ?? 0} runs) · confirmed ${money(s.confirmed)}</span></div>
        ${meter(used, monthly, "Monthly generation budget")}
        <div class="g-stat small"><b>${amount(B.credits.used, "credits")}</b><span>Google Flow (your subscription) · limit ${B.settings.credits.monthly} credits a month</span></div>
        <div class="g-stat small"><b>${money(B.claude.cost)}</b><span>AI Director (Claude API) · budget ${money(B.settings.claude.monthlyBudget)}</span></div>
        <a class="more" data-nav="usage">Usage & costs →</a></div>
      <div class="card"><h3>Recent creations</h3>${jobs.length ? `<div class="g-grid small">${jobs.slice(0, 6).map(card).join("")}</div>` : `<p class="hint">Nothing yet. Your clips will appear here.</p>`}</div>
    </div>`;
  wireCards();
  flowPanel($("#flowpanel"), { compact: true });
}

// ------------------------------------------------------------------ Google Flow connection panel
// The Flow window stays hidden: the studio starts it, keeps it in its own project and shows it only for the one-time
// Google sign-in. This panel is the only place the person deals with Flow.
async function flowPanel(el, { compact = false } = {}) {
  if (!el || B.settings.providers.flow?.enabled === false) return el && (el.innerHTML = "");
  const draw = (st, note = "") => {
    if (!el.isConnected) return;
    const credits = st.credits !== undefined ? ` · <b>${amount(st.credits, "credits")}</b> left` : "";
    let state, body, buttons = "";
    if (!st.installed) {
      state = `<span class="g-status muted">not set up</span>`;
      body = esc(st.reason ?? "flow-mcp is not installed.");
    } else if (st.running && st.signedIn === false) {
      state = `<span class="g-status warn">sign-in needed</span>`;
      body = "Sign in to your Google account once. A Chrome window opens for it and hides itself when you are done.";
      buttons = `<button class="btn small" data-flow="signin">${ico("key", 15)} Sign in to Google Flow</button>`;
    } else if (st.running && st.signedIn) {
      state = `<span class="g-status ok">connected</span>`;
      body = `Runs hidden in the background${st.inProject ? " in your xFlow Studio project" : ""}${st.queue ? ` · ${st.queue} in Flow's queue${st.pacing ? ` (${esc(st.pacing)})` : ""}` : ""}${credits}.`;
      buttons = `<button class="btn ghost small" data-flow="credits">${ico("coins", 15)} Credits left</button>${st.window?.onScreen ? `<button class="btn ghost small" data-flow="hide">Hide Flow window</button>` : `<button class="btn ghost small" data-flow="show">Show Flow window</button>`}`;
    } else {
      state = `<span class="g-status ok">ready</span>`;
      body = "Starts by itself, hidden, when you generate. Nothing to open.";
      buttons = `<button class="btn ghost small" data-flow="connect">Connect now</button>`;
    }
    el.innerHTML = `<div class="g-flow ${compact ? "compact" : ""}"><div><b>Google Flow</b> ${state}<p class="hint">${body}${note ? `<br>${note}` : ""}</p></div><div class="g-keyrow">${buttons}</div></div>`;
    $$("[data-flow]", el).forEach((b) => (b.onclick = guard(async () => act(b.dataset.flow))));
  };
  let polling = false;
  const act = async (what) => {
    if (what === "credits") {
      draw(await call("/api/gen/flow"), "Reading your credits (a few seconds)…");
      const b = await call("/api/gen/balance?provider=flow");
      return draw({ ...(await call("/api/gen/flow")), ...(b.available ? { credits: b.amount } : {}) }, b.available ? "" : esc(b.reason));
    }
    draw({ installed: true }, what === "connect" ? "Starting Flow in the background (up to a minute)…" : "");
    const st = await call(`/api/gen/flow/${what}`, {});
    draw(st, what === "signin" ? "Sign in in the Chrome window that opened. This panel notices when you are done." : "");
    if (what === "signin" && !polling) {
      polling = true;
      while (el.isConnected) {
        await new Promise((res) => setTimeout(res, 3000));
        const now = await call("/api/gen/flow").catch(() => null);
        if (now?.signedIn) {
          draw(now, "Signed in. Opening your xFlow Studio project and hiding the window…");
          draw(await call("/api/gen/flow/connect", {}), `${ico("check", 14)} Done. From now on Flow runs hidden; you only use xFlow.`);
          break;
        }
      }
      polling = false;
    }
  };
  draw({ installed: true }, "Checking…");
  try {
    draw(await call("/api/gen/flow"));
  } catch (e) {
    draw({ installed: false, reason: e.message });
  }
}

function meter(value, limit, label, cur = "USD") {
  if (!limit) return `<p class="hint">${esc(label)}: no limit set.</p>`;
  const pct = Math.min(100, (value / limit) * 100);
  const warnAt = B.settings.budgets.warnAtPercent ?? 80;
  const state = pct >= 100 ? "bad" : pct >= warnAt ? "warn" : "ok";
  const word = state === "bad" ? `${ico("warn", 14)} Limit reached` : state === "warn" ? `${ico("warn", 14)} Close to the limit` : "";
  return `<div class="g-meter ${state}" role="meter" aria-valuemin="0" aria-valuemax="${limit}" aria-valuenow="${Number(value).toFixed(2)}" aria-label="${esc(label)}">
    <div class="g-meter-top"><span>${esc(label)}</span><span>${amount(value, cur)} of ${amount(limit, cur)} ${word ? `<em>${word}</em>` : ""}</span></div>
    <div class="g-meter-bar"><i style="width:${pct}%"></i></div></div>`;
}

// ------------------------------------------------------------------ Playground (Create Video / Create Image)
const R = { video: null, image: null }; // request state per kind, kept while the app is open

function defaults(kind) {
  return { kind, mode: kind === "video" ? "image-to-video" : "text-to-image", modelId: "auto", quality: B.settings.qualityMode ?? "balanced", prompt: "", negativePrompt: "", startImage: null, endImage: null, referenceImages: [], duration: null, resolution: null, aspectRatio: null, audio: false, seed: "", hdr: false, draft: false, camera: "", effects: [], look: "", productGuard: true, count: 1, projectId: "", test: !anyRealReady() };
}
export function prefill(kind, shot) {
  // used by the Director ("Use this shot") and by "Edit and run again"
  const s = (R[kind] ??= defaults(kind));
  Object.assign(s, shot);
}

const modesOf = (kind) => (kind === "video" ? VIDEO_MODES : IMAGE_MODES).filter((m) => models().some((x) => x.mode === m.id));
const candidates = (s) => models().filter((m) => m.mode === s.mode && m.kind === s.kind);

function autoModel(s) {
  let list = candidates(s).filter((m) => m.available && B.settings.providers[m.provider]?.enabled !== false);
  if (!list.length) return null;
  // the person's own subscription first (credits they already pay for), then paid-per-use providers that are connected
  const own = list.filter((m) => m.provider === "flow" && providerReady("flow"));
  const connected = list.filter((m) => providerReady(m.provider));
  list = own.length ? own : connected.length ? connected : list;
  const tier = TIER_OF_MODE[s.quality];
  const minRate = (m) => (m.pricing?.type === "credits" ? (m.pricing.flat ?? Math.min(...Object.values(m.pricing.perSecond).map((t) => t[0])) * 5) : Math.min(...Object.values(m.pricing?.rates ?? { x: 99 })));
  const inTier = list.filter((m) => m.tier === tier);
  const pool = inTier.length ? inTier : list;
  return [...pool].sort((a, b) => (s.quality === "max" ? minRate(b) - minRate(a) : minRate(a) - minRate(b)))[0];
}
const chosenModel = (s) => (s.modelId === "auto" ? autoModel(s) : modelById(s.modelId)) ?? autoModel(s);

/** Keeps settings inside what the model accepts (fixes values after a model switch). */
function fit(s, m) {
  if (!m) return;
  const p = m.profile;
  const r = p.roles;
  if (p.durations?.length) {
    const want = Number(s.duration) || r.duration?.default || 5;
    const nums = p.durations.map(Number);
    s.duration = nums.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
  } else s.duration = null;
  if (p.resolutions?.length) s.resolution = p.resolutions.includes(s.resolution) ? s.resolution : r.resolution?.default ?? p.resolutions[0];
  else s.resolution = null;
  if (p.aspectRatios?.length) s.aspectRatio = p.aspectRatios.includes(s.aspectRatio) ? s.aspectRatio : r.aspectRatio?.default ?? p.aspectRatios[0];
  else s.aspectRatio = null;
  if (!p.supports.audio) s.audio = false;
  else if (s.audio === null) s.audio = Boolean(r.audio?.default);
  if (!p.supports.hdr) s.hdr = false;
  if (!p.supports.draft) s.draft = false;
  if (!p.supports.endImage) s.endImage = null;
  if (!p.supports.startImage) s.startImage = null;
  if (!p.supports.referenceImages) s.referenceImages = [];
}

function buildSpec(s, m) {
  const request = { prompt: s.prompt.trim() };
  if (s.negativePrompt.trim() && m.profile.supports.negativePrompt) request.negativePrompt = s.negativePrompt.trim();
  for (const k of ["startImage", "endImage"]) if (s[k]) request[k] = s[k];
  if (s.referenceImages.length) request.referenceImages = s.referenceImages;
  for (const k of ["duration", "resolution", "aspectRatio"]) if (s[k] !== null && s[k] !== "") request[k] = s[k];
  if (m.profile.supports.audio) request.audio = Boolean(s.audio);
  if (m.profile.supports.seed && String(s.seed).trim() !== "") request.seed = Number(s.seed);
  if (s.hdr && m.profile.supports.hdr) request.hdr = true;
  if (s.draft && m.profile.supports.draft) request.draft = true;
  return { modelId: m.id, request, presets: { camera: s.camera || null, effects: s.effects, look: s.look || null, productGuard: Boolean(s.productGuard && (s.startImage || s.referenceImages.length)) }, count: s.count, projectId: s.projectId || null, test: s.test, title: s.prompt.trim().slice(0, 70) || m.name };
}

async function pagePlayground(kind, arg) {
  const s = (R[kind] ??= defaults(kind));
  if (arg && modesOf(kind).some((m) => m.id === arg)) s.mode = arg;
  ctx.setCrumb(kind === "video" ? "Create Video" : "Create Image");
  $app.innerHTML = `${keyBanner("fal")}<div class="g-play"><div class="g-controls card" id="ctl"></div><div class="g-stage" id="stage"></div></div>`;
  renderControls(kind);
  renderStage(kind);
}

// ------------------------------------------------------------------ settings panel (plain-language groups)
const SHAPES = {
  "16:9": ["Landscape", "YouTube, TV, website"],
  "9:16": ["Vertical", "Reels, TikTok, Shorts, Stories"],
  "1:1": ["Square", "Instagram / Facebook post"],
  "4:5": ["Portrait", "Instagram feed"],
  "5:4": ["Almost square", "wide-ish post"],
  "4:3": ["Classic", "presentations, older screens"],
  "3:4": ["Tall", "Pinterest, product page"],
  "3:2": ["Photo", "like a camera photo"],
  "2:3": ["Tall photo", "poster, print"],
  "21:9": ["Cinema", "very wide film look"],
  "2:1": ["Wide banner", "website header"],
  "1:2": ["Tall banner", "phone wallpaper"],
  "7:5": ["Print", "landscape print"],
  "5:7": ["Print", "portrait print"],
  auto: ["Like the photo", "keeps your photo's shape"],
  adaptive: ["Like the photo", "keeps your photo's shape"],
};
const RES = { "360p": "Fast draft, lowest quality", "480p": "Low, cheapest", "720p": "HD, good for phones", "1080p": "Full HD", "1440p": "2K, very sharp", "2160p": "4K, sharpest", "4k": "4K, sharpest", "1k": "Normal", "2k": "Sharp", "4K": "4K, sharpest" };
const durs = (p) => (p?.durations ?? []).map(Number);
function shapeIcon(ar) {
  const r = arRatio(ar);
  if (!r) return `<span class="g-ar auto"></span>`;
  const w = r >= 1 ? 22 : Math.round(22 * r);
  const h = r >= 1 ? Math.round(22 / r) : 22;
  return `<span class="g-ar" style="width:${w}px;height:${h}px"></span>`;
}
function setRow(title, explain, body) {
  return `<div class="g-set"><div class="g-set-head"><b>${title}</b>${explain ? `<span>${explain}</span>` : ""}</div>${body}</div>`;
}
function settingsHtml(kind, s, m, p, sup) {
  if (!m) return "";
  const what = kind === "video" ? "clip" : "picture";
  const rows = [];
  // Shape
  const ars = p?.aspectRatios ?? [];
  if (ars.length) {
    rows.push(setRow("Shape", `Where the ${what} will be shown.${sup.startImage ? " Match it to your photo so nothing gets cut." : ""}`,
      `<div class="g-shapes">${ars.map((a) => {
        const [n, use] = SHAPES[a] ?? [a.replace(/_/g, " "), ""];
        return `<button class="g-shapebtn ${a === s.aspectRatio ? "on" : ""}" data-ar="${esc(a)}" title="${esc(use)}">${shapeIcon(a)}<span><b>${esc(n)}</b><small>${/:/.test(a) ? esc(a) : ""}${use && /:/.test(a) ? " · " : ""}${esc(use)}</small></span></button>`;
      }).join("")}</div><p class="hint g-shape" id="shapehint">${shapeHint(s, m)}</p>`));
  } else if (kind === "video") {
    rows.push(setRow("Shape", "", `<p class="g-fixed">Same shape as your start photo (this model does not let you choose).</p>`));
  }
  // Length
  const d = durs(p);
  if (kind === "video" && d.length === 1) {
    rows.push(setRow("Length", "", `<p class="g-fixed">${d[0]} seconds (fixed for this model).</p>`));
  } else if (kind === "video" && d.length > 1) {
    const body = d.length <= 6
      ? `<div class="g-chips">${d.map((x) => `<button class="g-chip ${x === Number(s.duration) ? "on" : ""}" data-dur="${x}">${x} s</button>`).join("")}</div>`
      : `<div class="g-range"><input type="range" id="dur" min="0" max="${d.length - 1}" step="1" value="${Math.max(0, d.indexOf(Number(s.duration)))}"><b id="durval">${s.duration} seconds</b></div>`;
    rows.push(setRow("Length", "Longer clips cost more. 5 to 8 seconds is usually enough for one shot.", body));
  }
  // Quality
  const rs = p?.resolutions ?? [];
  if (rs.length > 1) {
    rows.push(setRow("Sharpness", "Higher looks better on big screens but costs more and takes longer.",
      `<div class="g-chips">${rs.map((r) => `<button class="g-chip ${r === s.resolution ? "on" : ""}" data-res="${esc(r)}" title="${esc(RES[r] ?? "")}">${esc(r.replace(/_/g, " "))}${RES[r] ? ` <small>${esc(RES[r])}</small>` : ""}</button>`).join("")}</div>`));
  } else if (rs.length === 1) {
    rows.push(setRow("Sharpness", "", `<p class="g-fixed">${esc(rs[0])} (the only option for this model).</p>`));
  }
  // Sound
  if (kind === "video" && sup.audio) {
    rows.push(setRow("Sound", "", `<label class="g-check"><input type="checkbox" id="audio" ${s.audio ? "checked" : ""}> Add AI sound to the clip (ambience, effects). Leave off if you will add your own music.</label>`));
  }
  // How many
  rows.push(setRow("How many versions", `Each version is a separate try with a different result, and each one costs the full price.`,
    `<div class="g-chips">${[1, 2, 3, 4].map((n) => `<button class="g-chip ${n === s.count ? "on" : ""}" data-count="${n}">${n}</button>`).join("")}</div>`));
  // Project
  if (B.projects.length) {
    rows.push(setRow("Save into project", "Optional. Keeps related results together in the Library.",
      `<select id="project"><option value="">No project</option>${B.projects.map((x) => `<option value="${x.id}" ${x.id === s.projectId ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>`));
  }
  // Advanced
  const adv = [];
  if (sup.draft) adv.push(`<label class="g-check"><input type="checkbox" id="draft" ${s.draft ? "checked" : ""}> <span><b>Draft</b>: a cheaper, rougher preview to test the idea before paying for the real one.</span></label>`);
  if (sup.hdr) adv.push(`<label class="g-check"><input type="checkbox" id="hdr" ${s.hdr ? "checked" : ""}> <span><b>HDR</b>: richer light and colour for HDR screens. Costs extra.</span></label>`);
  if (sup.seed) adv.push(`<label class="g-adv-seed"><span><b>Seed</b>: the same number with the same settings gives a very similar result. Leave empty for a new result every time.</span><input type="text" id="seed" value="${esc(s.seed)}" placeholder="random"></label>`);
  const advBlock = adv.length ? `<details class="g-adv" ${s.draft || s.hdr || s.seed ? "open" : ""}><summary>Advanced (${adv.length})</summary>${adv.join("")}</details>` : "";

  return `<div class="g-sec"><h3><i class="g-step">${kind === "video" ? 6 : 5}</i> Size & settings</h3><p class="hint g-sec-lead">How the finished ${what} will look. Only options this model supports are shown.</p>${rows.join("")}${advBlock}</div>

    <div class="g-sec g-runsec"><label class="g-check g-test"><input type="checkbox" id="test" ${s.test ? "checked" : ""} ${providerReady(m.provider) ? "" : "disabled"}> <span><b>Free test run</b>: makes a placeholder (<b>not AI</b>) to try the steps without spending anything. Untick it for the real thing.</span></label></div>
`;
}

function renderControls(kind) {
  const s = R[kind];
  const m = chosenModel(s);
  fit(s, m);
  const p = m?.profile;
  const sup = p?.supports ?? {};
  const why = (ok, what) => (ok ? "" : `disabled title="${esc(m?.name ?? "This model")} does not support ${what}"`);
  const list = candidates(s);
  const lib = B.presets;
  if (m && !providerReady(m.provider)) s.test = true;
  const camNative = (c) => sup.cameraMotion && c.native?.cameraMotion && p.roles.cameraMotion?.enum?.includes(c.native.cameraMotion);
  const slot = (key, label, multi = false) => {
    const ok = sup[key];
    const vals = multi ? s[key] : s[key] ? [s[key]] : [];
    if (!ok && !vals.length) return "";
    return `<div class="g-slot ${ok ? "" : "off"}" ${ok ? "" : `title="${esc(m?.name ?? "")} does not use ${esc(label.toLowerCase())}"`}>
      <label>${esc(label)}${p?.roles[key]?.required ? ` <em class="req">required</em>` : ""}</label>
      <div class="g-ups">${vals.map((id) => upThumb(id, true)).join("")}${ok && (multi || !vals.length) ? `<button class="g-add" data-add="${key}" data-multi="${multi ? 1 : ""}">${ico("up")} ${vals.length ? "Add" : "Upload"}</button>` : ""}${!ok ? `<span class="hint">Not used by this model: remove it</span>` : ""}</div></div>`;
  };
  $("#ctl").innerHTML = `
    <div class="g-seg g-modes" role="tablist">${modesOf(kind).map((x) => `<button class="${x.id === s.mode ? "on" : ""}" data-mode="${x.id}" title="${esc(x.hint)}">${esc(x.label)}</button>`).join("")}</div>

    <div class="g-sec"><h3><i class="g-step">1</i> Which AI makes it</h3><p class="hint g-sec-lead">Automatic picks a model for the level you choose. Pick one yourself only if you know you want it.</p>
      <div class="g-seg small">${QUALITY.map(([id, l, h]) => `<button class="${s.modelId === "auto" && s.quality === id ? "on" : ""}" data-q="${id}" title="${esc(h)}">${l}</button>`).join("")}</div>
      <select id="model"><option value="auto" ${s.modelId === "auto" ? "selected" : ""}>Automatic (${esc(QUALITY.find((q) => q[0] === s.quality)?.[1])}): ${esc(autoModel(s)?.name ?? "none")}</option>
        ${list.map((x) => `<option value="${x.id}" ${s.modelId === x.id ? "selected" : ""} ${x.available ? "" : "disabled"}>${esc(x.name)} · ${esc(x.tier)} · ${priceHint(x)}${x.available ? "" : " (unavailable)"}</option>`).join("")}</select>
      ${m ? `<p class="hint g-mhint"><span class="g-badge ${m.provider === "flow" ? "nat" : ""}">${esc(B.providers.find((x) => x.id === m.provider)?.label ?? m.provider)}</span> ${esc((m.strengths ?? []).join(" · "))}${m.notes ? `<br>${esc(m.notes)}` : ""}${providerReady(m.provider) ? "" : `<br><b>Not connected:</b> ${esc(B.providers.find((x) => x.id === m.provider)?.reason ?? "set it up in Settings")}. Only free test runs are possible.`}</p>` : `<p class="banner bad">No model available for this mode.</p>`}
    </div>

    <div class="g-sec"><h3><i class="g-step">2</i> Your pictures</h3>${(() => {
        const html = [slot("startImage", s.mode === "first-last-frame" ? "Start frame" : "Product photo / start frame"), slot("endImage", "End frame"), slot("referenceImages", "Reference photos", true)].join("");
        const lead = !html ? `This mode makes it from your words only. To start from your own photo, pick ${kind === "video" ? "“Image → Video”" : "“Edit / place product”"} at the top.`
          : sup.startImage && sup.endImage ? "The first and the last frame of the clip. The AI fills in the movement between them."
          : sup.startImage ? "The photo the clip starts from, usually your product."
          : "Photos the AI copies the product or the look from.";
        return `<p class="hint g-sec-lead">${lead}</p>${html}`;
      })()}
    </div>

    <div class="g-sec"><h3><i class="g-step">3</i> Describe it</h3><p class="hint g-sec-lead">In plain words: what we see${kind === "video" ? " and what moves" : ""}. English works best.</p>
      <textarea id="prompt" rows="4" placeholder="${kind === "video" ? "e.g. The perfume bottle stands on wet black stone, slow light sweep across the glass, mist drifting" : "e.g. The bottle on a marble pedestal in a sunlit Mediterranean courtyard"}">${esc(s.prompt)}</textarea>
      <div class="actions"><button class="btn ghost small" id="enhance" ${claudeReady() ? "" : 'disabled title="Needs a Claude API key (Settings)"'}>${ico("wand", 15)} Improve with the Director</button></div>
      <details ${s.negativePrompt ? "open" : ""}><summary>Avoid (negative prompt)</summary><input type="text" id="neg" value="${esc(s.negativePrompt)}" ${why(sup.negativePrompt, "a negative prompt")} placeholder="blurry label, extra objects"></details>
    </div>

    ${kind === "video" ? `<div class="g-sec"><h3><i class="g-step">4</i> Camera move</h3><p class="hint g-sec-lead">How the camera moves during the clip. “None” lets the AI decide.</p><div class="g-chips">${["", ...lib.camera.map((c) => c.id)].map((id) => {
      const c = lib.camera.find((x) => x.id === id);
      return `<button class="g-chip ${s.camera === id ? "on" : ""}" data-cam="${id}" title="${esc(c?.prompt ?? "No camera instruction")}">${c ? esc(c.name) : "None"}${c && camNative(c) ? ` <i class="nat">native</i>` : ""}</button>`;
    }).join("")}</div><p class="hint">“native” = the model's own camera control. The others are written into the prompt (the model usually follows, not always).</p></div>` : ""}

    <div class="g-sec"><h3><i class="g-step">${kind === "video" ? 5 : 4}</i> ${kind === "video" ? "Effects & look" : "Look"}</h3><p class="hint g-sec-lead">Optional. ${kind === "video" ? "Effects add something to the scene; a look sets light, colour and mood." : "Sets light, colour and mood."} Hover a chip to see what it adds.</p>
      ${kind === "video" ? `<div class="g-chips">${lib.effects.map((e) => `<button class="g-chip ${s.effects.includes(e.id) ? "on" : ""}" data-fx="${e.id}" title="${esc(e.prompt)}${e.risk ? `\n⚠ ${esc(e.risk)}` : ""}">${esc(e.name)}${e.risk ? " ⚠" : ""}</button>`).join("")}</div>` : ""}
      <div class="g-chips">${["", ...lib.looks.map((l) => l.id)].map((id) => `<button class="g-chip ${s.look === id ? "on" : ""}" data-look="${id}">${id ? esc(lib.looks.find((l) => l.id === id).name) : "No look"}</button>`).join("")}</div>
      <label class="g-check"><input type="checkbox" id="guard" ${s.productGuard ? "checked" : ""}> Keep the product exactly as in the photo (shape, colours, logo, label)</label>
    </div>

    ${settingsHtml(kind, s, m, p, sup)}

    <button class="btn big g-go" id="go" ${m ? "" : "disabled"}>${ico("coins")} See the price</button>`;

  const rerender = () => renderControls(kind);
  const read = () => {
    s.prompt = $("#prompt").value;
    s.negativePrompt = $("#neg")?.value ?? "";
    if ($("#seed")) s.seed = $("#seed").value;
    if ($("#audio")) s.audio = $("#audio").checked;
    if ($("#hdr")) s.hdr = $("#hdr").checked;
    if ($("#draft")) s.draft = $("#draft").checked;
    if ($("#dur")) s.duration = durs(p)[Number($("#dur").value)] ?? s.duration;
    if ($("#durval")) $("#durval").textContent = `${s.duration} seconds`;
    if ($("#project")) s.projectId = $("#project").value;
    if ($("#test")) s.test = $("#test").checked;
    s.productGuard = $("#guard").checked;
    const sh = $("#shapehint");
    if (sh) sh.innerHTML = shapeHint(s, m);
  };
  $("#ctl").oninput = read;
  $("#ctl").onchange = read;
  $$("[data-mode]").forEach((b) => (b.onclick = () => (read(), (s.mode = b.dataset.mode), (s.modelId = "auto"), rerender(), renderStage(kind))));
  $$("[data-q]").forEach((b) => (b.onclick = () => (read(), (s.quality = b.dataset.q), (s.modelId = "auto"), rerender())));
  $("#model").onchange = (e) => (read(), (s.modelId = e.target.value), rerender());
  $$("[data-cam]").forEach((b) => (b.onclick = () => (read(), (s.camera = b.dataset.cam), rerender())));
  $$("[data-fx]").forEach((b) => (b.onclick = () => (read(), (s.effects = s.effects.includes(b.dataset.fx) ? s.effects.filter((x) => x !== b.dataset.fx) : [...s.effects, b.dataset.fx]), rerender())));
  $$("[data-look]").forEach((b) => (b.onclick = () => (read(), (s.look = b.dataset.look), rerender())));
  $$("[data-ar]").forEach((b) => (b.onclick = () => (read(), (s.aspectRatio = b.dataset.ar), rerender())));
  $$("[data-dur]").forEach((b) => (b.onclick = () => (read(), (s.duration = Number(b.dataset.dur)), rerender())));
  $$("[data-res]").forEach((b) => (b.onclick = () => (read(), (s.resolution = b.dataset.res), rerender())));
  $$("[data-count]").forEach((b) => (b.onclick = () => (read(), (s.count = Number(b.dataset.count)), rerender())));
  $$("[data-rm]").forEach((b) => (b.onclick = (e) => {
    e.stopPropagation();
    read();
    const id = b.dataset.rm;
    if (s.startImage === id) s.startImage = null;
    if (s.endImage === id) s.endImage = null;
    s.referenceImages = s.referenceImages.filter((x) => x !== id);
    rerender();
  }));
  $$("[data-add]").forEach((b) => (b.onclick = guard(async () => {
    read();
    const key = b.dataset.add;
    const files = await pickFiles("image/png,image/jpeg,image/webp", Boolean(b.dataset.multi));
    if (!files.length) return;
    b.disabled = true;
    b.textContent = "Uploading…";
    try {
      for (const f of files) {
        const u = await upload(f);
        if (key === "referenceImages") s.referenceImages.push(u.id);
        else s[key] = u.id;
      }
    } finally {
      rerender();
      if (!$("#stage .g-quote, #stage .g-job")) renderStage(kind);
    }
  })));
  $("#enhance").onclick = guard(async () => {
    read();
    const btn = $("#enhance");
    btn.disabled = true;
    btn.innerHTML = `${ico("wand", 15)} The Director is thinking…`;
    try {
      const r = await call("/api/gen/director/enhance", { modelId: m.id, prompt: s.prompt, uploads: [s.startImage, ...s.referenceImages].filter(Boolean), camera: s.camera, effects: s.effects, look: s.look });
      s.prompt = r.data.prompt;
      if (r.data.negativePrompt && sup.negativePrompt) s.negativePrompt = r.data.negativePrompt;
      toast(`Prompt improved (${money(r.usage.cost, 4)} Claude API).${r.data.warnings?.length ? ` Note: ${r.data.warnings.join(" ")}` : ""}`);
    } finally {
      rerender();
    }
  });
  $("#go").onclick = guard(async () => {
    read();
    const btn = $("#go");
    btn.disabled = true;
    try {
      const q = await call("/api/gen/quote", buildSpec(s, m));
      if (q.budget.ok && q.budget.autoApprovable && !q.duplicates.length && !q.shapeWarnings?.length && !q.test) {
        const { jobs } = await call("/api/gen/approve", { quoteId: q.id, auto: true });
        toast(`Started automatically: ${amount(q.estimate.total, q.estimate.currency)} is under your auto-approve limit.`);
        return renderStage(kind, { jobs });
      }
      renderStage(kind, { quote: q });
    } finally {
      btn.disabled = false;
    }
  });
}

function renderStage(kind, { quote, jobs } = {}) {
  const st = $("#stage");
  if (!st) return;
  if (quote) return renderQuote(kind, quote);
  if (jobs) return trackJobs(kind, jobs.map((j) => j.id));
  const s = R[kind];
  const pic = s.startImage ?? s.referenceImages[0];
  st.innerHTML = `<div class="g-empty card">${pic ? `<img src="${upUrl(pic)}" class="g-preview-img">` : `<div class="orb small"><i></i></div>`}
    <h2>${pic ? "Your product photo" : kind === "video" ? "Your clip will appear here" : "Your image will appear here"}</h2>
    <p class="hint">Fill in the numbered steps, then press <b>See the price</b>. Nothing is sent or paid until you approve.</p></div>`;
  recentFor(kind);
}
async function recentFor(kind) {
  const { jobs } = await call("/api/gen/jobs");
  const mine = jobs.filter((j) => j.kind === kind).slice(0, 6);
  if (!mine.length || !$("#stage")) return;
  $("#stage").insertAdjacentHTML("beforeend", `<div class="card"><h3>Recent</h3><div class="g-grid small">${mine.map(card).join("")}</div></div>`);
  wireCards($("#stage"));
}

function renderQuote(kind, q) {
  const e = q.estimate;
  const b = q.budget;
  const r = q.request;
  const cur = e.currency ?? "USD";
  const rows = [
    ["Provider", esc(q.providerLabel)],
    ["Model", `${q.modelName} <span class="muted">${esc(q.endpoint)}</span>`],
    r.duration ? ["Duration", `${r.duration} s`] : null,
    r.resolution ? ["Resolution", esc(r.resolution)] : null,
    r.aspectRatio ? ["Aspect ratio", esc(r.aspectRatio)] : null,
    r.audio !== undefined ? ["Sound", r.audio ? "yes" : "no"] : null,
    ["How many", String(q.count)],
  ].filter(Boolean);
  $("#stage").innerHTML = `<div class="card g-quote">
    <div class="g-quote-head"><div><h3>Price check</h3><div class="g-total">${q.test ? "Free" : amount(e.total, cur)}</div><span class="muted">${q.count > 1 ? `${amount(e.perGeneration, cur)} each · ` : ""}${cur === "credits" ? "Flow credits from your subscription, no money · Flow's own quote is checked again before it spends" : `${e.exact ? "exact by the price list" : "estimate"} · prices checked ${esc(e.checked ?? "")}`}</span>
      ${q.test ? `<p class="hint">Test run with the mock provider. A real run would cost about <b>${amount(e.realWouldBe, cur)}</b>.</p>` : ""}</div>
      ${!q.test && b.limits ? `<div class="g-quote-budget">${meter(b.month.total ?? 0, b.limits.monthly, "This month before this run", cur)}<p class="hint">Left within your limit after this run: <b>${amount(Math.max(0, (b.limits.monthly ?? 0) - (b.month.total ?? 0) - e.total), cur)}</b>${b.project ? ` · project “${esc(b.project.name)}”: ${money(b.project.spent)} of ${money(b.project.budget)}` : ""}</p></div>` : ""}</div>
    <table class="g-table">${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</table>
    <details><summary>How the price is calculated</summary><ul class="g-lines">${e.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>${e.notes?.length ? `<p class="hint">${e.notes.map(esc).join("<br>")}</p>` : ""}<p class="hint">Source: <a href="${esc(e.source)}" target="_blank" rel="noopener">${esc(e.source)}</a>. The charge the provider confirms afterwards is shown next to this estimate in Usage & Costs.</p></details>
    ${q.applied.length ? `<h3>Presets</h3><div class="g-chips">${q.applied.map((a) => `<span class="g-chip static">${esc(a.name)} <i class="${a.how === "native" ? "nat" : "pr"}">${a.how === "native" ? "native control" : "in the prompt"}</i></span>`).join("")}</div>` : ""}
    <details><summary>Final prompt sent to the model</summary><p class="g-prompt">${esc(r.prompt ?? "")}</p>${r.negativePrompt ? `<p class="hint">Avoid: ${esc(r.negativePrompt)}</p>` : ""}</details>
    ${(q.shapeWarnings ?? []).map((w) => `<div class="banner">${ico("warn", 16)} ${esc(w)}</div>`).join("")}
    ${b.warnings.map((w) => `<div class="banner">${ico("warn", 16)} ${esc(w)}</div>`).join("")}
    ${b.blocks.map((w) => `<div class="banner bad">${ico("warn", 16)} ${esc(w)}</div>`).join("")}
    ${q.duplicates.length ? `<div class="banner">${ico("warn", 16)} You already made exactly this ${q.duplicates.length > 1 ? `${q.duplicates.length} times` : "once"} (${ago(q.duplicates[0].createdAt)}). Running it again costs again. <label class="g-check"><input type="checkbox" id="dupok"> Yes, I want to pay for it again</label></div>` : ""}
    <div class="actions"><button class="btn big" id="approve" ${b.ok ? "" : "disabled"}>${ico("check")} ${q.test ? "Run free test" : e.total === 0 ? "Generate (0 credits)" : `Generate for ${amount(e.total, cur)}`}</button><button class="btn ghost" id="back">Change settings</button></div>
    ${!q.test ? `<p class="hint">${q.providerId === "flow" ? "Approving queues one generation in your Google Flow window (flow-mcp). It runs one at a time with pauses of 25–70 s, so it can take a few minutes. It is never resent automatically, and Flow is never asked for more than this many credits." : `Approving sends one request to ${esc(q.providerLabel)}. It is never resent automatically. Cancelling later does not guarantee a refund.`} This price is valid for 15 minutes.</p>` : ""}
  </div>`;
  $("#back").onclick = () => renderStage(kind);
  $("#approve").onclick = guard(async () => {
    const btn = $("#approve");
    if (q.duplicates.length && !$("#dupok")?.checked) return toast("Tick the box to confirm you want to pay for the same generation again, or change something.", true);
    btn.disabled = true; // single click: the quote is single-use on the server too
    const { jobs } = await call("/api/gen/approve", { quoteId: q.id, acceptDuplicate: Boolean($("#dupok")?.checked) });
    trackJobs(kind, jobs.map((j) => j.id));
  });
}

function trackJobs(kind, ids) {
  const st = $("#stage");
  const tick = async () => {
    if (!document.body.contains(st)) return;
    const jobs = await Promise.all(ids.map((id) => call(`/api/gen/jobs/${id}`).catch(() => null)));
    st.innerHTML = jobs.filter(Boolean).map((j) => jobPanel(j, true)).join("") + `<div class="actions"><button class="btn ghost" id="again">${ico("plus")} New ${kind}</button></div>`;
    wireJobPanels(st, () => tick());
    $("#again", st).onclick = () => renderStage(kind);
    if (jobs.some((j) => j && ["Pending", "Processing"].includes(j.group))) later(tick, 2000);
  };
  tick();
}

function progressText(j) {
  if (j.status === "pending") return "Waiting for a free slot…";
  if (j.status === "submitting") return "Sending to the provider…";
  if (j.status === "queued") return j.queuePosition ? `In the provider's queue (position ${j.queuePosition})` : "In the provider's queue";
  if (j.status === "processing") return "Generating… (usually 1–5 minutes)";
  if (j.status === "downloading") return "Saving the result to this PC…";
  if (j.status === "cancel_requested") return "Cancel requested…";
  return "";
}

function jobPanel(j, compact = false) {
  const live = ["Pending", "Processing"].includes(j.group);
  const note = j.history?.slice(-1)[0]?.note;
  return `<div class="card g-job" data-jobid="${j.id}">
    <div class="g-job-media">${j.status === "completed" ? media(j, "g-big") : live ? `<div class="g-live"><div class="g-spin"></div><b>${esc(progressText(j))}</b></div>` : `<div class="g-live">${ico(j.status === "needs_check" ? "warn" : "x", 30)}<b>${esc(j.group)}</b></div>`}</div>
    <div class="g-job-info"><div class="chips-row">${statusChip(j)}${mockBadge(j)}<span class="meta-chip">${esc(j.modelName)}</span><span class="meta-chip">${costLine(j)}</span></div>
      <h2>${esc(j.title)}</h2>
      ${j.mock && j.status === "completed" ? `<p class="hint">${ico("info", 14)} Placeholder from the free test provider. It is not AI-generated and shows only that the pipeline works.</p>` : ""}
      ${j.error ? `<p class="err">${esc(j.error)}</p>` : note && !live ? `<p class="hint">${esc(note)}</p>` : ""}
      ${j.status === "needs_check" ? `<div class="banner">${ico("warn", 16)} The request may have reached the provider, but its answer was lost. It was <b>not resent</b> (that could charge twice). Check ${j.provider?.id === "flow" || /Flow/.test(j.modelName ?? "") ? "your Flow project in the Chrome window" : `your <a href="https://fal.ai/dashboard/requests" target="_blank" rel="noopener">fal.ai request history</a>`}, then tell the studio: <div class="actions"><button class="btn small" data-act="charged">It ran / was charged</button><button class="btn small ghost" data-act="notcharged">It did not run</button></div></div>` : ""}
      <div class="actions">
        ${live && j.status !== "cancel_requested" ? `<button class="btn ghost small" data-act="cancel" title="Asks the provider to stop. A charge is still possible.">${ico("x", 15)} Cancel</button>` : ""}
        ${j.status === "completed" ? `<a class="btn small" href="${fileUrl(j, j.outputs[0].file)}" download>${ico("down", 15)} Download</a><button class="btn ghost small" data-act="edit">${ico("cut", 15)} Edit</button><button class="btn ghost small" data-act="variation">${ico("shuffle", 15)} Variation</button>` : ""}
        ${!live ? `<button class="btn ghost small" data-act="open">${ico("eye", 15)} Details</button>` : ""}
      </div></div></div>`;
}

function wireJobPanels(root, refresh) {
  $$(".g-job", root).forEach((el) => {
    const id = el.dataset.jobid;
    $$("[data-act]", el).forEach((b) => (b.onclick = guard(async () => {
      const a = b.dataset.act;
      if (a === "open") return go("creation", id);
      if (a === "edit") return go("editor", id);
      if (a === "cancel") {
        if (!confirm("Ask the provider to stop this generation? A charge is still possible if it already started.")) return;
        await call(`/api/gen/jobs/${id}/cancel`, {});
      }
      if (a === "charged" || a === "notcharged") await call(`/api/gen/jobs/${id}/resolve`, { charged: a === "charged" });
      if (a === "variation") return showQuoteModal(await call(`/api/gen/jobs/${id}/variation`, {}));
      refresh?.();
    })));
  });
}

/** A quote shown in a dialog (regenerate / variation from history). */
function showQuoteModal(q) {
  const d = document.createElement("div");
  d.className = "g-modal";
  d.innerHTML = `<div class="card"><h2>${q.duplicates.length ? "Run again" : "Variation"}: ${esc(q.modelName)}</h2>
    <div class="g-total">${q.test ? "Free" : amount(q.estimate.total, q.estimate.currency)}</div><p class="hint">${q.test ? "Free test (mock, not AI)." : `${esc(q.estimate.lines.join(" · "))}`}</p>
    ${q.budget.blocks.map((w) => `<div class="banner bad">${esc(w)}</div>`).join("")}${q.budget.warnings.map((w) => `<div class="banner">${esc(w)}</div>`).join("")}${(q.shapeWarnings ?? []).map((w) => `<div class="banner">${esc(w)}</div>`).join("")}
    ${q.duplicates.length ? `<div class="banner">Same settings as before: it costs again. <label class="g-check"><input type="checkbox" id="mdup"> I want to pay for it again</label></div>` : ""}
    <div class="actions"><button class="btn" id="mok" ${q.budget.ok ? "" : "disabled"}>${q.test ? "Run free test" : `Generate for ${amount(q.estimate.total, q.estimate.currency)}`}</button><button class="btn ghost" id="mno">Cancel</button></div></div>`;
  document.body.appendChild(d);
  $("#mno", d).onclick = () => d.remove();
  $("#mok", d).onclick = guard(async () => {
    const dup = $("#mdup", d)?.checked;
    if (q.duplicates.length && !dup) return toast("Tick the box first.", true);
    $("#mok", d).disabled = true;
    const { jobs } = await call("/api/gen/approve", { quoteId: q.id, acceptDuplicate: Boolean(dup) });
    d.remove();
    go("creation", jobs[0].id);
  });
}

// ------------------------------------------------------------------ Library (camera presets and effects)
function pageLibrary() {
  ctx.setCrumb("Camera & Effects");
  const lib = B.presets;
  const nativeOn = (c) => (c.native?.cameraMotion ? models().filter((m) => m.profile.roles.cameraMotion?.enum?.includes(c.native.cameraMotion)).map((m) => m.name) : []);
  const tile = (x, type) => {
    const nat = type === "camera" ? nativeOn(x) : [];
    return `<div class="g-pre"><div class="g-anim a-${esc(x.preview)}"><div class="g-prod"><i></i></div><div class="g-fx"></div></div>
      <div class="g-pre-tx"><b>${esc(x.name)}</b>
      <div class="chips-row">${nat.length ? `<span class="g-badge nat" title="Native control on: ${esc(nat.join(", "))}">native on ${nat.length} model${nat.length > 1 ? "s" : ""}</span>` : ""}<span class="g-badge pr" title="Added to the prompt; most models follow it, results vary">prompt</span>${x.needs ? `<span class="g-badge" title="Works best with a start and an end frame">needs end frame</span>` : ""}</div>
      <p class="hint">${esc(x.prompt)}</p>${x.risk ? `<p class="hint warnline">${ico("warn", 13)} ${esc(x.risk)}</p>` : ""}
      <button class="btn small ghost" data-use="${type}:${x.id}">Use in Create Video</button></div></div>`;
  };
  $app.innerHTML = `<div class="pagehead"><div><h1>Camera & effects</h1><p class="lead">Moves and effects you can add to any clip. Previews are illustrations of the move, not AI output.</p></div></div>
    <div class="banner g-banner">${ico("info")} <div><b>Native vs prompt.</b> A <b>native</b> preset uses a real control of the model (for example LTX's camera_motion), so it is reliable. A <b>prompt</b> preset adds carefully worded instructions; the models usually follow them but not every time. Effects that can damage a product's shape or label carry a ⚠ note.</div></div>
    <h3>Camera moves</h3><div class="g-lib">${lib.camera.map((c) => tile(c, "camera")).join("")}</div>
    <h3>Effects</h3><div class="g-lib">${lib.effects.map((c) => tile(c, "fx")).join("")}</div>
    <h3>Looks</h3><div class="g-lib">${lib.looks.map((l) => `<div class="g-pre"><div class="g-pre-tx"><b>${esc(l.name)}</b><p class="hint">${esc(l.prompt)}</p><button class="btn small ghost" data-use="look:${l.id}">Use</button></div></div>`).join("")}</div>`;
  $$("[data-use]").forEach((b) => (b.onclick = () => {
    const [t, id] = b.dataset.use.split(":");
    const s = (R.video ??= defaults("video"));
    if (t === "camera") s.camera = id;
    if (t === "fx" && !s.effects.includes(id)) s.effects.push(id);
    if (t === "look") s.look = id;
    if (t === "fx" && lib.effects.find((e) => e.id === id)?.needs?.includes("endImage")) s.mode = "first-last-frame";
    go("video");
  }));
}

// ------------------------------------------------------------------ Creations
const CF = { filter: "all", project: "" };
async function pageCreations() {
  ctx.setCrumb("My Creations");
  const { jobs } = await call("/api/gen/jobs");
  const show = jobs.filter((j) => (CF.filter === "all" ? true : CF.filter === "favorites" ? j.favorite : CF.filter === "video" || CF.filter === "image" ? j.kind === CF.filter : j.group === CF.filter)).filter((j) => !CF.project || j.projectId === CF.project);
  const filters = [["all", "All"], ["video", "Videos"], ["image", "Images"], ["favorites", "Favorites"], ["Processing", "In progress"], ["Needs checking", "Needs checking"], ["Failed", "Failed"]];
  $app.innerHTML = `<div class="pagehead"><div><h1>My creations</h1><p class="lead">Every AI clip and image, kept on this PC with its prompt, settings and cost.</p></div><button class="btn" data-nav="video">${ico("plus")} New</button></div>
    <div class="g-filterbar"><div class="g-seg small">${filters.map(([id, l]) => `<button class="${CF.filter === id ? "on" : ""}" data-f="${id}">${l}${id === "Needs checking" && jobs.some((j) => j.status === "needs_check") ? " •" : ""}</button>`).join("")}</div>
    <select id="cproj"><option value="">All projects</option>${B.projects.map((p) => `<option value="${p.id}" ${CF.project === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></div>
    ${show.length ? `<div class="g-grid">${show.map(card).join("")}</div>` : `<div class="empty"><h2>Nothing here yet</h2><p class="hint">Make your first clip in Create Video.</p></div>`}`;
  $$("[data-f]").forEach((b) => (b.onclick = () => ((CF.filter = b.dataset.f), pageCreations())));
  $("#cproj").onchange = (e) => ((CF.project = e.target.value), pageCreations());
  wireCards();
  wireNavLinks();
  if (jobs.some((j) => ["Pending", "Processing"].includes(j.group))) later(() => document.body.contains($("#cproj")) && pageCreations(), 4000);
}

async function pageCreation(id) {
  const j = await call(`/api/gen/jobs/${id}`);
  ctx.setCrumb(`My Creations / ${j.title}`);
  const live = ["Pending", "Processing"].includes(j.group);
  const r = j.request;
  const params = Object.entries(r).filter(([k]) => !["prompt", "negativePrompt"].includes(k)).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${Array.isArray(v) ? v.map((x) => (UP[x] || /^[a-f0-9]{24}\./.test(x) ? `<img class="g-mini" src="${upUrl(x)}">` : esc(x))).join("") : /^[a-f0-9]{24}\./.test(String(v)) ? `<img class="g-mini" src="${upUrl(v)}">` : esc(v)}</td></tr>`).join("");
  $app.innerHTML = `<div class="g-detail">
    ${jobPanel(j)}
    <div class="g-two">
      <div class="card"><h3>Prompt</h3><p class="g-prompt">${esc(r.prompt ?? "")}</p>${r.negativePrompt ? `<p class="hint">Avoid: ${esc(r.negativePrompt)}</p>` : ""}
        ${j.applied?.length ? `<div class="chips-row">${j.applied.map((a) => `<span class="g-chip static">${esc(a.name)} <i class="${a.how === "native" ? "nat" : "pr"}">${a.how}</i></span>`).join("")}</div>` : ""}
        <table class="g-table">${params}<tr><td>model</td><td>${esc(j.modelName)} <span class="muted">${esc(j.provider.endpoint)}</span></td></tr>${j.provider.requestId ? `<tr><td>request id</td><td><code>${esc(j.provider.requestId)}</code></td></tr>` : ""}${j.seed !== null && j.seed !== undefined ? `<tr><td>seed</td><td>${esc(j.seed)}</td></tr>` : ""}</table>
        <div class="actions"><button class="btn ghost small" id="reuse">${ico("redo", 15)} Edit settings and run again</button><button class="btn ghost small" id="regen">Run again exactly</button><button class="btn ghost small" id="fav">${ico("star", 15)} ${j.favorite ? "Unfavorite" : "Favorite"}</button>
        <select id="jproj" class="g-inline"><option value="">No project</option>${B.projects.map((p) => `<option value="${p.id}" ${p.id === j.projectId ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></div></div>
      <div class="card"><h3>Cost</h3><table class="g-table"><tr><td>Estimated</td><td>${j.mock ? "free test" : amount(j.cost?.estimated, j.cost?.currency)}</td></tr><tr><td>Confirmed by provider</td><td>${j.mock ? "–" : j.cost?.confirmed !== null && j.cost?.confirmed !== undefined ? amount(j.cost.confirmed, j.cost.currency) : j.status === "completed" ? "waiting for the provider's billing record" : "–"}</td></tr></table>
        ${j.billingNote ? `<p class="hint">${esc(j.billingNote)}</p>` : ""}<ul class="g-lines">${(j.estimateLines ?? []).map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
        <h3>History</h3><ul class="g-hist">${(j.history ?? []).map((h) => `<li><b>${esc(h.status)}</b> <span class="muted">${new Date(h.at).toLocaleString()}</span>${h.note ? `<br>${esc(h.note)}` : ""}</li>`).join("")}</ul>
        ${!live ? `<button class="btn ghost small danger" id="del">${ico("trash", 15)} Delete from this PC</button>` : ""}</div>
    </div>
    ${j.status === "completed" ? `<div class="card"><h3>AI Director review</h3><p class="hint">Claude looks at 4 frames and compares the product with your photo (shape, colours, logo, label text). Costs a few cents of Claude API.</p><div id="crit"></div><button class="btn ghost small" id="critique" ${claudeReady() ? "" : 'disabled title="Needs a Claude API key"'}>${ico("director", 15)} Review this clip</button></div>` : ""}
    ${j.edits?.length ? `<div class="card"><h3>Edited versions</h3><div class="g-grid small">${j.edits.map((e) => `<div class="g-card"><div class="g-thumb">${/\.gif$/.test(e.file) ? `<img src="${fileUrl(j, "edits/" + e.file)}">` : `<video src="${fileUrl(j, "edits/" + e.file)}" controls></video>`}</div><div class="g-card-tx"><b>${esc(Object.keys(e.recipe ?? {}).filter((k) => k !== "export").join(", ") || "copy")} · ${esc(e.recipe?.export?.format ?? "")}</b><a href="${fileUrl(j, "edits/" + e.file)}" download>Download</a></div></div>`).join("")}</div></div>` : ""}
  </div>`;
  wireJobPanels($app, () => pageCreation(id));
  const kind = j.kind;
  $("#reuse").onclick = guard(async () => {
    const spec = await call(`/api/gen/jobs/${id}/respec`);
    const m = modelById(spec.modelId);
    R[kind] = { ...defaults(kind), mode: m?.mode ?? defaults(kind).mode, modelId: spec.modelId, ...flattenSpec(spec) };
    go(kind);
  });
  $("#regen").onclick = guard(async () => showQuoteModal(await call(`/api/gen/jobs/${id}/regenerate`, {})));
  $("#fav").onclick = guard(async () => (await call(`/api/gen/jobs/${id}/update`, { favorite: !j.favorite }), pageCreation(id)));
  $("#jproj").onchange = guard(async (e) => (await call(`/api/gen/jobs/${id}/update`, { projectId: e.target.value || null }), toast("Moved.")));
  const del = $("#del");
  if (del) del.onclick = guard(async () => {
    if (!confirm("Delete this creation and its files from this PC? This cannot be undone. (Its cost stays in the usage history.)")) return;
    await call(`/api/gen/jobs/${id}/delete`, {});
    go("creations");
  });
  const cb = $("#critique");
  if (cb) cb.onclick = guard(async () => {
    cb.disabled = true;
    cb.textContent = "Claude is reviewing…";
    try {
      const r = await call("/api/gen/director/critique", { jobId: id });
      const c = r.data;
      $("#crit").innerHTML = `<div class="g-crit"><div class="g-score">${c.overall}<span>/10</span></div><div><b>${esc(c.verdict)}</b>
        <p>${c.productFidelity.ok ? `${ico("check", 14)} Product looks faithful.` : `${ico("warn", 14)} Product problems: ${esc(c.productFidelity.issues.join("; "))}`}</p>
        ${c.problems.length ? `<ul>${c.problems.map((p) => `<li>[${esc(p.severity)}] frame ${p.frame}: ${esc(p.issue)}</li>`).join("")}</ul>` : ""}
        ${c.fixes.length ? `<p><b>Fixes:</b> ${esc(c.fixes.join(" · "))}</p>` : ""}${c.switchModelTo ? `<p>Suggested model: <b>${esc(modelById(c.switchModelTo)?.name ?? c.switchModelTo)}</b></p>` : ""}
        <p class="hint">Review cost ${money(r.usage.cost, 4)} (Claude API).</p>
        ${c.improvedPrompt ? `<button class="btn small" id="useimp">Use the improved prompt</button>` : ""}</div></div>`;
      const ui = $("#useimp");
      if (ui) ui.onclick = guard(async () => {
        const spec = await call(`/api/gen/jobs/${id}/respec`);
        const target = c.switchModelTo && modelById(c.switchModelTo) ? c.switchModelTo : spec.modelId;
        R[kind] = { ...defaults(kind), mode: modelById(target)?.mode ?? defaults(kind).mode, modelId: target, ...flattenSpec(spec), prompt: c.improvedPrompt };
        go(kind);
      });
    } finally {
      cb.disabled = false;
      cb.innerHTML = `${ico("director", 15)} Review again`;
    }
  });
  if (live) later(() => document.body.contains($("#reuse")) && pageCreation(id), 2500);
}
function flattenSpec(spec) {
  const r = spec.request ?? {};
  const p = spec.presets ?? {};
  return { prompt: r.prompt ?? "", negativePrompt: r.negativePrompt ?? "", startImage: r.startImage ?? null, endImage: r.endImage ?? null, referenceImages: r.referenceImages ?? [], duration: r.duration ?? null, resolution: r.resolution ?? null, aspectRatio: r.aspectRatio ?? null, audio: Boolean(r.audio), seed: r.seed ?? "", hdr: Boolean(r.hdr), draft: Boolean(r.draft), camera: p.camera ?? "", effects: p.effects ?? [], look: p.look ?? "", productGuard: p.productGuard !== false, projectId: spec.projectId ?? "", test: Boolean(spec.test) || !anyRealReady() };
}

// ------------------------------------------------------------------ AI Director (Claude API)
const D = { uploads: [], plan: null };
async function pageDirector(convId) {
  ctx.setCrumb("AI Director");
  const { conversations } = await call("/api/gen/director/conversations");
  const conv = convId ? await call(`/api/gen/director/conversations/${convId}`).catch(() => null) : null;
  $app.innerHTML = `${keyBanner("claude")}
    <div class="g-dir">
      <aside class="card g-convs"><button class="btn small" id="newc">${ico("plus", 15)} New conversation</button>
        ${conversations.map((c) => `<a class="g-conv ${conv?.id === c.id ? "on" : ""}" data-conv="${c.id}"><b>${esc(c.title)}</b><span>${ago(c.updatedAt)}</span></a>`).join("") || `<p class="hint">No conversations yet.</p>`}
        <p class="hint g-dir-note">The Director uses the Claude API (${esc(B.settings.claude.model)}), billed per use and logged separately from generation costs.</p></aside>
      <section class="g-chat card">
        <div class="g-msgs" id="msgs">${conv ? conv.turns.map(turnHtml).join("") : `<div class="g-hello"><div class="orb small"><i></i></div><h2>What are we making?</h2><p class="hint">Tell me about the product and where the clip will run. Attach photos and I will check what is visible, propose concepts and write model-specific prompts. I never invent product facts.</p>
          <div class="actions"><button class="btn ghost small" id="planbtn">${ico("layers", 15)} Plan 3 concepts from a brief</button></div></div>`}</div>
        <div id="planout"></div>
        <div class="g-ask"><div class="g-ups" id="dups">${D.uploads.map((id) => upThumb(id, true)).join("")}</div>
          <div class="g-askrow"><button class="btn ghost icon" id="attach" title="Attach photos">${ico("image")}</button><textarea id="dmsg" rows="2" placeholder="e.g. A 6-second vertical ad for this serum, luxury feel, for Instagram"></textarea><button class="send" id="dsend" title="Send">${ico("send")}</button></div></div>
      </section></div>`;
  $("#newc").onclick = () => go("director");
  $$("[data-conv]").forEach((a) => (a.onclick = () => go("director", a.dataset.conv)));
  const msgs = $("#msgs");
  msgs.scrollTop = msgs.scrollHeight;
  wireShots(msgs);
  const redrawUps = () => {
    $("#dups").innerHTML = D.uploads.map((id) => upThumb(id, true)).join("");
    $$("[data-rm]", $("#dups")).forEach((b) => (b.onclick = () => ((D.uploads = D.uploads.filter((x) => x !== b.dataset.rm)), redrawUps())));
  };
  redrawUps();
  $("#attach").onclick = guard(async () => {
    const files = await pickFiles("image/png,image/jpeg,image/webp", true);
    for (const f of files) D.uploads.push((await upload(f)).id);
    redrawUps();
  });
  const send = guard(async () => {
    const text = $("#dmsg").value.trim();
    if (!text) return;
    if (!claudeReady()) return toast("Add a Claude API key in Settings first.", true);
    $("#dsend").disabled = true;
    msgs.insertAdjacentHTML("beforeend", `<div class="g-msg me">${esc(text)}</div><div class="g-msg ai typing"><div class="g-spin small"></div> Thinking…</div>`);
    msgs.scrollTop = msgs.scrollHeight;
    try {
      const r = await call("/api/gen/director/chat", { conversationId: conv?.id, message: text, uploads: D.uploads });
      D.uploads = [];
      go("director", r.conversation.id);
    } catch (e) {
      $(".typing", msgs)?.remove();
      $("#dsend").disabled = false;
      throw e;
    }
  });
  $("#dsend").onclick = send;
  $("#dmsg").onkeydown = (e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), send());
  const pb = $("#planbtn");
  if (pb) pb.onclick = guard(async () => {
    const brief = $("#dmsg").value.trim();
    if (!brief) return toast("Write the brief in the box first (product, mood, where it will run).", true);
    if (!claudeReady()) return toast("Add a Claude API key in Settings first.", true);
    pb.disabled = true;
    $("#planout").innerHTML = `<div class="g-live"><div class="g-spin"></div><b>Planning concepts (high effort, about a minute)…</b></div>`;
    try {
      const r = await call("/api/gen/director/plan", { brief, uploads: D.uploads });
      const pl = r.data;
      $("#planout").innerHTML = `<div class="g-plan"><p>${esc(pl.understanding)}</p>${pl.questions.length ? `<div class="banner">${ico("info", 15)} Questions: ${esc(pl.questions.join(" · "))}</div>` : ""}
        <div class="g-concepts">${pl.concepts.map((c, i) => `<div class="card"><h2>${esc(c.title)}</h2><p>${esc(c.idea)}</p>${shotHtml(c.draft, `Draft · ${esc(modelById(c.draft.modelId)?.name ?? c.draft.modelId)}`, `p${i}d`)}${shotHtml(c.final, `Final · ${esc(modelById(c.final.modelId)?.name ?? c.final.modelId)}`, `p${i}f`)}</div>`).join("")}</div>
        <p class="hint">Plan cost ${money(r.usage.cost, 4)} (Claude API).</p></div>`;
      const shots = Object.fromEntries(pl.concepts.flatMap((c, i) => [[`p${i}d`, c.draft], [`p${i}f`, c.final]]));
      wireShots($("#planout"), shots, D.uploads);
    } finally {
      pb.disabled = false;
    }
  });
  if (conv) {
    const shots = Object.fromEntries(conv.turns.map((t, i) => [`t${i}`, t.suggestion]).filter(([, v]) => v));
    const lastUps = [...conv.turns].reverse().find((t) => t.uploads?.length)?.uploads ?? [];
    wireShots(msgs, shots, lastUps);
  }
}
function turnHtml(t, i) {
  return `<div class="g-msg me">${t.uploads?.length ? `<div class="g-ups">${t.uploads.map((id) => `<img class="g-mini" src="${upUrl(id)}">`).join("")}</div>` : ""}${esc(t.user)}</div>
    <div class="g-msg ai">${esc(t.reply).replace(/\n/g, "<br>")}${t.suggestion ? shotHtml(t.suggestion, "Suggested shot", `t${i}`) : ""}<span class="g-cost">${money(t.cost, 4)}</span></div>`;
}
function shotHtml(s, title, key) {
  const m = modelById(s.modelId);
  return `<div class="g-shot"><div class="g-shot-head"><b>${title}</b><span class="meta-chip">${esc(m?.name ?? s.modelId)}</span>${s.duration ? `<span class="meta-chip">${s.duration}s</span>` : ""}${s.resolution ? `<span class="meta-chip">${esc(s.resolution)}</span>` : ""}</div>
    <p>${esc(s.prompt)}</p><p class="hint">${esc(s.why)}${s.risks?.length ? `<br>${ico("warn", 13)} ${esc(s.risks.join(" · "))}` : ""}</p>
    <button class="btn small" data-shot="${key}">Use this shot</button></div>`;
}
function wireShots(root, shots = {}, uploads = []) {
  $$("[data-shot]", root).forEach((b) => (b.onclick = () => {
    const s = shots[b.dataset.shot];
    if (!s) return;
    const m = modelById(s.modelId);
    if (!m) return toast("The Director suggested a model that is not in the catalog.", true);
    const kind = m.kind;
    R[kind] = { ...defaults(kind), mode: m.mode, modelId: m.id, prompt: s.prompt, negativePrompt: s.negativePrompt ?? "", camera: s.camera ?? "", effects: (s.effects ?? []).filter((id) => B.presets.effects.some((e) => e.id === id)), look: s.look ?? "", duration: s.duration || null, resolution: s.resolution || null, aspectRatio: s.aspectRatio || null, audio: Boolean(s.audio) };
    if (uploads.length) {
      if (m.profile.supports.startImage) R[kind].startImage = uploads[0];
      else if (m.profile.supports.referenceImages) R[kind].referenceImages = [...uploads];
    }
    toast("Shot loaded. Check it and press See the price.");
    go(kind);
  }));
}

// ------------------------------------------------------------------ Video editor (local, CPU, non-destructive)
const GRADES = [["none", "None"], ["warm", "Warm"], ["cool", "Cool"], ["teal-orange", "Teal & orange"], ["vivid", "Vivid"], ["matte", "Matte film"], ["black-white", "Black & white"], ["luxury", "Luxury"]];
const XFADES = ["fade", "dissolve", "wipeleft", "wiperight", "slideleft", "slideright", "circleopen", "smoothleft", "fadeblack", "fadewhite", "zoomin"];
const E = { logo: null, music: null, comp: [], compMusic: null };
async function pageEditor(jobId) {
  ctx.setCrumb("Video Editor");
  const { jobs } = await call("/api/gen/jobs");
  const done = jobs.filter((j) => j.status === "completed" && j.outputs?.[0]?.type === "video");
  const j = jobId ? jobs.find((x) => x.id === jobId) : null;
  const { compositions } = await call("/api/gen/compositions");
  $app.innerHTML = `<div class="pagehead"><div><h1>Video editor</h1><p class="lead">Finish clips on this PC: trim, crop, grade, text, logo, music, voice-over, export. The original is never changed.</p></div></div>
    <div class="card"><h3>1 · Choose a clip</h3>${done.length ? `<div class="g-strip">${done.map((x) => `<a class="g-pick ${x.id === jobId ? "on" : ""}" data-pick="${x.id}"><img src="${fileUrl(x, x.thumb ?? "thumb.jpg")}"><span>${esc(x.title)}</span>${x.mock ? `<em>MOCK</em>` : ""}</a>`).join("")}</div>` : `<p class="hint">No finished video clips yet.</p>`}</div>
    ${j ? `<div class="g-two wide"><div class="card"><video src="${fileUrl(j, j.outputs[0].file)}" controls></video><p class="hint">${j.outputs[0].w}×${j.outputs[0].h} · ${j.outputs[0].seconds ?? "?"} s</p></div>
      <div class="card g-recipe"><h3>2 · Edit</h3><div class="g-form">
        <label>Trim start (s)<input type="text" id="tStart" value="0"></label><label>Trim end (s)<input type="text" id="tEnd" placeholder="end"></label>
        <label>Crop to<select id="crop"><option value="">Keep</option><option>16:9</option><option>9:16</option><option>1:1</option><option>4:5</option></select></label>
        <label>Speed<select id="speed"><option value="1">1×</option><option value="0.5">0.5× slow motion</option><option value="0.75">0.75×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label>
        <label>Colour grade<select id="grade">${GRADES.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></label>
        <label>Saturation<input type="range" id="sat" min="0" max="2" step="0.05" value="1"></label>
        <label>Upscale<select id="up"><option value="">No</option><option value="1.5">1.5×</option><option value="2">2× (slow)</option></select></label>
        <label>Smooth motion<select id="interp"><option value="">No</option><option value="60">60 fps (very slow on CPU)</option></select></label>
        <label>Text<input type="text" id="txt" placeholder="e.g. New collection"></label><label>Text position<select id="tpos"><option>bottom</option><option>center</option><option>top</option></select></label>
        <label>Logo<span class="g-inline-up"><button class="btn ghost small" id="logo">${E.logo ? "Change" : "Upload"}</button>${E.logo ? `<img class="g-mini" src="${upUrl(E.logo)}">` : ""}</span></label><label>Logo corner<select id="lpos"><option>bottom-right</option><option>bottom-left</option><option>top-right</option><option>top-left</option></select></label>
        <label>Fade in / out (s)<input type="text" id="fade" value="0.3"></label>
        <label>Original sound<select id="keep"><option value="1">Keep</option><option value="0">Mute</option></select></label>
        <label>Music<span class="g-inline-up"><button class="btn ghost small" id="music">${E.music ? "Change" : "Upload"}</button>${E.music ? `<span class="hint">${esc(UP[E.music]?.name ?? "music")}</span>` : ""}</span></label>
        <label>Voice-over text (local Kokoro voice)<input type="text" id="vo" placeholder="optional"></label>
        <label>Export<select id="fmt"><option value="mp4">MP4 (H.264)</option><option value="webm">WebM</option><option value="mov">MOV (ProRes)</option><option value="gif">GIF</option></select></label>
      </div><div class="actions"><button class="btn" id="render">${ico("cut")} Render (free, on this PC)</button><span id="rprog" class="hint"></span></div></div></div>` : ""}
    <div class="card"><h3>Combine clips into one video</h3><p class="hint">Pick clips in order. They are joined with a transition and optional music (all local, free).</p>
      <div class="g-strip">${done.map((x) => `<a class="g-pick ${E.comp.includes(x.id) ? "on" : ""}" data-comp="${x.id}"><img src="${fileUrl(x, x.thumb ?? "thumb.jpg")}"><span>${E.comp.includes(x.id) ? `#${E.comp.indexOf(x.id) + 1} · ` : ""}${esc(x.title)}</span></a>`).join("")}</div>
      <div class="g-form"><label>Transition<select id="xf">${XFADES.map((x) => `<option>${x}</option>`).join("")}</select></label><label>Transition length (s)<input type="text" id="xfs" value="0.6"></label><label>Music<span class="g-inline-up"><button class="btn ghost small" id="cmusic">${E.compMusic ? "Change" : "Upload"}</button></span></label></div>
      <div class="actions"><button class="btn" id="compose" ${E.comp.length < 2 ? "disabled" : ""}>${ico("layers")} Combine ${E.comp.length} clips</button><span id="cprog" class="hint"></span></div>
      ${compositions.length ? `<h3>Combined videos</h3><div class="g-grid small">${compositions.map((c) => `<div class="g-card"><div class="g-thumb"><video src="/gen-comp/${esc(c.file)}" controls></video></div><div class="g-card-tx"><b>${esc(c.title)}</b><a href="/gen-comp/${esc(c.file)}" download>Download</a></div></div>`).join("")}</div>` : ""}</div>`;
  $$("[data-pick]").forEach((a) => (a.onclick = () => go("editor", a.dataset.pick)));
  $$("[data-comp]").forEach((a) => (a.onclick = () => {
    const id = a.dataset.comp;
    E.comp = E.comp.includes(id) ? E.comp.filter((x) => x !== id) : [...E.comp, id];
    pageEditor(jobId);
  }));
  const pickAudio = async (key) => {
    const [f] = await pickFiles("audio/*", false);
    if (f) E[key] = (await upload(f)).id;
    pageEditor(jobId);
  };
  $("#cmusic").onclick = guard(() => pickAudio("compMusic"));
  $("#compose").onclick = guard(async () => {
    const t = await call("/api/gen/compose", { clips: E.comp.map((id) => ({ jobId: id })), transition: $("#xf").value, transitionSeconds: Number($("#xfs").value), music: E.compMusic, title: `Combined ${new Date().toLocaleString()}` });
    await followTask(t.id, $("#cprog"));
    E.comp = [];
    pageEditor(jobId);
  });
  if (!j) return;
  $("#logo").onclick = guard(async () => {
    const [f] = await pickFiles("image/png,image/webp,image/jpeg", false);
    if (f) E.logo = (await upload(f)).id;
    pageEditor(jobId);
  });
  $("#music").onclick = guard(() => pickAudio("music"));
  $("#render").onclick = guard(async () => {
    const v = (id) => $(`#${id}`).value;
    const speed = Number(v("speed"));
    const fade = Number(v("fade")) || 0;
    const recipe = {
      trim: { start: Number(v("tStart")) || 0, end: v("tEnd") === "" ? null : Number(v("tEnd")) },
      ...(v("crop") ? { crop: { aspect: v("crop") } } : {}),
      ...(speed !== 1 ? { speed: { factor: speed } } : {}),
      grade: { preset: v("grade"), saturation: Number(v("sat")) },
      ...(v("up") ? { upscale: { factor: Number(v("up")) } } : {}),
      ...(v("interp") ? { interpolate: { fps: Number(v("interp")) } } : {}),
      ...(v("txt").trim() ? { text: { text: v("txt").trim(), position: v("tpos") } } : {}),
      ...(E.logo ? { logo: { upload: E.logo, position: v("lpos") } } : {}),
      ...(fade ? { fade: { in: fade, out: fade } } : {}),
      audio: { keepOriginal: v("keep") === "1", ...(E.music ? { music: E.music } : {}), ...(v("vo").trim() ? { voiceover: { text: v("vo").trim() } } : {}) },
      export: { format: v("fmt") },
    };
    $("#render").disabled = true;
    try {
      const t = await call(`/api/gen/jobs/${jobId}/edit`, { recipe });
      await followTask(t.id, $("#rprog"));
      toast("Rendered. The original is unchanged; find the new version under the clip's details.");
      go("creation", jobId);
    } finally {
      if ($("#render")) $("#render").disabled = false;
    }
  });
}
function followTask(id, el) {
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const t = await call(`/api/gen/tasks/${id}`);
        if (el) el.textContent = t.status === "running" ? `Working… ${Math.round(t.progress * 100)}%` : "";
        if (t.status === "done") return resolve(t.result);
        if (t.status === "error") return reject(new Error(t.error));
        later(tick, 1000);
      } catch (e) {
        reject(e);
      }
    };
    tick();
  });
}

// ------------------------------------------------------------------ Usage & costs
async function pageUsage() {
  ctx.setCrumb("Usage & Costs");
  const u = await call("/api/gen/usage");
  const g = u.generation;
  $app.innerHTML = `<div class="pagehead"><div><h1>Usage & costs</h1><p class="lead">Estimated amounts are our calculation before a run. Confirmed amounts come from the provider's billing records. Claude (AI Director) is counted separately.</p></div><div class="actions"><button class="btn ghost" id="fbal">${ico("coins")} Check Flow credits</button><button class="btn ghost" id="bal">${ico("coins")} Check fal.ai balance</button></div></div>
    <div id="balout"></div>
    <div class="g-tiles">
      <div class="card g-tile"><h3>Generation · ${esc(u.month)}</h3><b>${money(g.total)}</b><span>${g.generations} runs · ${money(g.confirmed)} confirmed · ${money(g.estimatedOnly)} estimate only</span></div>
      <div class="card g-tile"><h3>Google Flow · ${esc(u.month)}</h3><b>${amount(u.credits.used, "credits")}</b><span>${u.credits.generations} runs · ${amount(u.credits.confirmed, "credits")} confirmed · your subscription, no money</span></div>
      <div class="card g-tile"><h3>AI Director · ${esc(u.month)}</h3><b>${money(u.claude.cost, 3)}</b><span>${u.claude.calls} Claude API calls</span></div>
      <div class="card g-tile"><h3>Running now</h3><b>${money(u.recent.filter((r) => ["pending", "submitting", "queued", "processing", "downloading", "cancel_requested"].includes(r.status)).reduce((a, r) => a + r.charge, 0))}</b><span>estimated cost of generations in progress</span></div>
    </div>
    <div class="card">${meter(g.total, u.budgets.monthly, "Monthly generation budget")}${meter(u.credits.used, u.creditLimits.monthly, "Monthly Flow credit limit", "credits")}${meter(u.claude.cost, u.claudeBudget, "Monthly AI Director budget")}<p class="hint">Per-generation limit ${money(u.budgets.perGeneration)} · auto-approve under ${u.budgets.autoApproveUnder ? money(u.budgets.autoApproveUnder) : "off"} · <a data-nav="settings">change</a></p></div>
    <div class="g-two">
      <div class="card"><h3>By model (all time)</h3><table class="g-table"><tr><th>Model</th><th>Runs</th><th>Confirmed</th><th>Estimate only</th><th>Flow credits</th></tr>${u.byModel.map((r) => `<tr><td>${esc(r.model)}</td><td>${r.generations}</td><td>${money(r.confirmed)}</td><td>${money(r.estimated)}</td><td>${r.credits ? amount(r.credits, "credits") : "–"}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">No paid runs yet.</td></tr>`}</table></div>
      <div class="card"><h3>By month</h3><table class="g-table"><tr><th>Month</th><th>Generation</th><th>Confirmed</th><th>Flow credits</th><th>AI Director</th></tr>${u.history.map((h) => `<tr><td>${esc(h.month)}</td><td>${money(h.total)}</td><td>${money(h.confirmed)}</td><td>${h.credits ? amount(h.credits, "credits") : "–"}</td><td>${money(h.claude, 3)}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">–</td></tr>`}</table></div>
    </div>
    <div class="card"><h3>Recent generations</h3><table class="g-table"><tr><th>When</th><th>What</th><th>Model</th><th>Status</th><th>Estimated</th><th>Confirmed</th></tr>${u.recent.map((r) => `<tr><td>${ago(r.at)}</td><td><a data-nav="creation" data-arg="${r.id}">${esc(r.title)}</a> ${r.mock ? `<span class="g-mock">MOCK</span>` : ""}</td><td>${esc(r.model)}</td><td>${esc(r.status)}</td><td>${r.mock ? "free test" : amount(r.estimated, r.currency)}</td><td>${r.mock ? "–" : r.confirmed === null ? `<span class="muted" title="${esc(r.billingNote ?? "Waiting for the provider's billing record")}">pending</span>` : amount(r.confirmed, r.currency)}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">Nothing yet.</td></tr>`}</table></div>
    <div class="g-two">
      <div class="card"><h3>AI Director by task (this month)</h3><table class="g-table"><tr><th>Task</th><th>Calls</th><th>Tokens in/out</th><th>Cost</th></tr>${u.claudeByPurpose.map((r) => `<tr><td>${esc(r.purpose)}</td><td>${r.calls}</td><td>${r.inputTokens}/${r.outputTokens}</td><td>${money(r.cost, 4)}</td></tr>`).join("") || `<tr><td colspan="4" class="muted">No Claude calls yet.</td></tr>`}</table></div>
      <div class="card"><h3>Compare model prices</h3><div class="g-form"><label>Kind<select id="cmode">${[...VIDEO_MODES, ...IMAGE_MODES].map((m) => `<option value="${m.id}">${m.label}</option>`).join("")}</select></label><label>Seconds<input type="text" id="csec" value="5"></label><label>Resolution<input type="text" id="cres" placeholder="e.g. 1080p (blank = default)"></label><label class="g-check"><input type="checkbox" id="caud"> with sound</label></div><button class="btn ghost small" id="cmp">Compare</button><div id="cmpout"></div></div>
    </div>`;
  $("#bal").onclick = guard(async () => {
    const b = await call("/api/gen/balance?provider=fal");
    $("#balout").innerHTML = `<div class="banner">${b.available === false ? esc(b.reason) : `fal.ai balance: <b>${money(b.amount)}</b> ${esc(b.currency ?? "")}`}</div>`;
  });
  $("#fbal").onclick = guard(async () => {
    $("#balout").innerHTML = `<p class="hint">Asking flow-mcp (this can take up to a minute)…</p>`;
    const b = await call("/api/gen/balance?provider=flow");
    $("#balout").innerHTML = `<div class="banner">${b.available === false ? esc(b.reason) : `Google Flow: <b>${amount(b.amount, "credits")}</b> left${b.plan ? ` · plan ${esc(b.plan)}` : ""}`}</div>`;
  });
  $("#cmp").onclick = guard(async () => {
    const { rows } = await call("/api/gen/compare", { mode: $("#cmode").value, duration: Number($("#csec").value) || 5, resolution: $("#cres").value.trim() || undefined, audio: $("#caud").checked });
    $("#cmpout").innerHTML = `<table class="g-table"><tr><th>Model</th><th>Tier</th><th>Price</th></tr>${rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.tier ?? "")}</td><td>${r.error ? `<span class="muted">${esc(r.error)}</span>` : amount(r.cost, r.currency)}${r.resolution ? ` <span class="muted">${esc(r.resolution)}${r.duration ? `, ${r.duration}s` : ""}</span>` : ""}</td></tr>`).join("") || `<tr><td colspan="3" class="muted">No models for this kind.</td></tr>`}</table>`;
  });
}

// ------------------------------------------------------------------ Settings & integrations
async function pageSettings() {
  ctx.setCrumb("Settings & Integrations");
  const s = B.settings;
  const keyRow = (name, info, help) => `<div class="g-key"><div><b>${esc(info.label)}</b> ${info.set ? `<span class="g-status ok">saved ${esc(info.hint ?? "")}${info.from === "env" ? " (from environment)" : ""}</span>` : `<span class="g-status muted">not set</span>`}<p class="hint">${help}</p></div>
    <div class="g-keyrow"><input type="password" id="k-${name}" placeholder="${info.set ? "Replace key…" : "Paste key…"}" autocomplete="off"><button class="btn small" data-save="${name}">Save</button>${info.set ? `<button class="btn ghost small" data-test="${name}">Test</button>${info.from !== "env" ? `<button class="btn ghost small" data-del="${name}">Remove</button>` : ""}` : ""}</div></div>`;
  $app.innerHTML = `<div class="pagehead"><div><h1>Settings & integrations</h1><p class="lead">Keys stay on this PC, encrypted with your Windows account (DPAPI). The browser never receives them.</p></div></div>
    <div class="card"><h3>Integrations</h3>
      <div id="flowpanel"></div>
      <p class="hint">Google Flow uses the credits of your own Flow plan through <b>flow-mcp</b> (installed in your user folder). No key is stored here. Personal use only: automating Flow may be against Google's terms, and a personal subscription cannot power a product for other people (see Commercial use below).</p>
      ${keyRow("fal", B.secrets.fal, `Generation provider. Create a key at <a href="https://fal.ai/dashboard/keys" target="_blank" rel="noopener">fal.ai/dashboard/keys</a>. For confirmed charges in Usage, the key needs billing read access (the "Admin" / full scope); otherwise the studio shows estimates only.`)}
      ${keyRow("anthropic", B.secrets.anthropic, `AI Director (Claude API, pay per use). Create a key at <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a>. A Claude Max subscription or Claude Code login cannot be used by an app.`)}
      <div id="keyout"></div></div>
    <div class="card"><h3>Budgets and approval</h3><h3 class="g-sub">Money (fal.ai)</h3><div class="g-form">
      <label>Max per generation ($)<input type="text" id="b-per" value="${s.budgets.perGeneration}"></label>
      <label>Monthly generation budget ($)<input type="text" id="b-mon" value="${s.budgets.monthly}"></label>
      <label>Warn at (% of budget)<input type="text" id="b-warn" value="${s.budgets.warnAtPercent}"></label>
      <label>Auto-approve under ($, 0 = always ask)<input type="text" id="b-auto" value="${s.budgets.autoApproveUnder}"></label>
    </div><h3 class="g-sub">Google Flow credits</h3><div class="g-form">
      <label>Max credits per generation<input type="text" id="cr-per" value="${s.credits.perGeneration}"></label>
      <label>Monthly credit limit<input type="text" id="cr-mon" value="${s.credits.monthly}"></label>
      <label>Auto-approve under (credits, 0 = always ask)<input type="text" id="cr-auto" value="${s.credits.autoApproveUnder}"></label>
    </div><h3 class="g-sub">Defaults</h3><div class="g-form">
      <label>Default quality<select id="q">${QUALITY.map(([id, l]) => `<option value="${id}" ${s.qualityMode === id ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label>AI Director monthly budget ($)<input type="text" id="c-bud" value="${s.claude.monthlyBudget}"></label>
      <label>AI Director model<select id="c-model">${B.directorModels.map((m) => `<option ${m === s.claude.model ? "selected" : ""}>${m}</option>`).join("")}</select></label>
      <label>AI Director effort<select id="c-eff">${["low", "medium", "high"].map((e) => `<option ${e === s.claude.effort ? "selected" : ""}>${e}</option>`).join("")}</select></label>
    </div>
    <h3>Privacy</h3>
    <label class="g-check"><input type="checkbox" id="r-keep" ${s.retention.keepProviderPayloads ? "checked" : ""}> Let fal.ai keep request payloads in its history (default 90 days; helps recover results after a crash). Untick for privacy.</label>
    <label>Uploaded files expire on fal's CDN after (days)<input type="text" id="r-cdn" value="${s.retention.cdnDays}" class="g-narrow"></label>
    <h3>Providers</h3>
    <label class="g-check"><input type="checkbox" id="p-flow" ${s.providers.flow?.enabled !== false ? "checked" : ""}> Google Flow enabled (preferred when connected)</label>
    <label class="g-check"><input type="checkbox" id="p-fal" ${s.providers.fal.enabled ? "checked" : ""}> fal.ai enabled</label>
    <div class="actions"><button class="btn" id="saveset">Save settings</button></div></div>
    <div class="card"><h3>Projects</h3><p class="hint">Group creations and give each project its own budget.</p>
      <table class="g-table">${B.projects.map((p) => `<tr><td>${esc(p.name)}</td><td>${p.budget ? `budget ${money(p.budget)}` : "no budget"}</td></tr>`).join("") || `<tr><td class="muted">No projects yet.</td></tr>`}</table>
      <div class="g-form"><label>Name<input type="text" id="pname"></label><label>Budget ($, optional)<input type="text" id="pbud"></label></div><button class="btn ghost small" id="padd">${ico("plus", 15)} Add project</button></div>
    <div class="card"><h3>Model catalog and prices</h3><p class="hint">Prices come from fal.ai's official model pages (checked ${esc(B.catalog[0]?.pricing?.checked ?? "")}). “Check for changes” reads the live schemas and prices (free). A model whose price text changed is blocked until you accept the new price.</p>
      <table class="g-table"><tr><th>Model</th><th>Endpoint</th><th>Status</th><th></th></tr>${B.catalog.map((m) => `<tr><td>${esc(m.name)}</td><td><code>${esc(m.endpoint)}</code></td><td>${m.available ? `<span class="g-status ok">available</span>` : `<span class="g-status warn" title="${esc(m.problem ?? "")}">${m.priceStale ? "price changed" : "unavailable"}</span>`}</td><td>${m.priceStale ? `<button class="btn ghost small" data-accept="${m.id}">Accept new price</button>` : `<a href="${esc(m.pricing?.source ?? "#")}" target="_blank" rel="noopener">price page</a>`}</td></tr>`).join("")}</table>
      <div class="actions"><button class="btn ghost" id="sync">${ico("redo", 16)} Check for changes</button><span id="syncout" class="hint"></span></div></div>
    <div class="card"><h3>Commercial use</h3><p class="hint">Before selling clips made here or offering this studio to other people, read <code>docs/LEGAL-COMPLIANCE.md</code>: some points of the provider and model terms are open (launch blockers). Each user of a commercial version needs their own fal.ai and Claude keys unless a reseller agreement exists. Google Flow through flow-mcp is for your own personal use only.</p></div>`;
  const out = $("#keyout");
  $$("[data-save]").forEach((b) => (b.onclick = guard(async () => {
    const v = $(`#k-${b.dataset.save}`).value.trim();
    if (!v) return toast("Paste the key first.", true);
    await call("/api/gen/secrets", { name: b.dataset.save, value: v });
    await boot(true);
    toast("Saved (encrypted on this PC).");
    pageSettings();
  })));
  $$("[data-del]").forEach((b) => (b.onclick = guard(async () => {
    if (!confirm("Remove this key from this PC?")) return;
    await call("/api/gen/secrets", { name: b.dataset.del, delete: true });
    await boot(true);
    pageSettings();
  })));
  flowPanel($("#flowpanel"));
  $$("[data-test]").forEach((b) => (b.onclick = guard(async () => {
    out.innerHTML = `<p class="hint">Testing…</p>`;
    try {
      const r = await call("/api/gen/secrets/test", { name: b.dataset.test });
      out.innerHTML = `<div class="banner">${ico("check", 15)} ${r.note ? esc(r.note) : r.balance?.available === false ? `Key accepted. ${esc(r.balance.reason ?? "")}` : `Key works. Balance: ${money(r.balance?.amount)}`}</div>`;
    } catch (e) {
      out.innerHTML = `<div class="banner bad">${esc(e.message)}</div>`;
    }
  })));
  $("#saveset").onclick = guard(async () => {
    const n = (id) => Number($(`#${id}`).value);
    B.settings = await call("/api/gen/settings", {
      qualityMode: $("#q").value,
      budgets: { perGeneration: n("b-per"), monthly: n("b-mon"), warnAtPercent: n("b-warn"), autoApproveUnder: n("b-auto") },
      claude: { monthlyBudget: n("c-bud"), model: $("#c-model").value, effort: $("#c-eff").value },
      retention: { keepProviderPayloads: $("#r-keep").checked, cdnDays: n("r-cdn") },
      credits: { perGeneration: n("cr-per"), monthly: n("cr-mon"), autoApproveUnder: n("cr-auto") },
      providers: { fal: { enabled: $("#p-fal").checked }, flow: { enabled: $("#p-flow").checked } },
    });
    toast("Settings saved.");
  });
  $("#padd").onclick = guard(async () => {
    await call("/api/gen/projects", { name: $("#pname").value, budget: $("#pbud").value.trim() });
    await boot(true);
    pageSettings();
  });
  $$("[data-accept]").forEach((b) => (b.onclick = guard(async () => {
    if (!confirm("Accept the new price text for this model? Check the price page first; estimates use the stored price table until it is updated in models.json.")) return;
    await call("/api/gen/catalog/accept", { id: b.dataset.accept });
    await boot(true);
    pageSettings();
  })));
  $("#sync").onclick = guard(async () => {
    const t = await call("/api/gen/catalog/sync", {});
    $("#syncout").textContent = "Checking (about a minute without a key)…";
    await followTask(t.id, null);
    await boot(true);
    toast("Catalog checked.");
    pageSettings();
  });
}
