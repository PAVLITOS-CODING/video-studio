// Minimal Chrome DevTools Protocol client for the M4 spikes. Zero dependencies: Node's built-in WebSocket.
// Written from the public CDP documentation (chromedevtools.github.io/devtools-protocol), not from any framework.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
// Chrome Headless Shell installed by `node studio/cli.mjs motion-setup` (Playwright, tools/motion/browsers).
// The first M4 capture run (2026-12-07) used Remotion's downloaded shell (Chromium 158); later runs use this one (159).
const SHELL = process.platform === "win32" ? ["chrome-headless-shell-win64", "chrome-headless-shell.exe"] : ["chrome-headless-shell-linux64", "chrome-headless-shell"];
const BROWSERS = path.join(ROOT, "tools/motion/browsers");
const found = fs.existsSync(BROWSERS) ? fs.readdirSync(BROWSERS).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse()[0] : null;
export const CHROME = process.env.VS_CHROME || (found ? path.join(BROWSERS, found, ...SHELL) : "chrome-headless-shell");

/** Launch a headless Chrome and connect to it. `extraArgs` e.g. ["--deterministic-mode"]. */
export async function launch({ extraArgs = [], width = 1920, height = 1080 } = {}) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vs-chrome-"));
  const args = [
    "--remote-debugging-port=0",
    `--user-data-dir=${userDataDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
    "--metrics-recording-only",
    "--mute-audio",
    "--hide-scrollbars",
    "--font-render-hinting=none",
    "--force-color-profile=srgb",
    `--window-size=${width},${height}`,
    ...extraArgs,
    "about:blank",
  ];
  const proc = spawn(CHROME, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let stderr = "";
  proc.stderr.on("data", (d) => (stderr += d));
  const portFile = path.join(userDataDir, "DevToolsActivePort");
  const t0 = Date.now();
  while (!fs.existsSync(portFile) || fs.readFileSync(portFile, "utf8").split("\n").length < 2) {
    if (Date.now() - t0 > 15000) throw new Error("Chrome did not start: " + stderr.slice(-500));
    await new Promise((r) => setTimeout(r, 20));
  }
  const [port, wsPath] = fs.readFileSync(portFile, "utf8").trim().split("\n");
  const conn = await connect(`ws://127.0.0.1:${port}${wsPath}`);
  conn.proc = proc;
  conn.userDataDir = userDataDir;
  conn.close = async () => {
    try { await conn.send("Browser.close"); } catch {}
    await new Promise((r) => (proc.exitCode != null ? r() : proc.once("exit", r)));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  };
  return conn;
}

export function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    const listeners = new Set();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id != null) {
        const p = pending.get(msg.id);
        if (!p) return;
        pending.delete(msg.id);
        msg.error ? p.reject(Object.assign(new Error(`${p.method}: ${msg.error.message}`), { cdp: msg.error })) : p.resolve(msg.result);
      } else for (const l of listeners) l(msg);
    };
    ws.onerror = (e) => reject(e);
    ws.onopen = () =>
      resolve({
        send(method, params = {}, sessionId) {
          return new Promise((res, rej) => {
            const i = ++id;
            pending.set(i, { resolve: res, reject: rej, method });
            ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
          });
        },
        on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        waitFor(pred, timeoutMs = 30000) {
          return new Promise((res, rej) => {
            const off = this.on((m) => { if (pred(m)) { off(); clearTimeout(t); res(m); } });
            const t = setTimeout(() => { off(); rej(new Error("waitFor timeout")); }, timeoutMs);
          });
        },
        ws,
      });
  });
}

/** Open a page (flattened session). Returns helpers bound to that session. */
export async function openPage(conn, { url = "about:blank", width = 1920, height = 1080, beginFrameControl = false } = {}) {
  const { targetId } = await conn.send("Target.createTarget", { url: "about:blank", width, height, ...(beginFrameControl ? { enableBeginFrameControl: true } : {}) });
  const { sessionId } = await conn.send("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => conn.send(m, p, sessionId);
  await s("Page.enable");
  await s("Runtime.enable");
  await s("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await s("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  const page = {
    targetId,
    sessionId,
    send: s,
    logs: [],
    async goto(u) {
      const loaded = conn.waitFor((m) => m.sessionId === sessionId && m.method === "Page.loadEventFired", 30000);
      await s("Page.navigate", { url: u });
      if (!beginFrameControl) await loaded;
      return loaded;
    },
    async eval(expression) {
      const r = await s("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error("page error: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    },
    async close() { await conn.send("Target.closeTarget", { targetId }); },
  };
  conn.on((m) => {
    if (m.sessionId === sessionId && m.method === "Runtime.consoleAPICalled") page.logs.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  });
  return page;
}
