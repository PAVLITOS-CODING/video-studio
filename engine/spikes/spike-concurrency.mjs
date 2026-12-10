// M4 spike D: concurrency model. N tabs in one browser vs N browsers; beginFrame vs captureScreenshot; GPU flags.
// Usage: node engine/spikes/spike-concurrency.mjs   (env ONLY=name1,name2 to pick variants)
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import { launch, openPage } from "./cdp.mjs";

const FRAMES = 180, W = 1920, H = 1080;
const URL_ = pathToFileURL(path.join(import.meta.dirname, "pages/visual.html")).href;
const BF_ARGS = ["--deterministic-mode", "--enable-begin-frame-control", "--disable-new-content-rendering-timeout", "--run-all-compositor-stages-before-draw", "--disable-threaded-animation", "--disable-threaded-scrolling", "--disable-checker-imaging"];

/** A render slot: one page that can produce frame f as JPEG/PNG bytes. */
async function makeSlot(conn, method) {
  const bf = method === "beginframe";
  const page = await openPage(conn, { width: W, height: H, beginFrameControl: bf });
  let tick = 0;
  const frame = (shot) => page.send("HeadlessExperimental.beginFrame", { frameTimeTicks: 1000 + tick++ * 33.333, interval: 33.333, ...(shot ? { screenshot: shot } : {}) });
  if (bf) {
    let done = false;
    page.goto(URL_).then(() => (done = true));
    for (let i = 0; i < 500 && !done; i++) await frame();
    for (let i = 0; i < 3; i++) await frame();
  } else {
    await page.goto(URL_);
  }
  return {
    async render(f, shot) {
      if (bf) {
        await page.send("Runtime.evaluate", { expression: `setFrame(${f}); 0` });
        const r = await frame(shot);
        return r.screenshotData;
      }
      await page.eval(`setFrame(${f})`);
      return (await page.send("Page.captureScreenshot", shot)).data;
    },
  };
}

// Sum of working sets of a process tree (MB), sampled by PowerShell asynchronously (a synchronous call would stall
// the render loop: the first run of this spike measured 5 fps for that reason). Windows only; null elsewhere.
function memMB(pids) {
  if (process.platform !== "win32") return Promise.resolve(null);
  const ps = `$ids=@(${pids.join(",")});$all=Get-CimInstance Win32_Process|Select ProcessId,ParentProcessId,WorkingSetSize;$set=@{};foreach($i in $ids){$set[[int]$i]=1};$ch=$true;while($ch){$ch=$false;foreach($p in $all){if($set.ContainsKey([int]$p.ParentProcessId) -and -not $set.ContainsKey([int]$p.ProcessId)){$set[[int]$p.ProcessId]=1;$ch=$true}}};($all|?{$set.ContainsKey([int]$_.ProcessId)}|Measure WorkingSetSize -Sum).Sum/1MB`;
  return new Promise((res) => execFile("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8", windowsHide: true }, (e, out) => res(e ? null : Math.round(+out.trim()))));
}

async function variant({ name, n, mode, method, shot, extraArgs = [] }) {
  const conns = [];
  const slots = [];
  const tLaunch = performance.now();
  if (mode === "tabs") {
    const c = await launch({ width: W, height: H, extraArgs: [...(method === "beginframe" ? BF_ARGS : []), ...extraArgs] });
    conns.push(c);
    for (let i = 0; i < n; i++) slots.push(await makeSlot(c, method));
  } else {
    for (let i = 0; i < n; i++) {
      const c = await launch({ width: W, height: H, extraArgs: [...(method === "beginframe" ? BF_ARGS : []), ...extraArgs] });
      conns.push(c);
      slots.push(await makeSlot(c, method));
    }
  }
  const setupMs = Math.round(performance.now() - tLaunch);
  let next = 0, bytes = 0, peak = 0;
  const pids = conns.map((c) => c.proc.pid);
  let sampling = true;
  const sampler = (async () => { while (sampling) { const m = await memMB(pids); if (m) peak = Math.max(peak, m); await new Promise((r) => setTimeout(r, 1500)); } })();
  const t0 = performance.now();
  await Promise.all(slots.map(async (s) => {
    while (next < FRAMES) { const f = next++; const d = await s.render(f, shot); bytes += (d?.length || 0) * 0.75; }
  }));
  const ms = performance.now() - t0;
  sampling = false;
  await sampler;
  await Promise.all(conns.map((c) => c.close()));
  const r = { n, mode, method, fps: +((FRAMES * 1000) / ms).toFixed(1), setupMs, avgKB: Math.round(bytes / FRAMES / 1024), peakMB: peak };
  console.log(name.padEnd(28), JSON.stringify(r));
  return r;
}

const J80 = { format: "jpeg", quality: 80 }, J95 = { format: "jpeg", quality: 95 };
const GPU = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"];
const list = [
  { name: "bf-tabs-1-j80", n: 1, mode: "tabs", method: "beginframe", shot: J80 },
  { name: "bf-tabs-2-j80", n: 2, mode: "tabs", method: "beginframe", shot: J80 },
  { name: "bf-tabs-4-j80", n: 4, mode: "tabs", method: "beginframe", shot: J80 },
  { name: "bf-tabs-6-j80", n: 6, mode: "tabs", method: "beginframe", shot: J80 },
  { name: "bf-procs-2-j80", n: 2, mode: "procs", method: "beginframe", shot: J80 },
  { name: "bf-procs-4-j80", n: 4, mode: "procs", method: "beginframe", shot: J80 },
  { name: "bf-procs-6-j80", n: 6, mode: "procs", method: "beginframe", shot: J80 },
  { name: "ss-tabs-4-j80", n: 4, mode: "tabs", method: "screenshot", shot: J80 },
  { name: "ss-procs-4-j80", n: 4, mode: "procs", method: "screenshot", shot: J80 },
  { name: "bf-procs-4-j95", n: 4, mode: "procs", method: "beginframe", shot: J95 },
  { name: "bf-procs-4-j80-gpu", n: 4, mode: "procs", method: "beginframe", shot: J80, extraArgs: GPU },
  { name: "ss-tabs-4-j80-gpu", n: 4, mode: "tabs", method: "screenshot", shot: J80, extraArgs: GPU },
];
const only = process.env.ONLY?.split(",");
const results = {};
for (const v of list) {
  if (only && !only.includes(v.name)) continue;
  try { results[v.name] = await variant(v); } catch (e) { results[v.name] = { error: String(e.message).slice(0, 300) }; console.log(v.name, "ERROR", e.message); }
}
const file = path.join(import.meta.dirname, "results", "concurrency-1080p.json");
const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
fs.writeFileSync(file, JSON.stringify({ ...prev, date: new Date().toISOString(), frames: FRAMES, results: { ...(prev.results || {}), ...results } }, null, 1));
