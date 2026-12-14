// xFlow Studio front-end: plain JS, no build step.
import { EditRoom } from "./editroom.js";
import { showGen, leaveGen, GEN_NAV, genIcon } from "./gen.js";
import { motionDefaults, motionPanel, wireMotionPanel, motionBody, renderMotionJob, showBatch, batchList } from "./motion.js";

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

// line icons (24px grid, drawn with the current text colour)
const ICON = {
  cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  sparkle: '<path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  folder: '<path d="M3 7.5A2.5 2.5 0 015.5 5H9l2 2.2h7.5A2.5 2.5 0 0121 9.7v7.8a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 17.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  clip: '<path d="M20.5 11.5l-8.2 8.2a4.6 4.6 0 01-6.5-6.5l8.6-8.6a3 3 0 014.3 4.3l-8.6 8.6a1.5 1.5 0 01-2.2-2.2l7.9-7.9"/>',
  sliders: '<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.4"/><circle cx="9" cy="17" r="2.4"/>',
  up: '<path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="3.5"/><path d="M8 4v16M16 4v16M3 9h5M16 9h5M3 15h5M16 15h5"/>',
  doc: '<path d="M7 3h7l5 5v11a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  play: '<path d="M8 5.5v13l11-6.5z"/>',
  timeline: '<path d="M4 7h16M4 12h9M4 17h13"/><circle cx="17" cy="12" r="2"/>',
  edit: '<path d="M4 20h4L19 9a2.5 2.5 0 00-3.5-3.5L4 16z"/>',
  trash: '<path d="M5 7h14M10 11v6M14 11v6M6.5 7l1 12h9l1-12M9.5 7V4.5h5V7"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
  home: '<path d="M4 11l8-7 8 7v8a1.5 1.5 0 01-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 014 19z"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  chev: '<path d="M7 10l5 5 5-5"/>',
};
const ico = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg>`;

const toTop = () => document.querySelector(".wrap")?.scrollTo(0, 0);
let state = { checks: [], voices: {}, jobs: [], busy: null, online: null };
/** Story videos need the Remotion engine: off on the online studio until the studio's own engine replaces it. */
const storyAllowed = () => !state.online || state.online.story;
let timer = null;
let current = null; // job id on screen
let page = "create"; // create | projects | job
let renderKey = "";
let showReviewInDone = false;
let room = null; // the live edit room, kept while a video is being made

function leaveRoom() {
  room?.destroy();
  room = null;
}
const setCrumb = (t) => (document.getElementById("crumb").innerHTML = t ? `<span>${esc(t)}</span>` : "");
const dotOf = (st) => (["writing", "previewing", "building", "motion-working"].includes(st) ? "live" : st === "done" ? "done" : st === "review" ? "review" : st === "error" ? "error" : "");
function renderSide() {
  const nav = document.getElementById("side-nav");
  const recents = state.jobs.slice(0, 5).map((j) => `<a class="rj ${dotOf(j.status)} ${page === "job" && j.id === current ? "on" : ""}" data-id="${esc(j.id)}" title="${esc(j.title)}"><span>${esc((j.title || "?").trim().charAt(0).toUpperCase())}</span></a>`).join("");
  const online = state.online; // null on the desktop; { email, admin, story } on the online studio
  const genNav = !online || online.admin ? GEN_NAV : [];
  nav.innerHTML = `
    ${genNav.map(([id, icon, label]) => `<a class="ni ${page === "gen:" + id || (id === "creations" && page === "gen:creation") ? "on" : ""}" data-gen="${id}" title="${esc(label)}">${genIcon(icon, 21)}<em>${esc(label)}</em></a>`).join("")}
    <div class="sep"></div>
    <a class="ni ${page === "create" ? "on" : ""}" data-go="create" title="Make a new video">${ico("sparkle", 22)}<em>${online && !online.story ? "New video" : "Story video"}</em></a>
    <a class="ni ${page === "projects" ? "on" : ""}" data-go="projects" title="My videos">${ico("folder", 22)}<em>Projects</em></a>
    ${recents ? `<div class="sep"></div><div class="recents">${recents}</div>` : ""}`;
  nav.querySelectorAll("[data-go]").forEach((el) => (el.onclick = () => (el.dataset.go === "create" ? showForm() : showProjects())));
  nav.querySelectorAll(".rj").forEach((el) => (el.onclick = () => openJob(el.dataset.id)));
  nav.querySelectorAll("[data-gen]").forEach((el) => (el.onclick = () => openGen(el.dataset.gen)));
  const ok = state.checks.filter((c) => c.ok).length;
  const engine = ok === state.checks.length;
  document.getElementById("side-foot").innerHTML = `<span class="sd ${engine ? "ok" : "no"}" title="${engine ? "Video engine ready" : `Engine needs setup (${state.checks.length - ok})`}"></span><span class="sd ${state.editor ? "ok" : "no"}" title="${state.editor ? "xFlow timeline editor installed" : "xFlow timeline editor not installed"}"></span>${online ? `<span class="who" title="Signed in as ${esc(online.email)}">${esc(online.email.split("@")[0])}</span>` : ""}`;
}

const THEMES = {
  "warm-light": { name: "Warm and friendly", bg: "linear-gradient(135deg,#fff8f1,#ffedd9)", ink: "#1c1538", accent: "#ff6a1f" },
  night: { name: "Dark and techy", bg: "linear-gradient(135deg,#0b0620,#1a0f45)", ink: "#f6f3ff", accent: "#ff8c4a" },
  "clean-blue": { name: "Clean and corporate", bg: "linear-gradient(135deg,#f5f9fd,#e4eef9)", ink: "#0f2540", accent: "#2563eb" },
  tsavalos: { name: "Burgundy and gold (Greek-ready)", bg: "linear-gradient(135deg,#35171a,#5a2524)", ink: "#fbf1da", accent: "#d9ae4b" },
};

async function refreshStatus() {
  try {
    state = await api("/api/status");
  } catch {}
  $busy.hidden = !state.busy;
  renderSide();
}

// ---------------------------------------------------------------- projects
const STATUS_LABEL = { "motion-working": "Working…", "motion-stopped": "Stopped",  writing: "Writing…", previewing: "Drawing…", review: "Ready to review", building: "Making video…", done: "Finished", error: "Problem" };
function jobCard(j) {
  const label = STATUS_LABEL[j.status] ?? j.status;
  return `<div class="job" data-id="${esc(j.id)}"><div class="im">${j.thumb ? `<img src="/files/${esc(j.id)}/output/${esc(j.thumb)}">` : `<span>${ico("film", 28)}</span>`}<b class="st ${dotOf(j.status)}">${label}</b></div><div class="tx">${esc(j.title)}</div></div>`;
}
const wireCards = () => document.querySelectorAll(".job").forEach((el) => (el.onclick = () => openJob(el.dataset.id)));

/** The AI studio (generative clips): its pages live in gen.js. */
function openGen(section = "home", arg = null) {
  leaveRoom();
  leaveGen();
  clearTimeout(timer);
  current = null;
  page = `gen:${section}`;
  toTop();
  history.replaceState(null, "", `#ai/${section}${arg ? `/${arg}` : ""}`);
  renderSide();
  showGen(section, arg, { setCrumb, onNav: openGen });
}

async function showProjects() {
  leaveRoom();
  leaveGen();
  current = null;
  page = "projects";
  toTop();
  clearTimeout(timer);
  location.hash = "";
  await refreshStatus();
  setCrumb("Projects");
  $app.innerHTML = `
    <div class="pagehead"><div><h1>Projects</h1><p class="lead">Everything you have made with xFlow.</p></div><button class="btn" id="new">${ico("plus", 18)} New video</button></div>
    ${state.jobs.length ? `<div class="jobs">${state.jobs.map(jobCard).join("")}</div>` : `<div class="empty"><div class="orb small"><i></i></div><h2>No projects yet</h2><p>Press “New video” and drop in a few photos.</p></div>`}`;
  document.getElementById("new").onclick = showForm;
  wireCards();
  const batches = await batchList(api);
  if (batches.length) {
    $app.insertAdjacentHTML("beforeend", `<div class="pagehead" style="margin-top:28px"><h2>Reference batches</h2></div><div class="jobs">${batches.map((b) => `<div class="job batch" data-batch="${esc(b.id)}"><div class="im"><span>${ico("film", 28)}</span><b class="st ${b.running ? "live" : b.status === "done" ? "done" : b.status === "review" ? "review" : b.status === "error" ? "error" : ""}">${esc(b.running ? "Working…" : b.status)}</b></div><div class="tx">${b.items} reference${b.items === 1 ? "" : "s"} · ${esc(b.mode)} · ${new Date(b.createdAt).toLocaleDateString()}</div></div>`).join("")}</div>`);
    document.querySelectorAll("[data-batch]").forEach((el) => (el.onclick = () => openBatch(el.dataset.batch)));
  }
}

function openBatch(id) {
  leaveRoom();
  leaveGen();
  clearTimeout(timer);
  current = null;
  page = "batch";
  toTop();
  location.hash = `batch/${id}`;
  renderSide();
  showBatch(id, { $app, api, toast, ico, setCrumb, openJob });
}

// ---------------------------------------------------------------- create: one prompt box for every new video
// The person drops any number of photos, videos and music; each file is sent to the server as soon as it is chosen
// (streamed, so large videos are fine) into a "draft" job. The send button then sends the wishes and starts the script.
const form = { kind: "story", motion: { ...motionDefaults }, length: 0, format: "auto", theme: "night", voice: "af_heart", draft: null, items: [], uploading: false, animate: false };
const FORMAT_CHOICES = [["auto", "Automatic"], ["16:9", "Widescreen 16:9"], ["9:16", "Vertical 9:16"], ["1:1", "Square 1:1"]];
const LENGTH_CHOICES = [[0, "Automatic"], [30, "30 seconds"], [60, "1 minute"], [120, "2 minutes"]];
const IDEAS = [
  { icon: "film", title: "Promo from my photos", text: "Turn my photos and clips into a short promo with voice and music.", wish: "Make a short promo from these photos and clips, friendly tone." },
  { icon: "doc", title: "Explain my product", text: "A clear explainer that uses my screenshots and pictures.", wish: "Explain how my product works, using my pictures." },
  { icon: "cube", title: "Logo flies in (3D)", text: "The pieces of my logo come from the horizon, circle around and land together.", wish: "Open the video with my logo: its letters and shapes fly in from random points on the horizon in 3D, circling around, and land together exactly as in the logo picture." },
  { icon: "sparkle", title: "Bring my logo to life", text: "Letters and objects in a photo come alive, like cartoon characters.", wish: "Make the letters of my logo come alive like cartoon characters.", animate: true },
];
const KIND_OF = (f) => (/^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name) ? "video" : /^audio\//.test(f.type) || /\.(mp3|wav|m4a|aac|ogg)$/i.test(f.name) ? "audio" : /^image\//.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name) ? "image" : null);

async function showForm() {
  leaveRoom();
  leaveGen();
  current = null;
  page = "create";
  toTop();
  clearTimeout(timer);
  location.hash = "";
  if (form.draft) api(`/api/jobs/${form.draft}/delete`, {}).catch(() => {}); // an earlier unfinished draft
  Object.assign(form, { draft: null, items: [], uploading: false });
  await refreshStatus();
  setCrumb("");
  const missing = state.checks.filter((c) => !c.ok);
  const voiceOpts = Object.entries(state.voices).map(([k, v]) => `<option value="${k}" ${k === form.voice ? "selected" : ""}>${esc(v)}</option>`).join("");
  const seg = (id, list, cur) => `<div class="seg" id="${id}">${list.map(([k, t]) => `<button type="button" class="sg ${String(k) === String(cur) ? "on" : ""}" data-k="${k}"><span class="tick">${ico("check", 13)}</span>${t}</button>`).join("")}</div>`;
  const recent = state.jobs.slice(0, 4);
  $app.innerHTML = `
    ${missing.length ? `<div class="banner bad"><b>Setup needed on this PC:</b><br>${missing.map((c) => `• ${esc(c.label)}: ${esc(c.fix)}`).join("<br>")}</div>` : ""}
    <section class="hero">
      <div class="orb" id="orb"><i></i></div>
      <h1 class="greet"><span>Ready when you are</span>What shall we make today?</h1>
      <p class="sub">Drop in photos, videos or music, say what you want, and watch xFlow cut it together.</p>

      <div class="seg kindsel" id="kindsel">${storyAllowed() ? `<button type="button" class="sg ${form.kind === "story" ? "on" : ""}" data-k="story">Story video</button>` : ""}<button type="button" class="sg ${form.kind === "animate" ? "on" : ""}" data-k="animate">Animate a photo</button><button type="button" class="sg ${form.kind === "motion" ? "on" : ""}" data-k="motion">Motion design</button></div>
      <div class="composer" id="composer">
        <div class="comp-hint">${ico("sparkle", 14)} Any number of photos, videos and music. Drag them in or press “Add files”.</div>
        <div class="comp-in">
          <div class="tiles" id="tiles"></div>
          <textarea id="about" rows="2" placeholder="Describe your video… for example: a 30 second promo for my coffee shop, end with our opening hours"></textarea>
          <div class="comp-bar">
            <button type="button" class="pill" id="addf">${ico("clip", 16)} Add files</button>
            <button type="button" class="pill tog ${form.animate ? "on" : ""}" id="animtog" title="Letters, logos and objects in your photos move">${ico("sparkle", 16)} Animate photos</button>
            <button type="button" class="pill" id="optbtn" aria-expanded="false">${ico("sliders", 16)} Options</button>
            <span class="grow"></span>
            <button type="button" class="send" id="go" title="Create my video">${ico("up", 20)}</button>
          </div>
          <input type="file" id="pics" multiple hidden accept="image/png,image/jpeg,image/webp,video/*,audio/*,.mkv,.mov">
        </div>
      </div>

      <div id="motionslot"></div>
      <div class="drawer" id="drawer" hidden>
        <div class="dgrid">
          <div><h3>Format</h3>${seg("fmt", FORMAT_CHOICES, form.format)}</div>
          <div class="story-only"><h3>Length</h3>${seg("len", LENGTH_CHOICES, form.length)}</div>
          <div class="wide story-only"><h3>Look</h3><div class="looks" id="themes">${Object.entries(THEMES).map(([k, t]) => `<button type="button" class="look ${k === form.theme ? "on" : ""}" data-t="${k}"><div class="swatch" style="background:${t.bg}"><i style="width:44px;background:${t.ink}"></i><i style="width:22px;background:${t.accent}"></i></div><b>${t.name}</b></button>`).join("")}</div></div>
          <div class="story-only"><h3>Narrator voice</h3><select id="voice">${voiceOpts}</select></div>
          <div class="story-only"><h3>Brand name</h3><input type="text" id="brandName" placeholder="Example: Northwind Coffee"></div>
          <div class="story-only"><h3>Brand colour</h3><div class="colour"><input type="color" id="accent" value="#5ca7ca"><label><input type="checkbox" id="useAccent"> Use this colour</label></div></div>
          <div class="story-only"><h3>Who will watch it?</h3><input type="text" id="audience" placeholder="Optional"></div>
          <div class="story-only"><h3>What should viewers do?</h3><input type="text" id="goal" placeholder="Optional"></div>
          <div class="wide"><h3>Anything else?</h3><textarea id="notes" placeholder="Example: friendly tone, mention the 30-day guarantee"></textarea></div>
          <p class="hint wide story-only">To use a logo, add it as a photo and press “Logo” on its tile.</p>
        </div>
      </div>

      <div class="ideas">${IDEAS.map((d, i) => `<button type="button" class="idea" data-i="${i}"><span class="ii">${ico(d.icon, 20)}</span><b>${d.title}</b><span>${d.text}</span></button>`).join("")}</div>
    </section>
    ${recent.length ? `<section class="recent"><div class="pagehead"><h2>Recent projects</h2><a class="more" id="seeall">See all ${ico("chev", 14)}</a></div><div class="jobs">${recent.map(jobCard).join("")}</div></section>` : ""}`;

  const pick = (id, key, cast) =>
    document.querySelectorAll(`#${id} > *`).forEach((el) => (el.onclick = () => {
      form[key] = cast(el.dataset.k ?? el.dataset.t);
      document.querySelectorAll(`#${id} > *`).forEach((x) => x.classList.toggle("on", x === el));
    }));
  const about0 = document.getElementById("about");
  const KIND_TEXT = {
    story: ["Any number of photos, videos and music. Drag them in or press “Add files”.", "Describe your video… for example: a 30 second promo for my coffee shop, end with our opening hours"],
    motion: ["Motion design: drop reference .mp4 videos (many at once) and/or a song, or just describe the loop.", "Describe the UI motion loop… for example: a music app's controls morphing into each other, one accent colour"],
    animate: ["Add one photo (a sign, a logo, a shop front) and say what should move. Nothing new is invented.", "What should move… for example: the letters come alive and wave, sparkles around the logo"],
  };
  const setKind = (k) => {
    form.kind = k;
    document.querySelectorAll("#kindsel > *").forEach((x) => x.classList.toggle("on", x.dataset.k === k));
    document.querySelector(".comp-hint").lastChild.textContent = " " + KIND_TEXT[k][0];
    about0.placeholder = KIND_TEXT[k][1];
    document.getElementById("animtog").style.display = k === "story" ? "" : "none";
    document.querySelector(".ideas").style.display = k === "story" ? "" : "none";
    document.getElementById("drawer").classList.toggle("motion", k !== "story");
    const slot = document.getElementById("motionslot");
    slot.innerHTML = k === "motion" ? motionPanel(form.motion) : "";
    if (k === "motion") wireMotionPanel(form.motion);
  };
  document.querySelectorAll("#kindsel > *").forEach((el) => (el.onclick = () => setKind(el.dataset.k)));
  setKind(form.kind === "story" && !storyAllowed() ? "animate" : form.kind);
  pick("fmt", "format", String);
  pick("len", "length", Number);
  pick("themes", "theme", String);
  document.getElementById("voice").onchange = (e) => (form.voice = e.target.value);
  const about = document.getElementById("about");
  const animtog = document.getElementById("animtog");
  const setAnimate = (on) => ((form.animate = on), animtog.classList.toggle("on", on));
  animtog.onclick = () => setAnimate(!form.animate);
  document.getElementById("optbtn").onclick = (e) => {
    const d = document.getElementById("drawer");
    d.hidden = !d.hidden;
    e.currentTarget.classList.toggle("on", !d.hidden);
    e.currentTarget.setAttribute("aria-expanded", String(!d.hidden));
  };
  document.querySelectorAll(".idea").forEach((c) => (c.onclick = () => {
    const d = IDEAS[Number(c.dataset.i)];
    about.value = d.wish;
    setAnimate(Boolean(d.animate));
    about.focus();
  }));
  about.oninput = () => {
    about.style.height = "auto";
    about.style.height = `${Math.min(220, about.scrollHeight)}px`;
  };
  about.onkeydown = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submitForm();
  };

  const comp = document.getElementById("composer");
  const pics = document.getElementById("pics");
  document.getElementById("addf").onclick = () => pics.click();
  let depth = 0;
  comp.ondragenter = (e) => (e.preventDefault(), depth++, comp.classList.add("over"));
  comp.ondragover = (e) => e.preventDefault();
  comp.ondragleave = () => --depth <= 0 && ((depth = 0), comp.classList.remove("over"));
  comp.ondrop = (e) => (e.preventDefault(), (depth = 0), comp.classList.remove("over"), addFiles(e.dataTransfer.files));
  pics.onchange = () => (addFiles(pics.files), (pics.value = ""));
  document.getElementById("go").onclick = submitForm;
  const all = document.getElementById("seeall");
  if (all) all.onclick = showProjects;
  wireCards();
  renderTiles();
}

function renderTiles() {
  const box = document.getElementById("tiles");
  if (!box) return;
  box.innerHTML = form.items
    .map((it, i) => {
      const thumb = it.kind === "image" ? `<img src="${it.url}">` : it.kind === "video" ? `<video src="${it.url}#t=0.5" muted preload="metadata"></video>` : `<div class="note">♪</div>`;
      const meta = it.error ? `<span class="bad">${esc(it.error)}</span>` : it.status === "done" ? [it.kind === "image" ? "photo" : it.kind, it.server?.seconds ? fmtTime(it.server.seconds) : "", it.server?.w ? `${it.server.w}×${it.server.h}` : ""].filter(Boolean).join(" · ") : it.status === "uploading" ? `Uploading ${it.pct}%` : "Waiting…";
      return `<div class="tile ${it.error ? "failed" : ""} ${it.logo ? "islogo" : ""}" data-i="${i}">
        <div class="pic">${thumb}${it.status === "uploading" ? `<div class="up"><div style="width:${it.pct}%"></div></div>` : ""}<span class="ord">${i + 1}</span><button data-a="del" class="rmv" title="Remove">${ico("x", 12)}</button></div>
        <div class="nm" title="${esc(it.file.name)}">${esc(it.file.name)}</div><div class="meta">${meta}</div>
        <div class="tools"><button data-a="left" title="Earlier" ${i === 0 ? "disabled" : ""}>◀</button><button data-a="right" title="Later" ${i === form.items.length - 1 ? "disabled" : ""}>▶</button>${it.kind === "image" ? `<button data-a="logo" class="${it.logo ? "on" : ""}" title="Use as logo">Logo</button>` : ""}</div>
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
  if (go && !go.dataset.sending) {
    go.classList.toggle("wait", Boolean(busy));
    go.title = busy ? `Uploading… (${busy} left)` : "Create my video";
  }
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
    xhr.onerror = () => ((it.status = "failed"), (it.error = "Upload failed. Is Video Studio still running?"), resolve());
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
    // usually the studio window was closed: never leave tiles "Waiting…" forever (that also blocks the send button)
    const msg = e instanceof TypeError ? "Video Studio is not running. Start it again (Start Studio.bat), then remove this file and add it again." : e.message;
    form.items.filter((x) => x.status === "queued").forEach((x) => ((x.status = "failed"), (x.error = msg)));
    toast(msg);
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
  btn.classList.add("wait");
  try {
    if (!form.draft) form.draft = (await api("/api/drafts", {})).id;
    const id = form.draft;
    if (form.kind === "animate") {
      const photo = ready.find((x) => x.server?.kind === "image");
      if (!photo) throw new Error("Add a photo to animate first.");
      const r = await api(`/api/jobs/${id}/animate`, { prompt: v("about"), format: form.format, photo: photo.server.name });
      form.draft = null;
      form.items.forEach((x) => URL.revokeObjectURL(x.url));
      return openJob(r.id);
    }
    if (form.kind === "motion") {
      const r = await api(`/api/jobs/${id}/motion`, { ...motionBody(form.motion, v("about"), form.format), notes: v("notes") });
      form.draft = null;
      form.items.forEach((x) => URL.revokeObjectURL(x.url));
      return r.batch ? openBatch(r.batch) : openJob(r.id);
    }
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
    btn.classList.remove("wait");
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
const editorButton = () => (state.editor ? `<button class="btn ghost" id="timeline">${ico("timeline", 18)} Edit on timeline</button>` : `<button class="btn ghost" id="timeline" data-missing="1">${ico("timeline", 18)} Edit on timeline</button>`);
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
      setTimeout(() => { b.disabled = false; b.innerHTML = `${ico("timeline", 18)} Edit on timeline`; }, 8000);
    } catch (e) { b.disabled = false; b.innerHTML = `${ico("timeline", 18)} Edit on timeline`; toast(e.message); }
  };
}

// ---------------------------------------------------------------- job screen
async function openJob(id) {
  leaveGen();
  current = id;
  page = "job";
  toTop();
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
    return showForm();
  }
  const key = `${job.status}|${job.previewAt}|${(job.outputs ?? []).length}|${showReviewInDone}|${showRedo}|${job.motion?.state?.stage ?? ""}|${job.motion?.state?.updatedAt ?? ""}`;
  if (key !== renderKey) {
    renderKey = key;
    renderJob(job);
  } else {
    updateProgress(job);
    room?.sync(job);
  }
  if (["writing", "previewing", "building", "motion-working"].includes(job.status)) timer = setTimeout(pollJob, 1200);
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
  if (job.kind === "motion") return renderMotionJob(job, { $app, api, toast, ico, fmtTime, showForm, delJob, rerender: () => { renderKey = ""; pollJob(); } });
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
    $app.innerHTML = `${stepper("done")}
      <div class="pagehead"><div><h1>${title}</h1><p class="lead">Your video is ready.</p></div></div>
      <div class="done-grid">
        <div class="player"><video controls src="${base}${esc(o.video)}" poster="${base}${esc(o.thumbnail)}"></video></div>
        <aside class="sidecard">
          <div class="chips-row"><span class="meta-chip">${fmtTime(o.seconds)}</span>${job.script?.format ? `<span class="meta-chip">${esc(job.script.format)}</span>` : ""}${job.script?.scenes ? `<span class="meta-chip">${job.script.scenes.length} scenes</span>` : ""}</div>
          <a class="btn big" href="${base}${esc(o.video)}" download>${ico("down", 18)} Download video</a>
          ${editorButton()}
          <button class="btn ghost" id="edit">${ico("edit", 18)} Change something</button>
          <button class="btn ghost" id="folder">${ico("folder", 18)} Open folder</button>
          <a class="btn ghost" href="${base}${esc(o.srt)}" download>${ico("doc", 18)} Subtitles (.srt)</a>
          <button class="btn ghost" id="new">${ico("plus", 18)} Make another video</button>
        </aside>
      </div>`;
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
  const meta = [`${script.scenes.length} scenes`, `about ${fmtTime(job.seconds ?? 0)}`, script.format].filter(Boolean);
  $app.innerHTML = `${stepper("review")}
    <div class="pagehead"><div><h1>${esc(script.title)}</h1><div class="chips-row">${meta.map((m) => `<span class="meta-chip">${esc(m)}</span>`).join("")}</div>
      <p class="lead" style="margin-top:10px">This is your storyboard. Fix any words you like, or tell xFlow what to change, then make the video.</p></div>
      <button class="btn ghost icon" id="del" title="Delete this project">${ico("trash", 18)}</button></div>
    ${(job.warnings ?? []).length ? `<div class="banner">${job.warnings.map(esc).join("<br>")}</div>` : ""}
    <div class="scenes">${script.scenes.map((s, i) => {
      const id = s.id ?? `s${i + 1}`;
      return `<div class="scene ${portrait ? "portrait" : ""}"><div class="shot"><img src="/files/${job.id}/work/preview/${id}.png?t=${stamp}" alt=""><span class="badge">${i + 1} · ${esc(s.type)}</span></div><div class="b">
        <textarea data-id="${esc(id)}" placeholder="(no narration)">${esc(s.narration ?? "")}</textarea></div></div>`;
    }).join("")}</div>
    <div class="dock">
      <div class="dock-chat"><input type="text" id="change" placeholder="Want something changed? e.g. make it shorter, add a scene about pricing, sound more playful"><button class="send small" id="revise" title="Update the storyboard">${ico("up", 18)}</button></div>
      ${job.status === "done" ? `<button class="btn ghost" id="back">Back to my video</button>` : ""}
      <button class="btn big" id="make">${ico("play", 18)} ${job.status === "done" ? "Make the video again" : "Make the video"}</button>
    </div>`;

  const saves = new Map();
  document.querySelectorAll(".scene textarea").forEach((ta) => {
    ta.onchange = async () => {
      try { await api(`/api/jobs/${job.id}/scene`, { sceneId: ta.dataset.id, narration: ta.value }); toast("Saved"); } catch (e) { toast(e.message); }
    };
  });
  document.getElementById("change").onkeydown = (e) => e.key === "Enter" && document.getElementById("revise").click();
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
  try { await api(`/api/jobs/${id}/delete`, {}); toast("Deleted"); showProjects(); } catch (e) { toast(e.message); }
}

document.getElementById("home-link").onclick = (e) => (e.preventDefault(), openGen("home"));
setInterval(() => refreshStatus(), 4000);
refreshStatus().then(() => {
  const h = location.hash.slice(1);
  if (h.startsWith("ai/")) return openGen(...h.slice(3).split("/"));
  if (h.startsWith("batch/")) return openBatch(h.slice(6));
  return h ? openJob(h) : openGen("home");
});
