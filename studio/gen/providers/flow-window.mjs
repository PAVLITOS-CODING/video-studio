// The dedicated Chrome window flow-mcp drives (its own profile in ~/.flow-mcp/chrome-profile, debugging port 9333).
// The studio starts it itself, off-screen, and moves it into view only when the person has to do something in it
// (sign in to Google once). flow-mcp connects to whatever Chrome is listening on that port, so it drives this one.
//
// Off-screen rather than minimised: a minimised window is "hidden" to the page and Chrome throttles it, while an
// off-screen window stays a normal, visible window to Flow. The flags below also stop Chrome from slowing it down
// when another window covers it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const HOME = () => process.env.FLOW_MCP_HOME ?? path.join(os.homedir(), ".flow-mcp");
const PORT = () => Number(process.env.FLOW_MCP_CDP_PORT ?? 9333);
const CDP = () => `http://127.0.0.1:${PORT()}`;
export const FLOW_URL = "https://flow.google.com/?hl=en";
const HIDDEN = { left: -32000, top: 0, width: 1600, height: 1000 }; // the size Flow's layout was written for
const SHOWN = { left: 80, top: 40, width: 1400, height: 940 };

const CHROME = () =>
  [
    process.env.FLOW_MCP_CHROME,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe` : null,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
  ].find((p) => p && fs.existsSync(p));

async function json(p) {
  const r = await fetch(`${CDP()}${p}`, { signal: AbortSignal.timeout(2000) });
  if (!r.ok) throw new Error(`Chrome answered ${r.status}`);
  return r.json();
}
export const chromeUp = () => json("/json/version").then(() => true, () => false);

/** One Chrome DevTools Protocol command on a target's websocket. */
async function cdp(wsUrl, method, params = {}) {
  const ws = new WebSocket(wsUrl);
  try {
    await new Promise((res, rej) => {
      ws.onopen = res;
      ws.onerror = () => rej(new Error("Could not reach the Flow Chrome window."));
    });
    return await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error(`${method} timed out`)), 10000);
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.id !== 1) return;
        clearTimeout(t);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      };
      ws.send(JSON.stringify({ id: 1, method, params }));
    });
  } finally {
    ws.close();
  }
}

const flowTab = async () => (await json("/json/list")).find((t) => t.type === "page" && /^https:\/\/(flow\.google\.com|labs\.google\/fx|accounts\.google\.com)/.test(t.url)) ?? (await json("/json/list")).find((t) => t.type === "page");

/** Starts the Flow Chrome window off-screen if it is not running. Returns true when it had to start it. */
export async function ensureChrome() {
  if (await chromeUp()) return false;
  const exe = CHROME();
  if (!exe) throw new Error("Google Chrome was not found. Install Chrome (Google Flow runs in it).");
  const profile = path.join(HOME(), "chrome-profile");
  fs.mkdirSync(profile, { recursive: true });
  const p = spawn(
    exe,
    [
      `--user-data-dir=${profile}`,
      `--remote-debugging-port=${PORT()}`,
      "--no-first-run",
      "--no-default-browser-check",
      `--window-position=${HIDDEN.left},${HIDDEN.top}`,
      `--window-size=${HIDDEN.width},${HIDDEN.height}`,
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      "--disable-background-timer-throttling",
      FLOW_URL,
    ],
    { detached: true, stdio: "ignore" },
  );
  p.unref();
  for (let i = 0; i < 40 && !(await chromeUp()); i++) await new Promise((r) => setTimeout(r, 500));
  if (!(await chromeUp())) throw new Error("Chrome started but did not open its control port.");
  await hideWindow().catch(() => {});
  return true;
}

async function setBounds(bounds) {
  const tab = await flowTab();
  if (!tab) throw new Error("The Flow Chrome window has no tab open.");
  const { webSocketDebuggerUrl } = await json("/json/version");
  const { windowId } = await cdp(webSocketDebuggerUrl, "Browser.getWindowForTarget", { targetId: tab.id });
  await cdp(webSocketDebuggerUrl, "Browser.setWindowBounds", { windowId, bounds: { windowState: "normal" } });
  if (bounds) await cdp(webSocketDebuggerUrl, "Browser.setWindowBounds", { windowId, bounds });
  return tab;
}

/**
 * Windows only: takes the hidden window's button off the taskbar (an icon that opens nothing only confuses), or puts
 * it back. Runs flow-taskbar.ps1 as an encoded command, so PowerShell's script policy does not block it.
 */
function taskbar(mode) {
  if (process.platform !== "win32" || process.env.FLOW_STUDIO_WINDOW === "off") return Promise.resolve();
  const script = fs.readFileSync(fileURLToPath(new URL("./flow-taskbar.ps1", import.meta.url)), "utf8");
  const cmd = Buffer.from(`& {
${script}
} -Mode ${mode} -Port ${PORT()}`, "utf16le").toString("base64");
  return new Promise((res) => execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", cmd], { windowsHide: true, timeout: 30000 }, () => res()));
}

/** Moves the Flow window off-screen and off the taskbar (it keeps working). */
export async function hideWindow() {
  await setBounds(HIDDEN);
  await taskbar("hide");
}

/** Brings the Flow window on screen, e.g. to sign in to Google. */
export async function showWindow(url = null) {
  await taskbar("show");
  const tab = await setBounds(SHOWN);
  if (url) await cdp(tab.webSocketDebuggerUrl, "Page.navigate", { url });
  await fetch(`${CDP()}/json/activate/${tab.id}`, { signal: AbortSignal.timeout(2000) }).catch(() => {});
}

/** Where the Flow window is: on screen or not, and the page it shows. */
export async function windowInfo() {
  if (!(await chromeUp())) return { running: false };
  const tab = await flowTab();
  if (!tab) return { running: true, url: null };
  const { webSocketDebuggerUrl } = await json("/json/version");
  const { bounds } = await cdp(webSocketDebuggerUrl, "Browser.getWindowForTarget", { targetId: tab.id });
  return { running: true, url: tab.url, onScreen: bounds.left > -10000 && bounds.windowState !== "minimized", bounds };
}

/** Opens a Flow project address in the window (used to return to the studio's own project). */
export async function openUrl(url) {
  const tab = await flowTab();
  if (!tab) throw new Error("The Flow Chrome window has no tab open.");
  await cdp(tab.webSocketDebuggerUrl, "Page.navigate", { url });
}

/** The page's own view of itself (visible or hidden): Chrome pauses hidden pages, which breaks Flow's automation. */
export async function pageVisibility() {
  const tab = await flowTab();
  const r = await cdp(tab.webSocketDebuggerUrl, "Runtime.evaluate", { expression: "document.visibilityState", returnByValue: true });
  return r.result?.value;
}
