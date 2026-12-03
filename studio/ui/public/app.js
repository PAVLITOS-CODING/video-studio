// Video Studio front-end: plain JS, no build step.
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
}

async function showHome() {
  current = null;
  clearTimeout(timer);
  location.hash = "";
  await refreshStatus();
  const missing = state.checks.filter((c) => !c.ok);
  $app.innerHTML = `
    ${missing.length ? `<div class="banner bad"><b>Setup needed on this PC:</b><br>${missing.map((c) => `• ${esc(c.label)}: ${esc(c.fix)}`).join("<br>")}</div>` : ""}
    <h1>What video do you want to make?</h1>
    <p class="lead">Describe it in your own words. We write the script, record the voice, add music and captions, and hand you a finished video.</p>
    <div class="actions"><button class="btn" id="new">＋ Make a new video</button><button class="btn ghost" id="animate">✨ Animate a photo</button></div>
    ${state.jobs.length ? `<h2 style="margin-top:44px">Your videos</h2><div class="jobs">${state.jobs.map((j) => jobCard(j)).join("")}</div>` : ""}`;
  document.getElementById("new").onclick = showForm;
  document.getElementById("animate").onclick = showAnimateForm;
  document.querySelectorAll(".job").forEach((el) => (el.onclick = () => openJob(el.dataset.id)));
}

function jobCard(j) {
  const label = { writing: "Writing…", previewing: "Drawing…", review: "Ready to review", building: "Making video…", done: "Finished", error: "Problem" }[j.status] ?? j.status;
  // (animation jobs use the same cards)
  return `<div class="job" data-id="${esc(j.id)}"><div class="im">${j.thumb ? `<img src="/files/${esc(j.id)}/output/${esc(j.thumb)}">` : label}</div><div class="tx">${esc(j.title)}<small>${label}</small></div></div>`;
}

// ---------------------------------------------------------------- new video form
const form = { kind: "explainer", length: 60, theme: "warm-light", voice: "af_heart", files: [] };

function showForm() {
  current = null;
  clearTimeout(timer);
  const voiceOpts = Object.entries(state.voices).map(([k, v]) => `<option value="${k}" ${k === form.voice ? "selected" : ""}>${esc(v)}</option>`).join("");
  $app.innerHTML = `
    <h1>New video</h1>
    <p class="lead">Answer a few questions. You can change everything before the video is made.</p>

    <div class="card"><h2><span class="num">1</span>What is your video about?</h2>
      <p class="hint">Write it like you would explain it to a friend. Include the main points you want people to remember.</p>
      <textarea id="about" placeholder="Example: We sell fresh roasted coffee by subscription. I want a video that explains how it works: pick a roast, choose a schedule, and the coffee arrives at your door. Free shipping over $30."></textarea>
      <div class="row"><div><label>Who will watch it? <span class="muted">(optional)</span></label><input type="text" id="audience" placeholder="Example: busy people who love coffee"></div>
      <div><label>What should viewers do afterwards? <span class="muted">(optional)</span></label><input type="text" id="goal" placeholder="Example: start a subscription"></div></div>
    </div>

    <div class="card"><h2><span class="num">2</span>What kind of video?</h2>
      <div class="choices" id="kinds">${Object.entries(KINDS).map(([k, v]) => `<div class="choice ${k === form.kind ? "on" : ""}" data-k="${k}"><b>${v.name}</b><span>${v.desc}</span></div>`).join("")}</div>
      <label>How long?</label>
      <div class="chips" id="lengths">${[[30, "30 seconds"], [60, "1 minute"], [120, "2 minutes"]].map(([n, t]) => `<div class="chip ${n === form.length ? "on" : ""}" data-n="${n}">${t}</div>`).join("")}</div>
    </div>

    <div class="card"><h2><span class="num">3</span>Look and voice</h2>
      <div class="choices" id="themes">${Object.entries(THEMES).map(([k, t]) => `<div class="choice ${k === form.theme ? "on" : ""}" data-t="${k}"><div class="swatch" style="background:${t.bg}"><i style="width:44px;background:${t.ink}"></i><i style="width:22px;background:${t.accent}"></i></div><b>${t.name}</b></div>`).join("")}</div>
      <label>Narrator voice</label><select id="voice">${voiceOpts}</select>
    </div>

    <div class="card"><h2><span class="num">4</span>Your brand <span class="muted">(optional)</span></h2>
      <div class="row"><div><label>Brand or company name</label><input type="text" id="brandName" placeholder="Example: Northwind Coffee"></div>
      <div><label>Main brand colour</label><input type="color" id="accent" value="#ff6a1f" style="height:48px;width:100%;border:1.5px solid var(--line);border-radius:12px;padding:4px"><label style="font-weight:400"><input type="checkbox" id="useAccent"> Use this colour (otherwise the look's colour is used)</label></div></div>
      <label>Logo <span class="muted">(PNG or JPG)</span></label>
      <input type="file" id="logo" accept="image/png,image/jpeg,image/webp">
    </div>

    <div class="card"><h2><span class="num">5</span>Your pictures <span class="muted">(optional)</span></h2>
      <p class="hint">Screenshots of your product or website. They appear in the video. No pictures? That is fine, the video will use text and graphics.</p>
      <div class="drop" id="drop">Click to choose pictures, or drag them here<input type="file" id="pics" accept="image/png,image/jpeg,image/webp" multiple hidden></div>
      <div class="thumbs" id="thumbs"></div>
    </div>

    <div class="card"><h2><span class="num">6</span>Anything else? <span class="muted">(optional)</span></h2>
      <textarea id="notes" style="min-height:70px" placeholder="Example: friendly tone, mention the 30-day guarantee, don't mention competitors"></textarea>
    </div>

    <div class="actions"><button class="btn" id="go">Create my video</button><button class="btn ghost" id="cancel">Cancel</button></div>
    <p class="muted">Creating the script and storyboard takes about a minute. Nothing is rendered until you approve it.</p>`;

  const pick = (sel, attr, key, cast = (x) => x) =>
    document.querySelectorAll(`${sel} > *`).forEach((el) => (el.onclick = () => {
      form[key] = cast(el.dataset[attr]);
      document.querySelectorAll(`${sel} > *`).forEach((x) => x.classList.toggle("on", x === el));
    }));
  pick("#kinds", "k", "kind");
  pick("#lengths", "n", "length", Number);
  pick("#themes", "t", "theme");
  document.getElementById("voice").onchange = (e) => (form.voice = e.target.value);

  const drop = document.getElementById("drop");
  const pics = document.getElementById("pics");
  drop.onclick = () => pics.click();
  drop.ondragover = (e) => (e.preventDefault(), drop.classList.add("over"));
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => (e.preventDefault(), drop.classList.remove("over"), addPics(e.dataTransfer.files));
  pics.onchange = () => addPics(pics.files);
  form.files = [];
  document.getElementById("cancel").onclick = showHome;
  document.getElementById("go").onclick = submitForm;
}

const readB64 = (file) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(",")[1]);
  r.onerror = rej;
  r.readAsDataURL(file);
});

async function addPics(list) {
  for (const f of list) {
    if (!/^image\//.test(f.type)) continue;
    if (f.size > 25 * 1024 * 1024) return toast(`${f.name} is too big (max 25 MB).`);
    form.files.push({ name: f.name, role: "screenshot", data: await readB64(f), url: URL.createObjectURL(f) });
  }
  const t = document.getElementById("thumbs");
  t.innerHTML = form.files.map((f, i) => `<div class="t"><img src="${f.url}"><button data-i="${i}" title="Remove">×</button></div>`).join("");
  t.querySelectorAll("button").forEach((b) => (b.onclick = () => (form.files.splice(Number(b.dataset.i), 1), addPics([]))));
}

async function submitForm() {
  const v = (id) => document.getElementById(id).value.trim();
  if (v("about").length < 8) return toast("Please describe what the video is about first.");
  const btn = document.getElementById("go");
  btn.disabled = true;
  btn.textContent = "Uploading…";
  try {
    const files = form.files.map(({ name, role, data }) => ({ name, role, data }));
    const logo = document.getElementById("logo").files[0];
    if (logo) files.push({ name: logo.name, role: "logo", data: await readB64(logo) });
    const r = await api("/api/jobs", {
      about: v("about"), audience: v("audience"), goal: v("goal"), notes: v("notes"),
      kind: form.kind, format: KINDS[form.kind].format, length: form.length, theme: form.theme, voice: form.voice,
      brandName: v("brandName"), accent: document.getElementById("useAccent").checked ? document.getElementById("accent").value : "", files,
    });
    openJob(r.id);
  } catch (e) {
    toast(e.message);
    btn.disabled = false;
    btn.textContent = "Create my video";
  }
}

// ---------------------------------------------------------------- animate a photo
const anim = { photo: null, format: "9:16", seconds: 10 };
const ANIM_EXAMPLES = [
  "Make the letters of the logo come alive, like cartoon characters",
  "Add falling snow and sparkles, with a slow zoom in",
  "Make the lamps swing gently and add a light sweep",
  "Give the objects faces and arms and let them dance",
];

function showAnimateForm(prefill) {
  current = null;
  clearTimeout(timer);
  location.hash = "";
  anim.photo = prefill?.photo ?? null;
  $app.innerHTML = `
    <h1>Animate a photo</h1>
    <p class="lead">Choose a photo and say in your own words what should happen. The things that move are cut out of your photo, so the result looks like your photo, not like AI.</p>

    <div class="card"><h2><span class="num">1</span>Your photo</h2>
      <div class="drop" id="adrop">Click to choose a photo, or drag it here<input type="file" id="apic" accept="image/png,image/jpeg,image/webp" hidden></div>
      <div class="thumbs" id="athumb"></div>
    </div>

    <div class="card"><h2><span class="num">2</span>What should happen?</h2>
      <p class="hint">Write it freely, in any language. For example which letters or objects should move, and how.</p>
      <textarea id="aprompt" placeholder="Example: make the letters of the logo come alive, like little characters"></textarea>
      <div class="chips" id="aex">${ANIM_EXAMPLES.map((x, i) => `<div class="chip" data-i="${i}">${esc(x)}</div>`).join("")}</div>
    </div>

    <div class="card"><h2><span class="num">3</span>Shape and length</h2>
      <div class="chips" id="afmt">${[["9:16", "Vertical (Reels, TikTok)"], ["16:9", "Widescreen"], ["1:1", "Square"]].map(([k, n]) => `<div class="chip ${k === anim.format ? "on" : ""}" data-k="${k}">${n}</div>`).join("")}</div>
      <label>How long?</label>
      <div class="chips" id="asec">${[8, 10, 14].map((n) => `<div class="chip ${n === anim.seconds ? "on" : ""}" data-n="${n}">${n} seconds</div>`).join("")}</div>
    </div>

    <div class="actions"><button class="btn" id="ago">Animate my photo</button><button class="btn ghost" id="acancel">Cancel</button></div>
    <p class="muted">It takes about 3 to 6 minutes on a normal PC (no graphics card needed). The photo is moved, bent and decorated, but nothing new is invented: it cannot make a person change pose or add objects that are not in the photo.</p>`;

  const prompt = document.getElementById("aprompt");
  if (prefill?.prompt) prompt.value = prefill.prompt;
  document.querySelectorAll("#aex .chip").forEach((c) => (c.onclick = () => (prompt.value = ANIM_EXAMPLES[Number(c.dataset.i)])));
  const pickOne = (sel, attr, key, cast = (x) => x) =>
    document.querySelectorAll(`${sel} > *`).forEach((el) => (el.onclick = () => {
      anim[key] = cast(el.dataset[attr]);
      document.querySelectorAll(`${sel} > *`).forEach((x) => x.classList.toggle("on", x === el));
    }));
  pickOne("#afmt", "k", "format");
  pickOne("#asec", "n", "seconds", Number);

  const drop = document.getElementById("adrop");
  const input = document.getElementById("apic");
  const showThumb = () => {
    document.getElementById("athumb").innerHTML = anim.photo ? `<div class="t"><img src="${anim.photo.url}"><button title="Remove">×</button></div>` : "";
    const x = document.querySelector("#athumb button");
    if (x) x.onclick = () => ((anim.photo = null), showThumb());
  };
  const take = async (list) => {
    const f = [...list].find((x) => /^image\//.test(x.type));
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) return toast(`${f.name} is too big (max 25 MB).`);
    anim.photo = { name: f.name, data: await readB64(f), url: URL.createObjectURL(f) };
    showThumb();
  };
  drop.onclick = () => input.click();
  drop.ondragover = (e) => (e.preventDefault(), drop.classList.add("over"));
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => (e.preventDefault(), drop.classList.remove("over"), take(e.dataTransfer.files));
  input.onchange = () => take(input.files);
  showThumb();
  document.getElementById("acancel").onclick = showHome;
  document.getElementById("ago").onclick = async () => {
    if (!anim.photo) return toast("Please choose a photo first.");
    const btn = document.getElementById("ago");
    btn.disabled = true;
    btn.textContent = "Uploading…";
    try {
      const r = await api("/api/animate", { name: anim.photo.name, data: anim.photo.data, prompt: prompt.value.trim(), format: anim.format, seconds: anim.seconds });
      openJob(r.id);
    } catch (e) {
      toast(e.message);
      btn.disabled = false;
      btn.textContent = "Animate my photo";
    }
  };
}

let showRedo = false;

function renderAnimateJob(job) {
  const a = job.animate ?? {};
  const plan = job.plan;
  if (job.status === "building") {
    $app.innerHTML = `<div class="card working"><div class="spinner"></div><h2>Animating your photo…</h2>
      <p class="muted">Claude plans the motion first, then everything is cut out and animated on your PC. About 3 to 6 minutes.</p>
      <p id="pmsg">${esc(job.progress?.msg ?? "")}</p><div class="bar"><div id="pbar"></div></div></div>`;
    updateProgress(job);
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
    document.getElementById("anew").onclick = () => showAnimateForm();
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
      <button class="btn ghost" id="anew">Animate another photo</button><button class="btn ghost" id="del">Delete</button></div>${showRedo ? redoForm : ""}`;
  document.getElementById("folder").onclick = () => api(`/api/jobs/${job.id}/open`, {}).catch((e) => toast(e.message));
  wireEditor(job);
  document.getElementById("redo").onclick = () => { showRedo = true; renderKey = ""; pollJob(); };
  document.getElementById("anew").onclick = () => showAnimateForm();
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
  } else updateProgress(job);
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

function renderJob(job) {
  if (job.kind === "animate") return renderAnimateJob(job);
  const title = esc(job.title ?? "Your video");
  if (["writing", "previewing", "building"].includes(job.status)) {
    const what = { writing: ["Claude is writing your script…", "This usually takes less than a minute."], previewing: ["Drawing your scenes…", "The first time on a PC can take a minute."], building: ["Making your video…", "Recording the voice, mixing the music, rendering. This takes about 1 to 3 minutes."] }[job.status];
    $app.innerHTML = `${stepper(job.status)}<div class="card working"><div class="spinner"></div><h2>${what[0]}</h2><p class="muted">${what[1]}</p><p id="pmsg">${esc(job.progress?.msg ?? "")}</p><div class="bar"><div id="pbar"></div></div></div>`;
    updateProgress(job);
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

document.getElementById("home-link").onclick = (e) => (e.preventDefault(), showHome());
setInterval(() => refreshStatus(), 4000);
refreshStatus().then(() => (location.hash.length > 1 ? openJob(location.hash.slice(1)) : showHome()));
