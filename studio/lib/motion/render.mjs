// Renders motion.html (seek(t) contract) with Playwright: stills, beat checks, loop check, and the full video
// (4 subframes per frame, blended with ffmpeg tmix for motion blur, 60 fps).
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { concurrency, ROOT } from "../env.mjs";
import { launchBrowser } from "./browser.mjs";
import { beatFrameTimes } from "./plan.mjs";

const RUNTIME = path.join(ROOT, "studio", "motion", "runtime.js");
const FONT = path.join(ROOT, "studio", "motion", "fonts", "Geist-Variable.woff2");
const noop = () => {};

/** The page the browser opens: motion.html with the font, window.MOTION and the runtime injected first. */
export function buildPage(html, timeline) {
  const font = fs.readFileSync(FONT).toString("base64");
  const inject = [
    `<style>@font-face{font-family:Geist;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:100 900;font-style:normal;}html,body{margin:0;padding:0;}</style>`,
    `<script>window.MOTION=${JSON.stringify(timeline).replace(/</g, "\\u003c")};</script>`,
    `<script>${fs.readFileSync(RUNTIME, "utf8")}</script>`,
  ].join("\n");
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => `${m}\n${inject}`);
  return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${inject}</head>`);
}

/** Opens the page; collects script errors. Returns { page, errors, close }. */
export async function openPage(browser, pageFile, timeline) {
  const context = await browser.newContext({ viewport: { width: timeline.width, height: timeline.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(pathToFileURL(pageFile).href, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const hasSeek = await page.evaluate(() => typeof window.seek === "function");
  if (!hasSeek) errors.push("window.seek is not defined after the page loaded (a script error stops it; see the other errors).");
  return { page, errors, close: () => context.close() };
}

async function seekShot(page, t, opts = {}) {
  await page.evaluate((tt) => window.seek(tt), t);
  return page.screenshot({ type: opts.type ?? "png", quality: opts.type === "jpeg" ? opts.quality ?? 92 : undefined, animations: "allow", caret: "initial", scale: "css" });
}

/** Seeks to a list of times and reports script errors (fast; nothing is saved). */
export async function smokeTest(pageFile, timeline, times) {
  const { browser } = await launchBrowser();
  try {
    const { page, errors, close } = await openPage(browser, pageFile, timeline);
    if (!errors.length)
      for (const t of times) {
        try {
          await page.evaluate((tt) => window.seek(tt), t);
        } catch (e) {
          errors.push(`seek(${t.toFixed(3)}) threw: ${e.message.split("\n")[0]}`);
          break;
        }
      }
    await close();
    return [...new Set(errors)];
  } finally {
    await browser.close();
  }
}

// ------------------------------------------------------------------ pixels (decoded by ffmpeg, compared here)
function run(cmd, args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true });
    const out = [];
    let err = "";
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`${cmd} failed (exit ${code}): ${err.slice(-800)}`))));
    if (input) p.stdin.end(input);
  });
}

/** RGB pixels of a PNG/JPEG buffer at a small fixed size (for comparisons). */
export async function pixels(buf, w = 360) {
  const raw = await run("ffmpeg", ["-v", "error", "-f", "image2pipe", "-i", "-", "-vf", `scale=${w}:-2:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], buf);
  return raw;
}

/** {mean, changed}: mean absolute difference (0..255) and the share of pixels that differ by more than 8. */
export function diff(a, b) {
  if (a.length !== b.length) return { mean: 255, changed: 1 };
  let sum = 0;
  let changed = 0;
  for (let i = 0; i < a.length; i += 3) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    sum += d;
    if (d > 8) changed++;
  }
  const n = a.length / 3;
  return { mean: sum / n, changed: changed / n };
}

const flat = (px) => {
  let lo = 255;
  let hi = 0;
  for (let i = 0; i < px.length; i += 3) {
    const v = px[i] + px[i + 1] + px[i + 2];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return hi - lo < 12;
};

/**
 * Beat check: one still per beat (work/beatcheck/beat-NN.png), the loop check (seek(duration) == seek(0), and one frame
 * later), a determinism check (same frame twice, out of order) and the "dead beat" check (nothing changes on a beat).
 */
export async function beatCheck(pageFile, timeline, outDir, emit = noop) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const { browser, engine } = await launchBrowser();
  const errors = [];
  const warnings = [];
  const stills = [];
  try {
    const { page, errors: pageErrors, close } = await openPage(browser, pageFile, timeline);
    if (pageErrors.length) return { errors: pageErrors, warnings, stills, engine };
    const times = beatFrameTimes(timeline);
    const px = [];
    for (const { beat, t } of times) {
      const png = await seekShot(page, t);
      const file = path.join(outDir, `beat-${String(beat).padStart(2, "0")}.png`);
      fs.writeFileSync(file, png);
      stills.push({ beat, t, file: path.basename(file), state: timeline.states.find((s) => t >= s.t0 && t < s.t1)?.id ?? null });
      px.push(await pixels(png));
      emit({ stage: "beatcheck", pct: (beat + 1) / (times.length + 6), msg: `Beat ${beat + 1} of ${times.length}` });
    }
    for (const [i, p] of px.entries()) if (flat(p)) errors.push(`Beat ${i}: the frame is empty (only the background shows). Something must be on screen on every beat.`);
    // something visibly changes around every beat
    for (const { beat } of times) {
      const t = timeline.beats[beat];
      const a = await pixels(await seekShot(page, Math.max(0, t - 0.05)));
      const b = await pixels(await seekShot(page, Math.min(timeline.duration - 0.001, t + Math.min(0.25, timeline.period * 0.5))));
      if (diff(a, b).changed < 0.0015) warnings.push(`Beat ${beat}: nothing visibly changes around it (dead time). Make the action on beat ${beat} show.`);
    }
    emit({ stage: "beatcheck", pct: 0.95, msg: "Checking the loop" });
    // loop: the frame after the last is the first, position and speed (one frame later) included
    if (timeline.loop) {
      const dt = 1 / timeline.fps;
      const pairs = [[0, timeline.duration], [dt, timeline.duration + dt], [2 * dt, timeline.duration + 2 * dt]];
      const res = [];
      for (const [a, b] of pairs) res.push(diff(await pixels(await seekShot(page, a), 720), await pixels(await seekShot(page, b), 720)));
      const worst = res.reduce((m, r) => (r.changed > m.changed ? r : m));
      if (worst.changed > 0.0005 || worst.mean > 0.4)
        errors.push(`The loop does not close: the frame at t=duration differs from t=0 (${(worst.changed * 100).toFixed(2)}% of pixels). Every value (cursor included) must return to its first value and speed; compute everything from M.* tracks or wrap raw t.`);
      timeline.loopCheck = { ...worst, ok: !(worst.changed > 0.0005 || worst.mean > 0.4) };
    }
    // determinism: the same frame, rendered again after other frames, must be identical
    const probe = times.filter((_, i) => i % Math.max(1, Math.floor(times.length / 3)) === 0).slice(0, 3);
    for (const { beat, t } of [...probe].reverse()) {
      const again = await pixels(await seekShot(page, t));
      const d = diff(px[beat], again);
      if (d.changed > 0.0005) errors.push(`Beat ${beat} looks different when rendered a second time: seek(t) must not depend on earlier frames (no variables that remember the previous frame).`);
    }
    errors.push(...pageErrors.filter((e) => !errors.includes(e)));
    await close();
  } finally {
    await browser.close();
  }
  emit({ stage: "beatcheck", pct: 1, msg: "Beat check done" });
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], stills, engine, loop: timeline.loopCheck ?? null };
}

/** One still at time t (png). */
export async function still(pageFile, timeline, t, out) {
  const { browser } = await launchBrowser();
  try {
    const { page, errors, close } = await openPage(browser, pageFile, timeline);
    if (errors.length) throw new Error(errors.join("\n"));
    fs.writeFileSync(out, await seekShot(page, t));
    await close();
  } finally {
    await browser.close();
  }
}

/**
 * The full render: `sub` subframes per output frame across a `shutter` of the frame interval, blended by ffmpeg
 * tmix, encoded per chunk in parallel and joined. Loops render the shutter across the seam (t wraps), so the first
 * frame's blur continues the last one's. Returns the silent mp4 path.
 */
export async function renderVideo(pageFile, timeline, workDir, emit = noop, { sub = 4, shutter = 0.5, workers } = {}) {
  const fps = timeline.fps;
  const N = timeline.frames;
  const scale = timeline.duration / (N / fps); // stretch < 0.1% so the loop is a whole number of frames
  const T = timeline.duration;
  const time = (k, j) => {
    let t = (k / fps + ((j + 0.5) / sub - 0.5) * (shutter / fps)) * scale;
    if (timeline.loop) t = ((t % T) + T) % T;
    else t = Math.min(Math.max(t, 0), T - 1e-6);
    return t;
  };
  const W = Math.max(1, Math.min(workers ?? (Number(process.env.STUDIO_RENDER_WORKERS) || concurrency()), 8, Math.ceil(N / 30)));
  const segDir = path.join(workDir, "segments");
  fs.rmSync(segDir, { recursive: true, force: true });
  fs.mkdirSync(segDir, { recursive: true });
  const { browser, engine } = await launchBrowser();
  emit({ stage: "render", pct: 0, msg: `Rendering ${N} frames x ${sub} subframes with ${W} workers (${engine})` });
  let done = 0;
  const started = Date.now();
  const chunk = Math.ceil(N / W);
  const vf = [
    "format=gbrp",
    `tmix=frames=${sub}:weights='${Array(sub).fill(1).join(" ")}'`,
    `select='eq(mod(n\\,${sub})\\,${sub - 1})'`,
    `setpts=N/(${fps}*TB)`,
    "scale=in_range=pc:out_range=tv:flags=accurate_rnd+full_chroma_int",
    "format=yuv420p",
  ].join(",");
  async function worker(w) {
    const a = w * chunk;
    const b = Math.min(N, a + chunk);
    if (a >= b) return null;
    const out = path.join(segDir, `seg-${String(w).padStart(2, "0")}.mp4`);
    const { page, errors, close } = await openPage(browser, pageFile, timeline);
    if (errors.length) throw new Error("The page has errors:\n- " + errors.join("\n- "));
    const ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-framerate", String(fps * sub), "-c:v", "mjpeg", "-i", "-", "-vf", vf, "-r", String(fps), "-c:v", "libx264", "-crf", "15", "-preset", "medium", "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", out], { windowsHide: true });
    let ffErr = "";
    ff.stderr.on("data", (d) => (ffErr += d));
    const closed = new Promise((res, rej) => ff.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg (motion blur) failed: ${ffErr.slice(-800)}`)))));
    ff.stdin.on("error", () => {});
    for (let k = a; k < b; k++) {
      for (let j = 0; j < sub; j++) {
        const jpg = await seekShot(page, time(k, j), { type: "jpeg", quality: 94 });
        if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
      }
      done++;
      if (done % 10 === 0 || done === N) {
        const s = (Date.now() - started) / 1000;
        emit({ stage: "render", pct: done / N, msg: `Rendering ${done} of ${N} frames (${Math.round((s / done) * (N - done))} s left)` });
      }
    }
    ff.stdin.end();
    await closed;
    await close();
    return out;
  }
  let segs;
  try {
    segs = (await Promise.all(Array.from({ length: W }, (_, w) => worker(w)))).filter(Boolean);
  } finally {
    await browser.close();
  }
  const list = path.join(segDir, "list.txt");
  fs.writeFileSync(list, segs.map((s) => `file '${s.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"));
  const silent = path.join(workDir, "silent.mp4");
  await run("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", silent]);
  emit({ stage: "render", pct: 1, msg: `Rendered in ${Math.round((Date.now() - started) / 1000)} s` });
  return { silent, engine, seconds: N / fps, renderSeconds: (Date.now() - started) / 1000 };
}

export { run as runTool };
