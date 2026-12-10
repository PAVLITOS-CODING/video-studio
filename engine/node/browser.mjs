// Finds and drives Chrome Headless Shell over the DevTools protocol. Zero dependencies: Node's built-in WebSocket.
// Written from the public protocol docs (chromedevtools.github.io/devtools-protocol). Works on Windows and Linux.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const noop = () => {};
export const ROOT = path.resolve(import.meta.dirname, "../..");
const BROWSERS = path.join(ROOT, "tools", "motion", "browsers");
const LOCK = path.join(ROOT, "tools", "motion", "chromium.lock.json");

const SHELL = {
  win32: ["chrome-headless-shell-win64", "chrome-headless-shell.exe"],
  linux: ["chrome-headless-shell-linux64", "chrome-headless-shell"],
  darwin: [process.arch === "arm64" ? "chrome-headless-shell-mac-arm64" : "chrome-headless-shell-mac-x64", "chrome-headless-shell"],
};

/**
 * The browser the engine renders with, in this order: $VS_CHROME; the Chrome Headless Shell pinned in
 * tools/motion/chromium.lock.json for this platform (installed by `node studio/cli.mjs motion-setup`);
 * the newest chromium_headless_shell-* in tools/motion/browsers.
 */
export function findChrome() {
  if (process.env.VS_CHROME) {
    if (!fs.existsSync(process.env.VS_CHROME)) throw new Error(`VS_CHROME points to a missing file: ${process.env.VS_CHROME}`);
    return process.env.VS_CHROME;
  }
  // the pinned entry, or on a platform the lock does not list yet (the Linux server) the entry motion-setup recorded
  // locally after its first verified download (tools/motion/browsers/local-lock.json)
  for (const lock of [LOCK, path.join(BROWSERS, "local-lock.json")]) {
    try {
      const f = JSON.parse(fs.readFileSync(lock, "utf8")).files?.[process.platform];
      if (f && fs.existsSync(path.join(BROWSERS, f.path))) return path.join(BROWSERS, f.path);
    } catch {}
  }
  const shell = SHELL[process.platform];
  if (shell && fs.existsSync(BROWSERS)) {
    for (const d of fs.readdirSync(BROWSERS).filter((x) => x.startsWith("chromium_headless_shell-")).sort().reverse()) {
      const exe = path.join(BROWSERS, d, ...shell);
      if (fs.existsSync(exe)) return exe;
    }
  }
  throw new Error("No browser for the render engine. Run once (needs the internet): node studio/cli.mjs motion-setup");
}

// Flags for frame-exact capture: the page only draws when we ask for a frame (BeginFrame control).
export const CAPTURE_FLAGS = [
  "--deterministic-mode",
  "--enable-begin-frame-control",
  "--disable-new-content-rendering-timeout",
  "--run-all-compositor-stages-before-draw",
  "--disable-threaded-animation",
  "--disable-threaded-scrolling",
  "--disable-checker-imaging",
];

// How the page is drawn (TECHNICAL_DECISIONS.md D6). "software" (default): WebGL on ANGLE/SwiftShader, everything else
// rastered and composited by the CPU. Same pixels on this PC and on a GPU-less server, and about 10x faster than
// compositing through SwiftShader GL ("swiftshader", 330 vs 32 ms per 1080p studio frame). "gpu": the local graphics chip.
export const GL_FLAGS = {
  software: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu-rasterization", "--disable-gpu-compositing"],
  swiftshader: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  gpu: [],
};

/** Launches a headless Chrome and connects to it. */
export async function launch({ width = 1920, height = 1080, gl = "software", extraArgs = [] } = {}) {
  const exe = findChrome();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vs-engine-chrome-"));
  const args = [
    "--remote-debugging-port=0",
    `--user-data-dir=${userDataDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
    "--disable-default-apps",
    "--disable-features=Translate,MediaRouter,OptimizationHints",
    "--metrics-recording-only",
    "--mute-audio",
    "--hide-scrollbars",
    "--font-render-hinting=none",
    "--force-color-profile=srgb",
    "--disable-lcd-text",
    `--window-size=${width},${height}`,
    ...(process.platform === "linux" ? ["--no-sandbox", "--disable-dev-shm-usage"] : []),
    ...CAPTURE_FLAGS,
    ...(GL_FLAGS[gl] ?? (() => { throw new Error(`unknown gl mode "${gl}" (software, swiftshader, gpu)`); })()),
    ...extraArgs,
    "about:blank",
  ];
  const proc = spawn(exe, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let stderr = "";
  proc.stderr.on("data", (d) => (stderr = (stderr + d).slice(-4000)));
  const portFile = path.join(userDataDir, "DevToolsActivePort");
  const t0 = Date.now();
  while (!fs.existsSync(portFile) || fs.readFileSync(portFile, "utf8").split("\n").length < 2) {
    if (proc.exitCode != null) throw new Error(`Chrome exited (${proc.exitCode}): ${stderr.slice(-800)}`);
    if (Date.now() - t0 > 20000) throw new Error("Chrome did not start within 20 s: " + stderr.slice(-800));
    await new Promise((r) => setTimeout(r, 20));
  }
  const [port, wsPath] = fs.readFileSync(portFile, "utf8").trim().split("\n");
  const conn = await connect(`ws://127.0.0.1:${port}${wsPath}`);
  conn.proc = proc;
  conn.exe = exe;
  conn.close = async () => {
    try {
      await Promise.race([conn.send("Browser.close"), new Promise((r) => setTimeout(r, 2000))]);
    } catch {}
    if (proc.exitCode == null) {
      await Promise.race([new Promise((r) => proc.once("exit", r)), new Promise((r) => setTimeout(r, 3000))]);
      if (proc.exitCode == null) proc.kill("SIGKILL");
    }
    conn.ws.close();
    for (let i = 0; i < 10; i++) {
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
  };
  return conn;
}

export function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    const listeners = new Set();
    let closed = null;
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id != null) {
        const p = pending.get(msg.id);
        if (!p) return;
        pending.delete(msg.id);
        msg.error ? p.reject(Object.assign(new Error(`${p.method}: ${msg.error.message}`), { cdp: msg.error })) : p.resolve(msg.result);
      } else for (const l of listeners) l(msg);
    };
    ws.onclose = () => {
      closed = new Error("the browser connection closed");
      for (const p of pending.values()) p.reject(closed);
      pending.clear();
    };
    ws.onerror = (e) => reject(new Error("could not connect to the browser: " + (e.message || e.type)));
    ws.onopen = () =>
      resolve({
        ws,
        send(method, params = {}, sessionId) {
          if (closed) return Promise.reject(closed);
          return new Promise((res, rej) => {
            const i = ++id;
            pending.set(i, { resolve: res, reject: rej, method });
            ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
          });
        },
        on(fn) {
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
      });
  });
}

/**
 * Opens a tab whose drawing we control frame by frame. `page.capture(format)` draws one frame and returns its
 * pixels (JPEG or PNG). Page errors and console lines are collected.
 * `shot`: the picture format of this tab. Every frame the tab draws (also the frames pumped while a page waits for
 * something to load) returns its picture in this format, so the last picture always shows what is on screen.
 */
export async function openTab(conn, { width, height, transparent = false, shot = { format: "png" } }) {
  const { targetId } = await conn.send("Target.createTarget", { url: "about:blank", width, height, enableBeginFrameControl: true });
  const { sessionId } = await conn.send("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => conn.send(m, p, sessionId);
  const logs = [];
  const errors = [];
  const off = conn.on((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Runtime.consoleAPICalled") logs.push({ type: m.params.type, text: m.params.args.map((a) => a.value ?? a.description ?? "").join(" ") });
    else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  });
  await s("Page.enable");
  await s("Runtime.enable");
  await s("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  if (transparent) await s("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  let tick = 0;
  const interval = 1000 / 60;
  // Chrome accepts one BeginFrame at a time per tab ("Another frame is pending"): every frame goes through this queue.
  let queue = Promise.resolve();
  let last = null; // the picture of the last frame this tab drew: { fmt, buf }
  let tabShot = shot;
  const history = []; // last frames: S/- picture asked, D/_ damage, P/x picture returned (for error messages)
  const beginFrame = (screenshot = tabShot) => {
    const run = queue.then(async () => {
      const r = await s("HeadlessExperimental.beginFrame", { frameTimeTicks: 10000 + tick++ * interval, interval, ...(screenshot ? { screenshot } : {}) });
      if (r.screenshotData) last = { fmt: JSON.stringify(screenshot), buf: Buffer.from(r.screenshotData, "base64") };
      else if (r.hasDamage) last = null; // something was drawn without a picture: the old one is out of date
      history.push(`${screenshot ? "S" : "-"}${r.hasDamage ? "D" : "_"}${r.screenshotData ? "P" : "x"}`);
      if (history.length > 12) history.shift();
      return r;
    });
    queue = run.catch(() => {});
    return run;
  };
  const tab = {
    targetId,
    sessionId,
    send: s,
    logs,
    errors,
    /** Navigates and keeps frames flowing until the load event (the page cannot finish loading without frames). */
    async goto(url, timeoutMs = 60000) {
      let loaded = false;
      const offLoad = conn.on((m) => {
        if (m.sessionId === sessionId && m.method === "Page.loadEventFired") loaded = true;
      });
      const nav = await s("Page.navigate", { url });
      if (nav.errorText) throw new Error(`could not open ${url}: ${nav.errorText}`);
      const t0 = Date.now();
      while (!loaded) {
        if (Date.now() - t0 > timeoutMs) throw new Error(`the page did not load within ${timeoutMs} ms`);
        await beginFrame();
        await new Promise((r) => setTimeout(r, 5));
      }
      offLoad();
      for (let i = 0; i < 2; i++) await beginFrame();
    },
    /** Evaluates an expression (awaiting promises). While waiting, frames keep flowing every `pumpMs` if asked. */
    async eval(expression, { pumpMs = 0 } = {}) {
      const p = s("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      let done = false;
      let pump = Promise.resolve();
      if (pumpMs) {
        const finished = p.then(noop, noop).then(() => (done = true));
        const sleep = () => Promise.race([new Promise((r) => setTimeout(r, pumpMs)), finished]);
        pump = (async () => {
          await sleep();
          while (!done) {
            await beginFrame().catch(noop);
            await sleep();
          }
        })();
      }
      const r = await p.finally(() => pump);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    /**
     * Draws one frame and returns its pixels. When nothing changed since the tab last drew (for example a frame pumped
     * while the page waited already drew it), Chrome sends no picture: the last picture is then exactly what is on screen.
     */
    async capture(screenshot = tabShot) {
      const fmt = JSON.stringify(screenshot);
      if (fmt !== JSON.stringify(tabShot)) {
        tabShot = screenshot;
        last = null;
      }
      for (let i = 0; i < 2; i++) {
        const r = await beginFrame(screenshot);
        if (r.screenshotData) return last.buf;
        if (!r.hasDamage && last?.fmt === fmt) return last.buf;
      }
      // Rare: no picture and none to reuse (Chrome drew without returning one). Ask for a screenshot of the surface as
      // it is now; under frame control it needs frames to complete, so frames without pictures are pumped meanwhile.
      tab.stats.fallbacks++;
      tab.stats.histories.push(history.join(" "));
      const shot = s("Page.captureScreenshot", screenshot);
      let done = false;
      shot.then(noop, noop).then(() => (done = true));
      const t0 = Date.now();
      while (!done && Date.now() - t0 < 5000) {
        await beginFrame(null).catch(noop);
        await Promise.race([new Promise((r) => setTimeout(r, 20)), shot.then(noop, noop)]);
      }
      if (!done) throw Object.assign(new Error(`the browser drew no picture for this frame (last frames: ${history.join(" ")})`), { noPicture: true });
      const buf = Buffer.from((await shot).data, "base64");
      last = { fmt, buf };
      return buf;
    },
    /** fallbacks: frames that needed Page.captureScreenshot (see capture) */
    stats: { fallbacks: 0, histories: [] },
    async close() {
      off();
      await conn.send("Target.closeTarget", { targetId }).catch(() => {});
    },
  };
  return tab;
}

export const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
