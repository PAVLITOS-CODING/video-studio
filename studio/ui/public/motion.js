// Motion design pages (studio/MOTION.md): the options in the create form, a motion job (plan on the beat grid,
// beat stills, the finished loop) and a batch of reference videos. Plain JS, no build step.

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const seg = (id, list, cur) => `<div class="seg" id="${id}">${list.map(([k, t]) => `<button type="button" class="sg ${String(k) === String(cur) ? "on" : ""}" data-k="${esc(k)}">${esc(t)}</button>`).join("")}</div>`;

// ---------------------------------------------------------------- the create form
export const motionDefaults = { states: "", colour: "mono", accent: "#ff5a36", mood: "bright", mode: "each", parallel: 1, autoApprove: false };

export function motionPanel(m) {
  return `<div class="card motion-panel" id="motionpanel">
    <div class="dgrid">
      <div class="wide"><h3>States the shape becomes (optional)</h3><input type="text" id="m-states" value="${esc(m.states)}" placeholder="Empty = automatic. Example: button, loader, check, player, slider, toggle, tabs, chart, command palette, toast"></div>
      <div><h3>Colours</h3>${seg("m-colour", [["mono", "Black and white"], ["accent", "One accent colour"]], m.colour)}<div class="colour" style="margin-top:8px"><input type="color" id="m-accent" value="${esc(m.accent)}"></div></div>
      <div><h3>Song</h3><p class="hint" style="margin:0 0 8px">Add an mp3/wav above to use your own. Otherwise a royalty-free song is made on this PC:</p>${seg("m-mood", [["bright", "Bright"], ["calm", "Calm"], ["dark", "Dark"]], m.mood)}</div>
      <div class="wide"><h3>Reference videos</h3><p class="hint" style="margin:0 0 8px">Drop any number of .mp4 files in the box above. Each is measured (never copied) and you get a new, original video that moves like it.</p>
        ${seg("m-mode", [["each", "One video per reference"], ["mix", "Mix them into one"]], m.mode)}
        <div style="margin-top:8px">${seg("m-par", [[1, "One at a time"], [2, "Two at a time"]], m.parallel)}</div></div>
      <div class="wide"><label><input type="checkbox" id="m-auto" ${m.autoApprove ? "checked" : ""}> Skip my approvals (plan and beat stills) and render straight through</label></div>
    </div></div>`;
}

export function wireMotionPanel(m) {
  const pick = (id, key, cast = String) =>
    document.querySelectorAll(`#${id} > *`).forEach((el) => (el.onclick = () => {
      m[key] = cast(el.dataset.k);
      document.querySelectorAll(`#${id} > *`).forEach((x) => x.classList.toggle("on", x === el));
    }));
  pick("m-colour", "colour");
  pick("m-mood", "mood");
  pick("m-mode", "mode");
  pick("m-par", "parallel", Number);
  document.getElementById("m-states").oninput = (e) => (m.states = e.target.value);
  document.getElementById("m-accent").oninput = (e) => ((m.accent = e.target.value), (m.colour = "accent"), document.querySelectorAll("#m-colour > *").forEach((x) => x.classList.toggle("on", x.dataset.k === "accent")));
  document.getElementById("m-auto").onchange = (e) => (m.autoApprove = e.target.checked);
}

export function motionBody(m, about, format) {
  return { about, states: m.states, accent: m.colour === "accent" ? m.accent : "", mood: m.mood, mode: m.mode, parallel: m.parallel, autoApprove: m.autoApprove, format };
}

// ---------------------------------------------------------------- a motion job
const MSTEPS = ["Beat grid", "Plan", "Your OK", "Animation + stills", "Your OK", "Video"];
function mstep(job) {
  const s = job.motion?.state ?? {};
  if (job.status === "done") return 6;
  if (s.stage === "plan-review") return 2;
  if (s.stage === "stills-review") return 4;
  if (s.stage === "rendering" || (s.approvedRender && job.status === "motion-working")) return 5;
  if (s.approvedPlan) return 3;
  if (job.motion?.plan) return 1;
  return job.progress?.stage === "beats" || !job.progress ? 0 : 1;
}
const mstepper = (i) => `<div class="steps">${MSTEPS.map((n, k) => `<div class="step ${k === i ? "on" : k < i ? "done" : ""}">${k + 1}. ${n}</div>`).join("")}</div>`;

/** The plan as blocks on the beat grid, with a tick for every action. */
function planGrid(plan, tl) {
  const total = plan.bars * plan.beatsPerBar;
  const blocks = plan.states.map((s) => `<div class="mp-state" style="flex:${s.beats}"><b>${esc(s.component)}</b><span>${esc(s.content)}</span><em>${s.beats} beat${s.beats === 1 ? "" : "s"}</em></div>`).join("");
  const ticks = [];
  for (const s of plan.states) for (const a of s.actions) ticks.push(`<i class="mp-act ${Number.isInteger(s.beat + a.at) ? "" : "off"}" style="left:${((s.beat + a.at) / total) * 100}%" title="beat ${s.beat + a.at}: ${esc(a.do)}${a.sound && a.sound !== "none" ? ` (${esc(a.sound)})` : ""}"></i>`);
  const beats = Array.from({ length: total }, (_, b) => `<span class="${b % plan.beatsPerBar === 0 ? "bar" : ""}" style="left:${(b / total) * 100}%">${b % plan.beatsPerBar === 0 ? `bar ${b / plan.beatsPerBar + 1}` : ""}</span>`).join("");
  const pal = plan.palette ?? {};
  return `<div class="mp">
    <div class="mp-row">${blocks}</div>
    <div class="mp-ticks">${ticks.join("")}</div>
    <div class="mp-beats">${beats}</div>
    <div class="chips-row" style="margin-top:14px">${["canvas", "ink", "paper", "muted", "accent"].filter((k) => pal[k]).map((k) => `<span class="meta-chip"><i class="swatch-dot" style="background:${esc(pal[k])}"></i>${k} ${esc(pal[k])}</span>`).join("")}
      ${tl ? `<span class="meta-chip">${tl.bpm.toFixed(1)} BPM</span><span class="meta-chip">${tl.duration.toFixed(2)} s</span><span class="meta-chip">${tl.width}x${tl.height} · 60 fps</span>` : ""}</div>
    <table class="mp-table"><tr><th>Beat</th><th>State</th><th>What happens</th></tr>${plan.states.map((s) => `<tr><td>${s.beat}</td><td><b>${esc(s.component)}</b> <span class="muted">${esc(s.content)}</span></td><td>${s.actions.map((a) => `${s.beat + a.at}: ${esc(a.do)}${a.sound && a.sound !== "none" ? ` <span class="muted">(${esc(a.sound)})</span>` : ""}`).join(" · ")}</td></tr>`).join("")}</table>
  </div>`;
}

export function renderMotionJob(job, ctx) {
  const { $app, api, toast, ico, fmtTime, rerender, showForm, delJob, showWorking } = ctx;
  const mo = job.motion ?? {};
  const st = mo.state ?? {};
  const i = mstep(job);
  const changeBox = (ph) => `<div class="dock-chat"><input type="text" id="mchange" placeholder="${esc(ph)}"><button class="send small" id="mrevise" title="Change it">${ico("up", 18)}</button></div>`;
  const step = async (action, extra = {}) => {
    try {
      await api(`/api/jobs/${job.id}/motionstep`, { action, ...extra });
      rerender();
    } catch (e) {
      toast(e.message);
    }
  };
  const wireChange = () => {
    const b = document.getElementById("mrevise");
    if (!b) return;
    const inp = document.getElementById("mchange");
    inp.onkeydown = (e) => e.key === "Enter" && b.click();
    b.onclick = () => (inp.value.trim() ? step("change", { change: inp.value.trim() }) : toast("Write what you want changed first."));
  };
  const head = `<div class="pagehead"><div><h1>${esc(job.title || mo.plan?.title || "Motion design")}</h1>${mo.brief?.reference ? `<p class="lead">In the style of <b>${esc(mo.brief.reference.name)}</b> (measured, not copied).</p>` : ""}</div><button class="btn ghost icon" id="del" title="Delete">${ico("trash", 18)}</button></div>`;

  if (job.status === "motion-working") {
    const what = st.approvedRender ? "Rendering 4 subframes per frame for motion blur at 60 fps, then adding the music and the UI sounds on the beats. About 1 minute per 10 seconds of video on this PC." : st.approvedPlan ? "Claude writes the animation (one HTML page), then the studio checks it and draws one frame per beat. A few minutes." : "Measuring the song's beat grid, then Claude places the states on it.";
    if (showWorking) return showWorking(job, mstepper(i), what);
    $app.innerHTML = `${mstepper(i)}<div class="card"><p id="pmsg">${esc(job.progress?.msg ?? "Working")}</p><div class="bar"><div id="pbar"></div></div><p class="hint">${esc(what)}</p></div>`;
    return;
  }
  if (job.status === "error") {
    $app.innerHTML = `${mstepper(i)}${head}<div class="card"><h2>Something went wrong</h2><p class="err" style="white-space:pre-wrap">${esc(job.error ?? st.error)}</p>
      <div class="actions"><button class="btn" id="mretry">Try again</button><button class="btn ghost" id="mnew">Start a new video</button></div>${changeBox("Or describe a change, e.g. fewer states, slower camera")}</div>`;
    document.getElementById("mretry").onclick = () => step("retry");
    document.getElementById("mnew").onclick = showForm;
    document.getElementById("del").onclick = () => delJob(job.id);
    wireChange();
    return;
  }
  if (st.stage === "plan-review" && mo.plan) {
    $app.innerHTML = `${mstepper(i)}${head}
      <p class="lead">The states on the song's beat grid. Approve it and Claude writes the animation; or say what to change.</p>
      ${(st.planWarnings ?? []).length ? `<div class="banner">${st.planWarnings.map(esc).join("<br>")}</div>` : ""}
      <div class="card">${planGrid(mo.plan, mo.timeline)}</div>
      <div class="dock">${changeBox("Want a change? e.g. add a slider after the player, make the chart longer, use 16 bars")}<button class="btn big" id="mok">${ico("check", 18)} Approve the plan</button></div>`;
    document.getElementById("mok").onclick = () => step("approve");
    document.getElementById("del").onclick = () => delJob(job.id);
    wireChange();
    return;
  }
  if (st.stage === "stills-review") {
    const stamp = st.updatedAt ?? 0;
    const portrait = mo.timeline && mo.timeline.height > mo.timeline.width;
    $app.innerHTML = `${mstepper(i)}${head}
      <p class="lead">One frame per beat (just after it). Check that every beat shows something and nothing is cramped, then make the video.</p>
      <div class="chips-row" style="margin-bottom:14px"><span class="meta-chip">${st.loop?.ok ? "Loop: last frame = first frame" : "Loop not checked"}</span><span class="meta-chip">${esc(st.engine ?? "")}</span></div>
      ${(st.warnings ?? []).length ? `<div class="banner">${st.warnings.map(esc).join("<br>")}</div>` : ""}
      <div class="mstills ${portrait ? "portrait" : ""}">${(st.stills ?? []).map((s) => `<figure><img loading="lazy" src="/files/${esc(job.id)}/work/beatcheck/${esc(s.file)}?t=${stamp}"><figcaption>beat ${s.beat}${s.state ? ` · ${esc(s.state)}` : ""}</figcaption></figure>`).join("")}</div>
      <details class="card" style="margin-top:16px"><summary>The plan</summary>${mo.plan ? planGrid(mo.plan, mo.timeline) : ""}</details>
      <div class="dock">${changeBox("Want a change? e.g. bigger text in the player, slower camera on the chart")}<button class="btn big" id="mok">${ico("play", 18)} Make the video</button></div>`;
    document.getElementById("mok").onclick = () => step("approve");
    document.getElementById("del").onclick = () => delJob(job.id);
    wireChange();
    return;
  }
  if (job.status === "done" || st.stage === "done") {
    const outs = st.outputs ?? [];
    const o = outs[outs.length - 1];
    const base = `/files/${job.id}/output/`;
    $app.innerHTML = `${mstepper(6)}${head}
      <div class="done-grid">
        <div class="player">${o ? `<video controls loop autoplay muted src="${base}${esc(o.video)}" poster="${base}${esc(o.thumbnail)}"></video>` : ""}</div>
        <aside class="sidecard">
          ${o ? `<div class="chips-row"><span class="meta-chip">${fmtTime(o.seconds)}</span><span class="meta-chip">${esc(o.size)}</span><span class="meta-chip">${o.fps} fps</span><span class="meta-chip">loops</span></div>
          <a class="btn big" href="${base}${esc(o.video)}" download>${ico("down", 18)} Download video</a>` : ""}
          <button class="btn ghost" id="folder">${ico("folder", 18)} Open folder</button>
          <button class="btn ghost" id="magain">${ico("play", 18)} Render a new version</button>
          <button class="btn ghost" id="mnew">${ico("plus", 18)} Make another video</button>
          ${outs.length > 1 ? `<h3 style="margin-top:12px">Earlier versions</h3>${outs.slice(0, -1).reverse().map((x) => `<a class="muted" href="${base}${esc(x.video)}" download>${esc(x.video)}</a>`).join("<br>")}` : ""}
        </aside>
      </div>
      <div class="dock">${changeBox("Want something different? e.g. make the toggle flip on the downbeat, warmer canvas")}</div>`;
    document.getElementById("folder").onclick = () => api(`/api/jobs/${job.id}/open`, {}).catch((e) => toast(e.message));
    document.getElementById("magain").onclick = () => step("again");
    document.getElementById("mnew").onclick = showForm;
    document.getElementById("del").onclick = () => delJob(job.id);
    wireChange();
    return;
  }
  $app.innerHTML = `${mstepper(i)}${head}<div class="card"><h2>Stopped before the next step</h2><p class="hint">The studio was closed or the run was interrupted. Nothing is lost: it continues from where it was.</p><button class="btn" id="mretry">Continue</button></div>`;
  document.getElementById("mretry").onclick = () => step("retry");
  document.getElementById("del").onclick = () => delJob(job.id);
}

// ---------------------------------------------------------------- a batch of reference videos
const ITEM_LABEL = { queued: "Waiting", analyzing: "Measuring", styling: "Reading the style", working: "Working", analysed: "Measured", "review-plan": "Plan ready for your OK", "review-stills": "Stills ready for your OK", done: "Done", error: "Problem" };

export async function showBatch(id, ctx) {
  const { $app, api, toast, ico, setCrumb, openJob } = ctx;
  let timer = null;
  let last = "";
  async function tick() {
    clearTimeout(timer);
    if (!document.body.contains($app) || !location.hash.startsWith(`#batch/${id}`)) return;
    let b;
    try {
      b = await api(`/api/batches/${id}`);
    } catch (e) {
      toast(e.message);
      return;
    }
    const key = JSON.stringify(b);
    if (key !== last) {
      last = key;
      draw(b);
    }
    if (b.running || ["queued", "running"].includes(b.status)) timer = setTimeout(tick, 1500);
  }
  function draw(b) {
    setCrumb("Reference batch");
    const review = b.items.some((x) => String(x.status).startsWith("review"));
    const done = b.items.filter((x) => x.status === "done").length;
    const rows = b.items.map((it) => {
      const js = it.jobState;
      const out = js?.output;
      const pct = Math.round(Math.max(0.03, it.progress?.pct ?? 0) * 100);
      return `<div class="bitem">
        <div class="bref">${it.sha1 ? `<img src="/ref-files/${esc(it.sha1)}/contact.png">` : `<div class="bph">${ico("film", 26)}</div>`}<b>${esc(it.name)}</b><small>${esc(it.size ?? "")}${it.duration ? ` · ${it.duration.toFixed(1)} s` : ""}</small></div>
        <div class="bmid">${ico("chev", 22)}</div>
        <div class="bres">${out ? `<video src="/files/${esc(js.id)}/output/${esc(out.video)}" controls loop muted></video>` : `<div class="bph"><span class="st">${esc(ITEM_LABEL[it.status] ?? it.status)}</span>${["analyzing", "styling", "working"].includes(it.status) ? `<p class="muted">${esc(it.progress?.msg ?? "")}</p><div class="bar"><div style="width:${pct}%"></div></div>` : ""}</div>`}
          ${js?.states ? `<p class="muted small">${js.states.map(esc).join(" → ")}</p>` : ""}
          ${it.error ? `<p class="err small">${esc(it.error.split("\n")[0])}</p>` : ""}
          ${(it.abstracted ?? []).length ? `<p class="small"><b>Abstracted:</b> ${it.abstracted.map(esc).join("; ")}</p>` : ""}
          ${js ? `<button class="btn ghost small" data-job="${esc(js.id)}">Open this video</button>` : ""}</div></div>`;
    });
    $app.innerHTML = `<div class="pagehead"><div><h1>Reference batch</h1><p class="lead">${b.items.length} reference${b.items.length === 1 ? "" : "s"} · ${b.mode === "mix" ? "mixed into one video" : "one new video each"} · ${done} done${b.running ? " · working" : ""}</p>
      <p class="hint">Each result keeps the reference's structure, pacing, palette feel and motion language with original content. Nothing of the references (frames, sound, text, logos, layout) is reused.</p></div></div>
      ${b.error ? `<div class="banner bad">${esc(b.error)}</div>` : ""}
      ${review ? `<div class="banner">Some videos wait for your OK. Open one to check its plan or stills, or approve everything at once.</div>` : ""}
      <div class="actions" style="margin-bottom:16px">${review ? `<button class="btn" id="bapprove">${ico("check", 18)} Approve all and continue</button>` : ""}${!b.running && b.status !== "done" ? `<button class="btn ghost" id="bresume">Resume</button>` : ""}<a class="btn ghost" href="/api/batches/${esc(b.id)}/summary" target="_blank">${ico("doc", 18)} Summary page</a></div>
      ${b.mix ? `<div class="card"><h2>The mixed video</h2><button class="btn" data-job="${esc(b.mix.id)}">Open it</button></div>` : ""}
      <div class="blist">${rows.join("")}</div>`;
    document.querySelectorAll("[data-job]").forEach((el) => (el.onclick = () => openJob(el.dataset.job)));
    const ap = document.getElementById("bapprove");
    if (ap) ap.onclick = async () => { try { await api(`/api/batches/${id}/approve`, {}); last = ""; tick(); } catch (e) { toast(e.message); } };
    const rs = document.getElementById("bresume");
    if (rs) rs.onclick = async () => { try { await api(`/api/batches/${id}/resume`, {}); last = ""; setTimeout(tick, 600); } catch (e) { toast(e.message); } };
  }
  $app.innerHTML = `<div class="card"><p>Loading…</p></div>`;
  await tick();
}

export async function batchList(api) {
  try {
    return (await api("/api/batches")).batches;
  } catch {
    return [];
  }
}
