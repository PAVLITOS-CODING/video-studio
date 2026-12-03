// Video Studio front-end: plain JS, no build step.
import { EditRoom } from "./editroom.js";

const $app = document.getElementById("app");
const $busy = document.getElementById("busy-pill");
const $toast = document.getElementById("toast");

const api = async (path, body) => {
  const r = await fetch(path, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
};
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const toast = (m) => {
  $toast.textContent = m;
  $toast.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => ($toast.hidden = true), 5000);
};
const fmtTime = (s) => {
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

let state = { checks: [], voices: {}, jobs: [], busy: null };
let timer = null;
let current = null; // job id on screen
let renderKey = "";
let showReviewInDone = false;
let room = null; // the live edit room, kept while a video is being made

function leaveRoom() {
  room?.destroy();
  room = null;
}
const setCrumb = (t) => (document.getElementById("crumb").innerHTML = `xFlow / Projects${t ? ` / <b>${esc(t)}</b>` : ""}`);
const dotOf = (st) => (["writing", "previewing", "building"].includes(st) ? "live" : st === "done" ? "done" : st === "review" ? "review" : st === "error" ? "error" : "");
function renderSide() {
  const nav = document.getElementById("side-jobs");
  nav.innerHTML = state.jobs.slice(0, 14).map((j) => `<a class="sj ${j.id === current ? "on" : ""}" data-id="${esc(j.id)}"><i class="${dotOf(j.status)}"></i><span>${esc(j.title)}</span></a>`).join("") || '<span class="muted" style="padding:6px 10px;font-size:13px">No projects yet</span>';
  nav.querySelectorAll(".sj").forEach((el) => (el.onclick = () => openJob(el.dataset.id)));
  const ok = state.checks.filter((c) => c.ok).length;
  document.getElementById("side-foot").innerHTML = `<div class="${ok === state.checks.length ? "ok" : "no"}">● Engine ${ok === state.checks.length ? "ready" : `needs setup (${state.checks.length - ok})`}</div><div class="${state.editor ? "ok" : "no"}">● xFlow editor ${state.editor ? "installed" : "not installed"}</div>`;
}

const KINDS = {
  explainer: { name: "Explainer", desc: "Explain a product or idea (widescreen)", format: "16:9" },
  tutorial: { name: "How-to tutorial", desc: "Show steps, use your screenshots (widescreen)", format: "16:9" },
  short: { name: "Short vertical clip", desc: "Reels, TikTok, Shorts (9:16)", format: "9:16" },
  square: { name: "Square post", desc: "Instagram or LinkedIn feed (1:1)", format: "1:1" },
};
const THEMES = {
  "warm-light": { name: "Warm and friendly", bg: "linear-gradient(135deg,#fff8f1,#ffedd9)", ink: "#1c1538", accent: "#ff6a1f" },
  night: { name: "Dark and techy", bg: "linear-gradient(135deg,#0b0620,#1a0f45)", ink: "#f6f3ff", accent: "#ff8c4a" },
  "clean-blue": { name: "Clean and corporate", bg: "linear-gradient(135deg,#f5f9fd,#e4eef9)", ink: "#0f2540", accent: "#2563eb" },
};

// ---------------------------------------------------------------- home
async function refreshStatus() {
  try {
    state = await api("/api/status");
  } catch {}
  $busy.hidden = !state.busy;
  renderSide();
}

async function showHome() {
  leaveRoom();
  current = null;
  clearTimeout(timer);
  location.hash = "";
  await refreshStatus();
  setCrumb("");
  const missing = state.checks.filter((c) => !c.ok);
  $app.innerHTML = `
    ${missing.length ? `<div class="banner bad"><b>Setup needed on this PC:</b><br>${missing.map((c) => `• ${esc(c.label)}: ${esc(c.fix)}`).join("<br>")}</div>` : ""}
    <div class="actions" style="justify-content:space-between;align-items:flex-start;margin:0 0 22px">
      <div><h1>Projects</h1><p class="lead" style="margin:0">Add your photos and videos, say what you want, and watch xFlow edit it: script, cuts, voice, music, captions, animation.</p></div>
      <button class="btn" id="new">＋ New video</button></div>
    ${state.jobs.length ? `<div class="jobs">${state.jobs.map((j) => jobCard(j)).join("")}</div>` : `<div class="empty"><h2>No projects yet</h2><p>Press “New video” to start.</p></div>`}`;
  document.getElementById("new").onclick = showForm;
  document.querySelectorAll(".job").forEach((el) => (el.onclick = () => openJob(el.dataset.id)));
}

function jobCard(j) {
  const label = { writing: "Writing…", previewing: "Drawing…", review: "Ready to review", building: "Making video…", done: "Finished", error: "Problem" }[j.status] ?? j.status;
  // (animation jobs use the same cards)
  return `<div class="job" data-id="${esc(j.id)}"><div class="im">${j.thumb ? `<img src="/files/${esc(j.id)}/output/${esc(j.thumb)}">` : label}</div><div class="tx">${esc(j.title)}<small>${label}</small></div></div>`;
}

// ---------------------------------------------------------------- one screen for every new video
// The person drops any number of photos, videos and music; each file is sent to the server as soon as it is chosen
// (streamed, so large videos are fine) into a "draft" job. "Create" then sends the wishes and starts the script.
const form = { length: 0, format: "auto", theme: "night", voice: "af_heart", draft: null, items: [], uploading: false, animate: false };
const FORMAT_CHOICES = [["auto", "Automatic"], ["16:9", "Widescreen"], ["9:16", "Vertical"], ["1:1", "Square"]];
const LENGTH_CHOICES = [[0, "Automatic"], [30, "30 seconds"], [60, "1 minute"], [120, "2 minutes"]];
const WISH_EXAMPLES = [
  "Make a short promo from these photos and clips",
  "Explain how my product works, using my pictures",
  "Make the letters of my logo come alive like cartoon characters",
  "Add falling snow and sparkles to my photo, with a slow zoom in",
];
const KIND_OF = (f) => (/^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name) ? "video" : /^audio\//.test(f.type) || /\.(mp3|wav|m4a|aac|ogg)$/i.test(f.name) ? "audio" : /^image\//.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name) ? "image" : null);
const fmtMB = (n) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1024 ** 2))} MB`);

function showForm() {
  leaveRoom();
  current = null;
  clearTimeout(timer);
  location.hash = "";
  setCrumb("New video");
  renderSide();
  if (form.draft) api(`/api/jobs/${form.draft}/delete`, {}).catch(() => {}); // an earlier unfinished draft
  Object.assign(form, { draft: null, items: [], uploading: false });
  const voiceOpts = Object.entries(state.voices).map(([k, v]) => `<option value="${k}" ${k === form.voice ? "selected" : ""}>${esc(v)}</option>`).join("");
  const chips = (id, list, cur) => `<div class="chips" id="${id}">${list.map(([k, t]) => `<div class="chip ${String(k) === String(cur) ? "on" : ""}" data-k="${k}">${t}</div>`).join("")}</div>`;
  $app.innerHTML = `
    <h1>New video</h1>
    <p class="lead">Add your photos, videos and music (as many as you like), say what you want, and we make it. Photos can be animated too.</p>

    <div class="card"><h2><span class="num">1</span>Your photos, videos and music <span class="muted">(optional)</span></h2>
      <p class="hint">Photos (PNG, JPG), videos (MP4, MOV, WebM) and music (MP3, WAV, M4A). They appear in the video in this order; use the arrows to change it.</p>
      <div class="drop" id="drop">Click to choose files, or drag them here<input type="file" id="pics" multiple hidden accept="image/png,image/jpeg,image/webp,video/*,audio/*,.mkv,.mov"></div>
      <div class="tiles" id="tiles"></div>
    </div>

    <div class="card"><h2><span class="num">2</span>What do you want?</h2>
      <p class="hint">Write it like you would tell a friend, in any language. If you only added files, you can leave this empty and we make a tasteful showcase.</p>
      <textarea id="about" placeholder="Example: A 30 second promo for my coffee shop. Show the photos, end with our opening hours."></textarea>
      <div class="chips" id="ex" style="margin-top:12px">${WISH_EXAMPLES.map((x, i) => `<div class="chip" data-i="${i}">${esc(x)}</div>`).join("")}</div>
      <label class="check"><input type="checkbox" id="animate" ${form.animate ? "checked" : ""}> Make my photos come alive (lettering, logos and objects move)</label>
    </div>

    <details class="card opts"><summary><b>Options</b> <span class="muted">shape, length, look, voice, brand</span></summary>
      <label>Shape</label>${chips("fmt", FORMAT_CHOICES, form.format)}
      <label>How long?</label>${chips("len", LENGTH_CHOICES, form.length)}
      <label>Look</label>
      <div class="choices" id="themes">${Object.entries(THEMES).map(([k, t]) => `<div class="choice ${k === form.theme ? "on" : ""}" data-t="${k}"><div class="swatch" style="background:${t.bg}"><i style="width:44px;background:${t.ink}"></i><i style="width:22px;background:${t.accent}"></i></div><b>${t.name}</b></div>`).join("")}</div>
      <label>Narrator voice</label><select id="voice">${voiceOpts}</select>
      <div class="row"><div><label>Brand or company name</label><input type="text" id="brandName" placeholder="Example: Northwind Coffee"></div>
      <div><label>Main brand colour</label><input type="color" id="accent" value="#ff6a1f" style="height:48px;width:100%;border:1.5px solid var(--line);border-radius:12px;padding:4px"><label style="font-weight:400"><input type="checkbox" id="useAccent"> Use this colour</label></div></div>
      <p class="hint" style="margin-top:12px">To use a logo, add it above and press "Use as logo" on its tile.</p>
      <div class="row"><div><label>Who will watch it? <span class="muted">(optional)</span></label><input type="text" id="audience"></div>
      <div><label>What should viewers do afterwards? <span class="muted">(optional)</span></label><input type="text" id="goal"></div></div>
      <label>Anything else? <span class="muted">(optional)</span></label><textarea id="notes" style="min-height:70px" placeholder="Example: friendly tone, mention the 30-day guarantee"></textarea>
    </details>

    <div class="actions"><button class="btn" id="go">Create my video</button><button class="btn ghost" id="cancel">Cancel</button></div>
    <p class="muted">Creating the script and storyboard takes about a minute. Nothing is rendered until you approve it.</p>`;

  const pick = (id, key, cast) =>
    document.querySelectorAll(`#${id} > *`).forEach((el) => (el.onclick = () => {
      form[key] = cast(el.dataset.k ?? el.dataset.t);
      document.querySelectorAll(`#${id} > *`).forEach((x) => x.classList.toggle("on", x === el));
    }));
  pick("fmt", "format", String);
  pick("len", "length", Number);
  pick("themes", "theme", String);
  document.getElementById("voice").onchange = (e) => (form.voice = e.target.value);
  document.getElementById("animate").onchange = (e) => (form.animate = e.target.checked);
  const about = document.getElementById("about");
  document.querySelectorAll("#ex .chip").forEach((c) => (c.onclick = () => {
    about.value = WISH_EXAMPLES[Number(c.dataset.i)];
    if (/come alive|snow/i.test(about.value)) document.getElementById("animate").checked = form.animate = true;
  }));

  const drop = document.getElementById("drop");
  const pics = document.getElementById("pics");
  drop.onclick = () => pics.click();
  drop.ondragover = (e) => (e.preventDefault(), drop.classList.add("over"));
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => (e.preventDefault(), drop.classList.remove("over"), addFiles(e.dataTransfer.files));
  pics.onchange = () => (addFiles(pics.files), (pics.value = ""));
  document.getElementById("cancel").onclick = () => (form.draft && api(`/api/jobs/${form.draft}/delete`, {}).catch(() => {}), (form.draft = null), showHome());
  document.getElementById("go").onclick = submitForm;
}

function renderTiles() {
  const box = document.getElementById("tiles");
  if (!box) return;
  box.innerHTML = form.items
    .map((it, i) => {
      const thumb = it.kind === "image" ? `<img src="${it.url}">` : it.kind === "video" ? `<video src="${it.url}#t=0.5" muted preload="metadata"></video>` : `<div class="note">♪</div>`;
      const meta = it.error ? `<span class="bad">${esc(it.error)}</span>` : it.status === "done" ? [it.kind === "image" ? "photo" : it.kind, it.server?.seconds ? fmtTime(it.server.seconds) : "", it.server?.w ? `${it.server.w}×${it.server.h}` : ""].filter(Boolean).join(" · ") : it.status === "uploading" ? `Uploading ${it.pct}%` : "Waiting…";
      return `<div class="tile ${it.error ? "failed" : ""}" data-i="${i}">
        <div class="pic">${thumb}${it.status === "uploading" ? `<div class="up"><div style="width:${it.pct}%"></div></div>` : ""}</div>
        <div class="nm" title="${esc(it.file.name)}">${esc(it.file.name)}</div><div class="meta">${meta}</div>
        <div class="tools"><button data-a="left" title="Earlier" ${i === 0 ? "disabled" : ""}>◀</button><button data-a="right" title="Later" ${i === form.items.length - 1 ? "disabled" : ""}>▶</button>${it.kind === "image" ? `<button data-a="logo" class="${it.logo ? "on" : ""}" title="Use as logo">Logo</button>` : ""}<button data-a="del" title="Remove">×</button></div>
      </div>`;
    })
    .join("");
  box.querySelectorAll(".tile").forEach((el) => {
    const i = Number(el.dataset.i);
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => {
      const it = form.items[i];
      const a = b.dataset.a;
      if (a === "left" || a === "right") {
        const j = a === "left" ? i - 1 : i + 1;
        [form.items[i], form.items[j]] = [form.items[j], form.items[i]];
      } else if (a === "logo") {
        const on = !it.logo;
        form.items.forEach((x) => (x.logo = false));
        it.logo = on;
      } else if (a === "del") {
        if (it.server && form.draft) api(`/api/jobs/${form.draft}/unmedia`, { name: it.server.name }).catch(() => {});
        if (it.xhr) it.xhr.abort();
        URL.revokeObjectURL(it.url);
        form.items.splice(i, 1);
      }
      renderTiles();
    }));
  });
  const busy = form.items.filter((x) => x.status === "queued" || x.status === "uploading").length;
  const go = document.getElementById("go");
  if (go && !go.dataset.sending) go.textContent = busy ? `Uploading… (${busy} left)` : "Create my video";
}

function uploadOne(it) {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    it.xhr = xhr;
    it.status = "uploading";
    it.pct = 0;
    xhr.open("PUT", `/api/jobs/${form.draft}/media?name=${encodeURIComponent(it.file.name)}`);
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const pct = Math.round((e.loaded / e.total) * 100);
      if (pct === it.pct) return;
      it.pct = pct;
      renderTiles();
    };
    xhr.onload = () => {
      let j = {};
      try { j = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status === 200) (it.status = "done"), (it.server = j);
      else (it.status = "failed"), (it.error = j.error || `Upload failed (${xhr.status})`);
      resolve();
    };
    xhr.onerror = () => ((it.status = "failed"), (it.error = "Upload failed."), resolve());
    xhr.onabort = () => resolve();
    xhr.send(it.file);
  });
}

async function addFiles(list) {
  const fresh = [];
  for (const f of list) {
    const kind = KIND_OF(f);
    if (!kind) { toast(`${f.name}: this type of file is not supported.`); continue; }
    fresh.push({ file: f, kind, url: URL.createObjectURL(f), status: "queued", pct: 0, logo: false });
  }
  if (!fresh.length) return;
  form.items.push(...fresh);
  renderTiles();
  if (form.uploading) return; // the running queue picks the new files up
  form.uploading = true;
  try {
    if (!form.draft) form.draft = (await api("/api/drafts", {})).id;
    for (let it; (it = form.items.find((x) => x.status === "queued")); ) {
      await uploadOne(it);
      renderTiles();
    }
  } catch (e) {
    toast(e.message);
  } finally {
    form.uploading = false;
    renderTiles();
  }
}

async function submitForm() {
  const v = (id) => document.getElementById(id).value.trim();
  const ready = form.items.filter((x) => x.status === "done");
  if (form.items.some((x) => x.status === "queued" || x.status === "uploading")) return toast("Please wait until the files finish uploading.");
  if (v("about").length < 8 && !ready.length) return toast("Describe the video you want, or add some photos or videos first.");
  const btn = document.getElementById("go");
  btn.disabled = true;
  btn.dataset.sending = "1";
  btn.textContent = "Starting…";
  try {
    if (!form.draft) form.draft = (await api("/api/drafts", {})).id;
    const id = form.draft;
    await api(`/api/jobs/${id}/start`, {
      about: v("about"), audience: v("audience"), goal: v("goal"), notes: v("notes"), animate: form.animate,
      kind: "general", format: form.format, length: form.length, theme: form.theme, voice: form.voice,
      brandName: v("brandName"), accent: document.getElementById("useAccent").checked ? document.getElementById("accent").value : "",
      order: ready.map((x) => x.server.name), logo: ready.find((x) => x.logo)?.server.name ?? "",
    });
    form.draft = null;
    form.items.forEach((x) => URL.revokeObjectURL(x.url));
    openJob(id);
  } catch (e) {
    toast(e.message);
    btn.disabled = false;
    delete btn.dataset.sending;
    btn.textContent = "Create my video";
  }
}

// ---------------------------------------------------------------- animation jobs (photos animated on their own)
let showRedo = false;

function renderAnimateJob(job) {
  const a = job.animate ?? {};
  const plan = job.plan;
  if (job.status === "building") {
    showWorking(job, "", "Claude plans the motion first, then everything is cut out and animated on your PC. About 3 to 6 minutes.");
    return;
  }
  const redoForm = `<div class="card" style="margin-top:20px"><h2>Try something different</h2>
      <p class="hint">Same photo, new instructions.</p>
      <textarea id="rprompt" style="min-height:80px">${esc(a.prompt ?? "")}</textarea>
      <div class="chips" id="rsec">${[8, 10, 14].map((n) => `<div class="chip ${n === (a.seconds ?? 10) ? "on" : ""}" data-n="${n}">${n} seconds</div>`).join("")}</div>
      <div class="actions"><button class="btn" id="rgo">Animate again</button><button class="btn ghost" id="rcancel">Cancel</button></div></div>`;
  const wire = () => {
    const red = { seconds: a.seconds ?? 10 };
    document.querySelectorAll("#rsec > *").forEach((el) => (el.onclick = () => {
      red.seconds = Number(el.dataset.n);
      document.querySelectorAll("#rsec > *").forEach((x) => x.classList.toggle("on", x === el));
    }));
    document.getElementById("rcancel").onclick = () => { showRedo = false; renderKey = ""; pollJob(); };
    document.getElementById("rgo").onclick = async () => {
      try {
        await api(`/api/jobs/${job.id}/reanimate`, { prompt: document.getElementById("rprompt").value.trim(), seconds: red.seconds });
        showRedo = false; renderKey = ""; pollJob();
      } catch (e) { toast(e.message); }
    };
  };
  if (job.status === "error") {
    $app.innerHTML = `<div class="card"><h2>Something went wrong</h2><p class="err">${esc(job.error)}</p>
      <div class="actions"><button class="btn" id="again">Try again</button><button class="btn ghost" id="anew">Start over</button><button class="btn ghost" id="del">Delete</button></div></div>${showRedo ? redoForm : ""}`;
    document.getElementById("again").onclick = async () => { try { await api(`/api/jobs/${job.id}/reanimate`, {}); renderKey = ""; pollJob(); } catch (e) { toast(e.message); } };
    document.getElementById("anew").onclick = () => showForm();
    document.getElementById("del").onclick = () => delJob(job.id);
    return;
  }
  const o = job.outputs?.[job.outputs.length - 1];
  const base = `/files/${job.id}/output/`;
  const items = plan ? [plan.letters ? `${plan.letters} letters (${plan.effect === "bounce" ? "bouncing" : "as characters"})` : "", ...(plan.objects ?? []), plan.camera && plan.camera.move !== "none" ? `camera: ${plan.camera.move}` : "", ...(plan.overlays ?? []).map((x) => x.type)].filter(Boolean) : [];
  $app.innerHTML = `<h1>${esc(job.title ?? "Your animation")}</h1><p class="lead">Your animation is ready (${fmtTime(o?.seconds ?? 0)}).</p>
    ${o ? `<video controls src="${base}${esc(o.video)}" poster="${base}${esc(o.thumbnail)}"></video>` : ""}
    ${plan?.summary ? `<div class="card" style="margin-top:18px"><h2>What was done</h2><p>${esc(plan.summary)}</p>${items.length ? `<p class="muted">${items.map(esc).join(" · ")}</p>` : ""}${plan.limits ? `<p class="hint"><b>Please note:</b> ${esc(plan.limits)}</p>` : ""}</div>` : ""}
    <div class="actions" style="margin-top:18px">${o ? `<a class="btn" href="${base}${esc(o.video)}" download>Download video</a>` : ""}
      <button class="btn ghost" id="folder">Open folder</button>${editorButton()}<button class="btn ghost" id="redo">Try different instructions</button>
      <button class="btn ghost" id="anew">Make another video</button><button class="btn ghost" id="del">Delete</button></div>${showRedo ? redoForm : ""}`;
  document.getElementById("folder").onclick = () => api(`/api/jobs/${job.id}/open`, {}).catch((e) => toast(e.message));
  wireEditor(job);
  document.getElementById("redo").onclick = () => { showRedo = true; renderKey = ""; pollJob(); };
  document.getElementById("anew").onclick = () => showForm();
  document.getElementById("del").onclick = () => delJob(job.id);
  if (showRedo) wire();
}

// "Edit on timeline": the finished video as an xFlow project (scenes, voice, music, captions on separate lanes)
const editorButton = () => (state.editor ? `<button class="btn ghost" id="timeline">Edit on timeline</button>` : `<button class="btn ghost" id="timeline" data-missing="1">Edit on timeline</button>`);
function wireEditor(job) {
  const b = document.getElementById("timeline");
  if (!b) return;
  if (b.dataset.missing) { b.onclick = () => toast("The xFlow timeline editor is not installed on this PC. Run Install.bat again to add it."); return; }
  b.onclick = async () => {
    try {
      b.disabled = true;
      b.textContent = "Opening the editor…";
      await api(`/api/jobs/${job.id}/editor`, {});
      toast("Preparing the timeline. The editor window opens in a minute or two.");
      refreshStatus();
      setTimeout(() => { b.disabled = false; b.textContent = "Edit on timeline"; }, 8000);
    } catch (e) { b.disabled = false; b.textContent = "Edit on timeline"; toast(e.message); }
  };
}

// ---------------------------------------------------------------- job screen
async function openJob(id) {
  current = id;
  renderKey = "";
  showReviewInDone = false;
  showRedo = false;
  location.hash = id;
  renderSide();
  await pollJob();
}

async function pollJob() {
  clearTimeout(timer);
  if (!current) return;
  let job;
  try {
    job = await api(`/api/jobs/${current}`);
  } catch (e) {
    toast(e.message);
    return showHome();
  }
  const key = `${job.status}|${job.previewAt}|${(job.outputs ?? []).length}|${showReviewInDone}|${showRedo}`;
  if (key !== renderKey) {
    renderKey = key;
    renderJob(job);
  } else {
    updateProgress(job);
    room?.sync(job);
  }
  if (["writing", "previewing", "building"].includes(job.status)) timer = setTimeout(pollJob, 1200);
}

const STEPS = ["Script", "Storyboard", "Your review", "Making the video", "Done"];
const stepIndex = { writing: 0, previewing: 1, review: 2, building: 3, done: 4, error: 2 };
const stepper = (s) => `<div class="steps">${STEPS.map((n, i) => `<div class="step ${i === stepIndex[s] ? "on" : i < stepIndex[s] ? "done" : ""}">${i + 1}. ${n}</div>`).join("")}</div>`;

function updateProgress(job) {
  const m = document.getElementById("pmsg");
  const b = document.getElementById("pbar");
  if (m && job.progress) m.textContent = job.progress.msg;
  if (b && job.progress) b.style.width = `${Math.round(Math.max(0.03, job.progress.pct ?? 0) * 100)}%`;
}

/** The live edit room (monitor, activity, multi-cursor timeline) plus the real progress line underneath. */
function showWorking(job, stepperHtml, note) {
  const strip = `<div class="card" style="margin-top:12px;padding:12px 16px"><p id="pmsg" style="margin:0">${esc(job.progress?.msg ?? "")}</p><div class="bar" style="max-width:none;margin-top:10px"><div id="pbar"></div></div><p class="hint" style="margin:8px 0 0">${esc(note)}</p></div>`;
  if (room && room.jobId === job.id && document.getElementById("room")) {
    document.getElementById("stepper-slot").innerHTML = stepperHtml;
  } else {
    leaveRoom();
    $app.innerHTML = `<div id="stepper-slot">${stepperHtml}</div><div class="room" id="room"></div>${strip}`;
    room = new EditRoom(document.getElementById("room"), job);
  }
  room.sync(job);
  updateProgress(job);
}

function renderJob(job) {
  setCrumb(job.title ?? "");
  if (!["writing", "previewing", "building"].includes(job.status)) leaveRoom();
  if (job.kind === "animate") return renderAnimateJob(job);
  const title = esc(job.title ?? "Your video");
  if (["writing", "previewing", "building"].includes(job.status)) {
    const what = { writing: "Claude is writing your script. This usually takes less than a minute.", previewing: "Drawing your scenes. The first time on a PC can take a minute.", building: "Recording the voice, mixing the music, rendering. This takes about 1 to 3 minutes." }[job.status];
    showWorking(job, stepper(job.status), what);
    return;
  }
  if (job.status === "error") {
    $app.innerHTML = `${stepper("error")}<div class="card"><h2>Something went wrong</h2><p class="err">${esc(job.error)}</p>
      <div class="actions">${job.script ? `<button class="btn" id="retry">Back to my storyboard</button>` : ""}<button class="btn ghost" id="again">Start a new video</button><button class="btn ghost" id="del">Delete this one</button></div></div>`;
    const r = document.getElementById("retry");
    if (r) r.onclick = () => { showReviewInDone = true; api(`/api/jobs/${current}`).then((j) => { j.status = "review"; renderReview(j); }); };
    document.getElementById("again").onclick = showForm;
    document.getElementById("del").onclick = () => delJob(job.id);
    return;
  }
  if (job.status === "done" && !showReviewInDone) {
    const o = job.outputs[job.outputs.length - 1];
    const base = `/files/${job.id}/output/`;
    $app.innerHTML = `${stepper("done")}<h1>${title}</h1><p class="lead">Your video is ready (${fmtTime(o.seconds)}).</p>
      <video controls src="${base}${esc(o.video)}" poster="${base}${esc(o.thumbnail)}"></video>
      <div class="actions" style="margin-top:18px"><a class="btn" href="${base}${esc(o.video)}" download>Download video</a>
      <button class="btn ghost" id="folder">Open folder</button>${editorButton()}<a class="btn ghost" href="${base}${esc(o.srt)}" download>Subtitles (.srt)</a>
      <button class="btn ghost" id="edit">Change something</button><button class="btn ghost" id="new">Make another video</button></div>`;
    document.getElementById("folder").onclick = () => api(`/api/jobs/${job.id}/open`, {}).catch((e) => toast(e.message));
    wireEditor(job);
    document.getElementById("edit").onclick = () => { showReviewInDone = true; renderKey = ""; pollJob(); };
    document.getElementById("new").onclick = showForm;
    return;
  }
  renderReview(job);
}

function renderReview(job) {
  const script = job.script;
  if (!script) return;
  const portrait = script.format === "9:16";
  const stamp = job.previewAt ?? 0;
  $app.innerHTML = `${stepper("review")}<h1>${esc(script.title)}</h1>
    <p class="lead">Here is your storyboard: ${script.scenes.length} scenes, about ${fmtTime(job.seconds ?? 0)}. Read the narration, fix any words you want, then make the video.</p>
    ${(job.warnings ?? []).length ? `<div class="banner">${job.warnings.map(esc).join("<br>")}</div>` : ""}
    <div class="scenes">${script.scenes.map((s, i) => {
      const id = s.id ?? `s${i + 1}`;
      return `<div class="scene ${portrait ? "portrait" : ""}"><img src="/files/${job.id}/work/preview/${id}.png?t=${stamp}" alt=""><div class="b"><div class="k">${i + 1} · ${esc(s.type)}</div>
        <textarea data-id="${esc(id)}" placeholder="(no narration)">${esc(s.narration ?? "")}</textarea></div></div>`;
    }).join("")}</div>
    <div class="card" style="margin-top:24px"><h2>Want something changed?</h2><p class="hint">Say it in plain words, for example "make it shorter", "add a scene about pricing", "sound more playful".</p>
      <textarea id="change" style="min-height:70px"></textarea><div class="actions"><button class="btn ghost" id="revise">Update the storyboard</button></div></div>
    <div class="actions"><button class="btn" id="make">${job.status === "done" ? "Make the video again" : "Looks good — make the video"}</button>
      ${job.status === "done" ? `<button class="btn ghost" id="back">Back to my video</button>` : ""}<button class="btn ghost" id="del">Delete</button></div>
    <p class="muted">Making the video takes about 1 to 3 minutes.</p>`;

  const saves = new Map();
  document.querySelectorAll(".scene textarea").forEach((ta) => {
    ta.onchange = async () => {
      try { await api(`/api/jobs/${job.id}/scene`, { sceneId: ta.dataset.id, narration: ta.value }); toast("Saved"); } catch (e) { toast(e.message); }
    };
  });
  document.getElementById("revise").onclick = async () => {
    const change = document.getElementById("change").value.trim();
    if (!change) return toast("Write what you want changed first.");
    try { await api(`/api/jobs/${job.id}/revise`, { change }); showReviewInDone = false; renderKey = ""; pollJob(); } catch (e) { toast(e.message); }
  };
  document.getElementById("make").onclick = async () => {
    try { await api(`/api/jobs/${job.id}/build`, {}); showReviewInDone = false; renderKey = ""; pollJob(); } catch (e) { toast(e.message); }
  };
  const back = document.getElementById("back");
  if (back) back.onclick = () => { showReviewInDone = false; renderKey = ""; pollJob(); };
  document.getElementById("del").onclick = () => delJob(job.id);
}

async function delJob(id) {
  if (!confirm("Delete this video and all its files? This cannot be undone.")) return;
  try { await api(`/api/jobs/${id}/delete`, {}); toast("Deleted"); showHome(); } catch (e) { toast(e.message); }
}

document.getElementById("side-new").onclick = () => showForm();
document.getElementById("home-link").onclick = (e) => (e.preventDefault(), showHome());
setInterval(() => refreshStatus(), 4000);
refreshStatus().then(() => (location.hash.length > 1 ? openJob(location.hash.slice(1)) : showHome()));
