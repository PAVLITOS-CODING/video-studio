// The "live edit room" shown while a video is being made: an xFlow-style timeline where several named cursors
// (Claude, Cutter, Voice, Mixer) place clips, make cuts and trim, like collaborators editing together.
// It is a picture of the real work, not a second editor: clip lengths and cut points come from the real script,
// and the voice / render progress comes from the real job. The cursors' movements are choreography.

const COLORS = { Claude: "#ff8a3d", Cutter: "#3ddbd9", Voice: "#5bd68a", Mixer: "#ff5d9e" };
const LANES = ["V1", "T1", "A1", "A2"];
const LANE_H = 46;
const RULER_H = 24;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}.${Math.floor((s % 1) * 10)}`;
const words = (s) => (s ?? "").trim().split(/\s+/).filter(Boolean);
const shorten = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/** Rough length of a scene, mirroring studio/lib/timeline.mjs (narration ~2.7 words/s plus lead and tail). */
export function sceneSeconds(s, files = []) {
  const n = words(s.narration).length;
  let d = s.duration ?? (n ? Math.max(2.5, 0.4 + n / 2.7 + 0.8) : 3.5);
  if (s.narration && s.duration === undefined) d = Math.max(2.5, 0.4 + n / 2.7 + 0.8);
  if (s.type === "animate") d = Math.max(d, s.duration ?? 10);
  if (s.type === "clip") {
    const f = files.find((x) => x.name === s.video);
    if (s.duration === undefined) d = Math.max(d, Math.min(20, Math.max(1, (f?.seconds ?? 6) - (s.start ?? 0))));
  }
  return d;
}

const TEMPLATE = `
<div class="room-top">
  <div class="panel"><div class="panel-h">Preview <span class="who" id="rm-who"></span></div><div class="monitor" id="rm-mon"></div></div>
  <div class="panel activity"><div class="panel-h">Activity <span class="live">live</span></div><div class="log" id="rm-log"></div></div>
</div>
<div class="panel tl">
  <div class="tl-bar"><span class="tcode" id="rm-tc">0:00.0</span><span>xFlow timeline</span><span class="stat" id="rm-stat"></span></div>
  <div class="tl-grid">
    <div class="labels"><div class="ruler-l"></div><div>V1</div><div>T1</div><div>A1</div><div>A2</div></div>
    <div class="lanes" id="rm-lanes">
      <div class="ruler" id="rm-ruler"><div class="done" id="rm-done"></div></div>
      ${LANES.map((l) => `<div class="lane" data-lane="${l}"></div>`).join("")}
      <div class="playhead" id="rm-head" style="left:0"></div>
      <div class="cursors" id="rm-cur"></div>
    </div>
  </div>
</div>`;

export class EditRoom {
  constructor(root, job) {
    this.root = root;
    this.jobId = job.id;
    this.job = job;
    this.dead = false;
    this.t0 = Date.now();
    this.T = 30;
    this.clips = [];
    this.segs = [];
    this.voice = []; // A1 clips of the narrated scenes, in order
    this.chain = {};
    this.busy = {};
    this.curs = {};
    this.shots = {};
    this.head = 0;
    this.scripted = false;
    this.started = false;
    this.sp = 1; // 1 = leisurely, smaller = fast-forward (when the page is opened mid-way)
    this.realVoice = 0;
    this.lastMsg = "";
    this.lastStage = "";
    this.stamp = Date.now();
    root.innerHTML = TEMPLATE;
    this.$ = (id) => root.querySelector(`#${id}`);
    this.lanes = this.$("rm-lanes");
    this.laneEl = Object.fromEntries(LANES.map((l) => [l, root.querySelector(`.lane[data-lane="${l}"]`)]));
    this.setT(30);
    this.ambient = setInterval(() => this.tick(), 1600);
    this.sync(job);
  }

  destroy() {
    this.dead = true;
    clearInterval(this.ambient);
  }

  // ------------------------------------------------------------------ plumbing
  wait(ms) {
    return new Promise((res, rej) => setTimeout(() => (this.dead ? rej(new Error("gone")) : res()), ms));
  }
  /** Runs fn on the cursor's own queue; cursors work at the same time as each other. */
  run(name, fn) {
    this.busy[name] = (this.busy[name] ?? 0) + 1;
    this.chain[name] = (this.chain[name] ?? Promise.resolve())
      .then(() => (this.dead ? null : fn()))
      .catch(() => {})
      .finally(() => (this.busy[name] -= 1));
    return this.chain[name];
  }
  log(who, html) {
    const box = this.$("rm-log");
    if (!box) return;
    const s = Math.round((Date.now() - this.t0) / 1000);
    const ln = document.createElement("div");
    ln.className = "ln";
    ln.innerHTML = `<i style="background:${COLORS[who] ?? "#727a8d"}"></i><span><b>${esc(who)}</b> ${html}</span><span class="t">${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}</span>`;
    box.appendChild(ln);
    while (box.children.length > 60) box.firstChild.remove();
    box.scrollTop = box.scrollHeight;
  }
  stat(t) {
    const el = this.$("rm-stat");
    if (el) el.textContent = t;
  }

  // ------------------------------------------------------------------ time axis and clips
  setT(T) {
    this.T = Math.max(4, T);
    const step = [1, 2, 5, 10, 15, 30, 60, 120].find((s) => this.T / s <= 10) ?? 120;
    const ruler = this.$("rm-ruler");
    ruler.querySelectorAll(".tick").forEach((x) => x.remove());
    for (let t = 0; t < this.T; t += step) {
      const k = document.createElement("div");
      k.className = "tick";
      k.style.left = `${(t / this.T) * 100}%`;
      k.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
      ruler.appendChild(k);
    }
    this.clips.forEach((c) => this.place(c));
    this.setHead(this.head);
  }
  place(c) {
    c.el.style.left = `${(c.start / this.T) * 100}%`;
    c.el.style.width = `calc(${(c.dur / this.T) * 100}% - 2px)`;
  }
  mk(lane, start, dur, html, cls, pop = true) {
    const el = document.createElement("div");
    el.className = `clip ${cls}${pop ? " pop" : ""}`;
    el.innerHTML = html;
    const c = { el, lane, start, dur };
    this.clips.push(c);
    this.laneEl[lane].appendChild(el);
    this.place(c);
    if (pop) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("pop")));
    return c;
  }
  rm(c) {
    this.clips = this.clips.filter((x) => x !== c);
    c.el.classList.add("pop");
    setTimeout(() => c.el.remove(), 500);
  }
  clearLanes(lanes) {
    for (const c of [...this.clips]) if (lanes.includes(c.lane)) this.rm(c);
  }
  flash(c, ms = 800) {
    c.el.classList.add("edit");
    setTimeout(() => c.el.classList.remove("edit"), ms);
  }
  cutline(t) {
    const l = document.createElement("div");
    l.className = "cutline";
    l.style.left = `${(t / this.T) * 100}%`;
    this.lanes.appendChild(l);
    setTimeout(() => l.remove(), 1100);
  }
  setHead(t) {
    this.head = Math.max(0, Math.min(this.T, t));
    this.$("rm-head").style.left = `${(this.head / this.T) * 100}%`;
    this.$("rm-tc").textContent = fmt(this.head);
    this.monitor();
  }

  // ------------------------------------------------------------------ cursors
  cur(name) {
    if (this.curs[name]) return this.curs[name];
    const el = document.createElement("div");
    el.className = "cur";
    el.style.opacity = "0";
    el.innerHTML = `<svg width="18" height="18" viewBox="0 0 18 18"><path d="M2 1l13 7-5.6 1.8L7 15.5z" fill="${COLORS[name]}" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/></svg><span class="nm" style="background:${COLORS[name]}">${name}</span>`;
    const w = this.lanes.clientWidth || 800;
    el.style.transitionDuration = "0s";
    el.style.transform = `translate(${w * (0.2 + Math.random() * 0.6)}px, ${-30}px)`;
    this.$("rm-cur").appendChild(el);
    this.curs[name] = { el, name };
    const chip = document.createElement("span");
    chip.innerHTML = `<i style="background:${COLORS[name]}"></i>${name}`;
    this.$("rm-who").appendChild(chip);
    this.log(name, "joined the session");
    requestAnimationFrame(() => (el.style.opacity = "1"));
    return this.curs[name];
  }
  async go(name, x, y, ms = 900) {
    const c = this.cur(name);
    const d = (ms * this.sp) / 1000;
    c.el.style.transitionDuration = `${d}s`;
    const w = this.lanes.clientWidth || 800;
    c.el.style.transform = `translate(${Math.max(0, Math.min(w - 20, x))}px, ${y}px)`;
    await this.wait(d * 1000 + 80);
  }
  laneY(l, f = 0.5) {
    return RULER_H + LANES.indexOf(l) * LANE_H + LANE_H * f - 4;
  }
  xAt(t) {
    return (t / this.T) * (this.lanes.clientWidth || 800);
  }
  async goClip(name, c, fx = 0.5, fy = 0.5, ms = 900) {
    await this.go(name, this.xAt(c.start + c.dur * fx), this.laneY(c.lane, fy), ms);
  }
  async goTime(name, lane, t, ms = 900) {
    await this.go(name, this.xAt(t), this.laneY(lane), ms);
  }
  async click(name) {
    const c = this.cur(name);
    c.el.classList.add("click");
    await this.wait(300 * this.sp + 20);
    c.el.classList.remove("click");
  }

  // ------------------------------------------------------------------ state from the real job
  sync(job) {
    this.job = job;
    const script = job.status === "writing" ? null : job.script; // while rewriting, the old script is stale
    if (!this.started) {
      this.started = true;
      if (script) {
        this.sp = 0.3;
        this.applyScript(script);
      } else this.buildRaw();
    } else if (script && !this.scripted) this.applyScript(script);
    if (job.status === "previewing") this.previewing(job.progress);
    if (job.status === "building") this.building(job.progress);
    const m = job.progress?.msg;
    if (m && m !== this.lastMsg && !/^\d+%$/.test(m)) {
      this.lastMsg = m;
      if (!/^Rendering video \d+%/.test(m) && !/^Scene \d+ of/.test(m) && !/^Recording narration/.test(m)) this.log("xFlow", esc(m));
    }
  }

  // before the script exists: the person's own media is laid out and roughly cut
  buildRaw() {
    const files = (this.job.files ?? []).filter((f) => !f.isLogo);
    const vis = files.filter((f) => f.kind === "image" || f.kind === "video");
    const items = vis.length ? vis.map((f) => ({ label: f.original ?? f.name, dur: f.kind === "video" ? Math.min(20, f.seconds || 6) : 4 })) : [1, 2, 3].map((i) => ({ label: `Clip ${i}`, dur: 6 }));
    const total = items.reduce((a, x) => a + x.dur, 0);
    this.setT(Math.max(12, total));
    this.log("Claude", "opened a new timeline and is reading the brief");
    let at = 0;
    const placed = [];
    this.run("Claude", async () => {
      for (const it of items) {
        await this.go("Claude", this.xAt(this.T) - 30, this.laneY("V1", 0.2), 500);
        await this.goTime("Claude", "V1", at + it.dur / 2, 800);
        await this.click("Claude");
        placed.push({ c: this.mk("V1", at, it.dur, `${esc(shorten(it.label, 22))}<small>${it.dur.toFixed(1)}s</small>`, "v raw"), it });
        this.log("Claude", `added <b>${esc(shorten(it.label, 26))}</b> to V1`);
        at += it.dur;
      }
      this.log("Claude", "is drafting the script…");
      for (let i = 0; i < 5 && !this.scripted; i++) {
        const t = (this.T / 5) * i;
        await this.goTime("Claude", "T1", t + this.T / 10, 700);
        this.mk("T1", t + 0.2, this.T / 5 - 0.4, "…", "t sk", true);
        await this.click("Claude");
      }
    });
    this.run("Cutter", async () => {
      await this.wait(1500 * this.sp);
      for (const p of placed) {
        if (this.scripted) return;
        const t = p.c.start + p.c.dur * 0.55;
        await this.goTime("Cutter", "V1", t, 900);
        await this.click("Cutter");
        this.cutline(t);
        this.setHead(t);
        const second = this.mk("V1", t, p.c.start + p.c.dur - t, p.c.el.innerHTML, "v raw", false);
        p.c.dur = t - p.c.start;
        this.place(p.c);
        second.el.style.opacity = "0.9";
        this.log("Cutter", `made a rough cut in <b>${esc(shorten(p.it.label, 22))}</b> at ${fmt(t)}`);
      }
    });
    const audio = files.find((f) => f.kind === "audio");
    this.run("Mixer", async () => {
      await this.wait(2200 * this.sp);
      if (this.scripted) return;
      await this.go("Mixer", this.xAt(this.T) - 40, this.laneY("A2", 0.3), 800);
      await this.goTime("Mixer", "A2", this.T * 0.1, 900);
      await this.click("Mixer");
      this.mk("A2", 0, this.T, `♪ ${esc(audio ? shorten(audio.original ?? audio.name, 28) : "Background music")}<div class="wave"></div>`, "m");
      this.log("Mixer", audio ? `placed your music <b>${esc(shorten(audio.original ?? audio.name, 24))}</b> on A2` : "placed the background music on A2");
    });
    this.stat("Rough cut · Claude is writing the script");
  }

  // the real script has arrived: rebuild the timeline from its real scenes and cut points
  applyScript(script) {
    this.scripted = true;
    const files = this.job.files ?? [];
    const scenes = script.scenes ?? [];
    let durs = scenes.map((s) => sceneSeconds(s, files));
    const sum = durs.reduce((a, b) => a + b, 0) || 10;
    if (this.job.seconds && Math.abs(this.job.seconds - sum) > 0.5) durs = durs.map((d) => (d * this.job.seconds) / sum);
    const total = durs.reduce((a, b) => a + b, 0);
    let at = 0;
    this.segs = scenes.map((s, i) => {
      const seg = { i, s, start: at, dur: durs[i], id: s.id ?? `s${i + 1}` };
      at += durs[i];
      return seg;
    });
    const fast = this.sp < 1;
    const nap = (ms) => this.wait(ms * this.sp);
    this.clearLanes(["V1", "T1", "A1", "A2"]);
    this.setT(total);
    this.stat(`${scenes.length} scenes · ${fmt(total)}`);
    this.log("Claude", `finished the script: <b>${scenes.length} scenes</b>, about ${fmt(total)}`);

    // Cutter: one long rough clip, split at each real scene boundary
    this.run("Cutter", async () => {
      await nap(700);
      let rest = this.mk("V1", 0, total, "Rough cut", "v raw");
      const label = (seg) => `${seg.i + 1} · ${esc(seg.s.type)}<small>${esc(shorten(seg.s.title ?? seg.s.text ?? seg.s.label ?? seg.s.video ?? seg.s.image ?? "", 26))}</small>`;
      for (const seg of this.segs) {
        const end = seg.start + seg.dur;
        if (seg !== this.segs[this.segs.length - 1]) {
          await this.goTime("Cutter", "V1", end, 800);
          await this.click("Cutter");
          this.cutline(end);
          this.setHead(end);
          const next = this.mk("V1", end, total - end, "Rough cut", "v raw", false);
          rest.dur = end - rest.start;
          this.place(rest);
          this.log("Cutter", `split at ${fmt(end)} → scene ${seg.i + 1} <b>${esc(seg.s.type)}</b>`);
          rest.el.className = `clip v s-${seg.s.type}`;
          rest.el.innerHTML = label(seg);
          rest = next;
        } else {
          rest.el.className = `clip v s-${seg.s.type}`;
          rest.el.innerHTML = label(seg);
          this.flash(rest);
        }
        await nap(250);
      }
      this.setHead(0);
      this.log("Cutter", "all cuts in place");
    });

    // Claude: caption / title text for each scene on T1
    this.run("Claude", async () => {
      await nap(1200);
      for (const seg of this.segs) {
        const text = seg.s.narration ?? seg.s.title ?? seg.s.text ?? "";
        if (!text) continue;
        await this.goTime("Claude", "T1", seg.start + seg.dur * 0.4, 600);
        await this.click("Claude");
        this.mk("T1", seg.start + 0.15, Math.max(0.8, seg.dur - 0.3), esc(shorten(text, 60)), "t");
        await nap(120);
      }
      this.log("Claude", "wrote the on-screen text and captions on T1");
    });

    // Voice: a lane slot for every narrated scene (filled in when the voice is really recorded)
    this.run("Voice", async () => {
      await nap(1800);
      this.voice = [];
      for (const seg of this.segs) {
        if (!seg.s.narration) continue;
        await this.goTime("Voice", "A1", seg.start + seg.dur * 0.3, 600);
        await this.click("Voice");
        this.voice.push({ seg, c: this.mk("A1", seg.start + 0.4, Math.max(0.8, seg.dur - 1), "", "a sk"), real: false });
        await nap(100);
      }
      if (this.voice.length) this.log("Voice", `reserved ${this.voice.length} narration lines on A1`);
      this.syncVoice();
    });

    // Mixer: music under everything
    const music = script.music;
    if (music) {
      this.run("Mixer", async () => {
        await nap(2500);
        await this.go("Mixer", this.xAt(total) - 30, this.laneY("A2", 0.3), 700);
        await this.goTime("Mixer", "A2", total * 0.15, 800);
        await this.click("Mixer");
        const name = typeof music === "string" ? (files.find((f) => f.name === music)?.original ?? music) : "Background music";
        this.mk("A2", 0, total, `♪ ${esc(shorten(name, 28))}<div class="wave"></div>`, "m");
        this.log("Mixer", `placed <b>${esc(shorten(name, 24))}</b> on A2 with fade in and out`);
      });
    }
    if (fast) this.sp = 1;
  }

  previewing(p) {
    if (p?.stage === "preview" && this.segs.length) {
      const i = Math.min(this.segs.length - 1, Math.floor((p.pct ?? 0) * this.segs.length));
      if (this.head !== this.segs[i].start) this.setHead(this.segs[i].start + 0.3);
      this.stat(`Drawing scene ${i + 1} of ${this.segs.length}`);
    } else if (p?.stage === "engine") this.stat("Preparing the video engine");
  }

  building(p) {
    if (!p) return;
    const n = this.voice.length || this.segs.filter((s) => s.s.narration).length;
    if (p.stage === "voice" && n) {
      const want = Math.min(n, Math.ceil((p.pct ?? 0) * n));
      this.stat(`Recording narration · ${want} of ${n}`);
      if (want > this.realVoice) this.recordVoice(want);
    } else if (p.stage === "audio") {
      if (this.lastStage !== "audio") {
        this.recordVoice(n);
        this.run("Mixer", async () => {
          const m = this.clips.find((c) => c.lane === "A2");
          if (m) {
            await this.goClip("Mixer", m, 0.15, 0.5, 700);
            await this.click("Mixer");
            await this.goClip("Mixer", m, 0.8, 0.5, 1400);
            this.flash(m, 1200);
          }
          this.log("Mixer", "ducked the music under the voice and balanced the levels");
        });
      }
      this.stat("Mixing voice and music");
    } else if (p.stage === "render" || p.stage === "finish") {
      if (this.lastStage !== "render" && this.lastStage !== "finish") this.log("xFlow", "started rendering the final video");
      const f = p.stage === "finish" ? 1 : p.pct ?? 0;
      this.setHead(f * this.T);
      this.$("rm-done").style.width = `${f * 100}%`;
      this.stat(p.stage === "finish" ? "Finishing the file" : `Rendering ${Math.round(f * 100)}%`);
    } else if (p.stage === "engine") this.stat("Preparing the video engine");
    this.lastStage = p.stage;
  }

  syncVoice() {
    if (this.realVoice) this.recordVoice(this.realVoice, true);
  }
  recordVoice(upTo, quiet = false) {
    this.run("Voice", async () => {
      while (this.voice.length && this.voice.filter((v) => v.real).length < Math.min(upTo, this.voice.length)) {
        const v = this.voice.find((x) => !x.real);
        v.real = true;
        this.realVoice = Math.max(this.realVoice, this.voice.filter((x) => x.real).length);
        if (!quiet) {
          await this.goClip("Voice", v.c, 0.5, 0.5, 700);
          await this.click("Voice");
        }
        v.c.el.className = "clip a";
        v.c.el.innerHTML = `Voice · scene ${v.seg.i + 1}<div class="wave"></div>`;
        this.flash(v.c, 900);
        if (!quiet) this.log("Voice", `recorded the narration for scene ${v.seg.i + 1} <span class="muted">(${esc(shorten(v.seg.s.narration, 34))})</span>`);
      }
    });
  }

  // ------------------------------------------------------------------ ambient "polishing" by all cursors
  tick() {
    if (this.dead) return;
    for (const k of Object.keys(this.shots)) if (this.shots[k] === false) delete this.shots[k];
    const names = Object.keys(this.curs).filter((n) => !this.busy[n]);
    if (!names.length) return;
    const name = pick(names);
    if (Math.random() < 0.35) return;
    const on = (lane) => this.clips.filter((c) => c.lane === lane && !c.el.classList.contains("sk"));
    if (name === "Cutter") {
      const v = on("V1");
      if (v.length < 2) return;
      const c = pick(v.slice(1));
      this.run("Cutter", async () => {
        await this.goClip("Cutter", c, 0.02, 0.5, 900);
        await this.click("Cutter");
        this.cutline(c.start);
        this.flash(c, 700);
        if (Math.random() < 0.3) this.log("Cutter", `tightened the cut at ${fmt(c.start)}`);
      });
    } else if (name === "Claude") {
      const cs = [...on("T1"), ...on("V1")];
      if (!cs.length) return;
      const c = pick(cs);
      this.run("Claude", async () => {
        await this.goClip("Claude", c, 0.2 + Math.random() * 0.6, 0.5, 1000);
        await this.click("Claude");
        this.flash(c, 800);
      });
    } else if (name === "Voice") {
      const cs = on("A1");
      if (!cs.length) return;
      const c = pick(cs);
      this.run("Voice", async () => {
        await this.goClip("Voice", c, 0.3 + Math.random() * 0.4, 0.5, 1000);
        await this.click("Voice");
        this.flash(c, 700);
      });
    } else if (name === "Mixer") {
      const cs = on("A2");
      if (!cs.length) return;
      const c = cs[0];
      this.run("Mixer", async () => {
        await this.goClip("Mixer", c, 0.1 + Math.random() * 0.3, 0.5, 900);
        await this.goClip("Mixer", c, 0.5 + Math.random() * 0.4, 0.5, 1300);
        this.flash(c, 700);
      });
    }
  }

  // ------------------------------------------------------------------ preview monitor
  shotUrl(id) {
    return `/files/${this.jobId}/work/preview/${id}.png?t=${this.stamp}`;
  }
  shotOk(id) {
    const k = this.shots[id];
    if (k !== undefined) return k === true;
    this.shots[id] = "loading";
    const im = new Image();
    im.onload = () => {
      this.shots[id] = true;
      this.monKey = "";
      this.monitor();
    };
    im.onerror = () => (this.shots[id] = false);
    im.src = this.shotUrl(id);
    return false;
  }
  monitor() {
    const mon = this.$("rm-mon");
    if (!mon) return;
    const seg = this.segs.find((s) => this.head >= s.start && this.head < s.start + s.dur) ?? this.segs[this.segs.length - 1];
    const ok = seg && this.shotOk(seg.id);
    const key = ok ? `shot:${seg.id}` : "collage";
    if (key !== this.monKey) {
      this.monKey = key;
      if (ok) mon.innerHTML = `<img class="shot" src="${this.shotUrl(seg.id)}"><span class="tag">Scene ${seg.i + 1} · ${esc(seg.s.type)}</span><span class="tc" id="rm-mtc"></span>`;
      else {
        const files = (this.job.files ?? []).filter((f) => !f.isLogo && f.kind !== "audio").slice(0, 3);
        mon.innerHTML = files.length
          ? `<div class="collage">${files.map((f) => (f.kind === "video" ? `<video src="/files/${this.jobId}/assets/${esc(f.name)}#t=0.5" muted loop autoplay playsinline></video>` : `<img src="/files/${this.jobId}/assets/${esc(f.name)}">`)).join("")}</div><span class="tc" id="rm-mtc"></span>`
          : `<div class="ph">Waiting for the first frame…</div><span class="tc" id="rm-mtc"></span>`;
      }
    }
    const t = this.$("rm-mtc");
    if (t) t.textContent = fmt(this.head);
  }
}
