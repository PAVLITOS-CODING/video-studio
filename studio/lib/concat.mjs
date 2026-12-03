// Thin client for Concat (https://github.com/jub0t/concat), the free local video editor.
// We never link or copy its code: we start `concat --mcp headless` as a separate program and talk
// JSON-RPC over stdio. That keeps its AGPL licence out of this repo. It is optional: if Concat is
// not installed, the studio simply skips the finishing step.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

export function findConcat() {
  const env = process.env.CONCAT_EXE;
  const candidates = [
    env,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Programs", "Concat", "concat.exe"),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, "Concat", "concat.exe"),
    "/Applications/Concat.app/Contents/MacOS/concat",
    "/usr/bin/concat",
  ].filter(Boolean);
  return candidates.find((c) => fs.existsSync(c)) ?? null;
}

/** Starts Concat's headless MCP server. Returns { tool(name, args), close() }. */
export async function openConcat({ exe = findConcat(), roots = [] } = {}) {
  if (!exe) throw new Error("Concat is not installed (set CONCAT_EXE or install it from https://concatapp.com).");
  // Concat only writes under the home folder unless CONCAT_MCP_ROOTS lists more places.
  const env = { ...process.env, CONCAT_MCP_ROOTS: [process.env.CONCAT_MCP_ROOTS, ...roots].filter(Boolean).join(path.delimiter) };
  const p = spawn(exe, ["--mcp", "headless"], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true, env });
  let buf = "";
  let nextId = 0;
  const waiters = new Map();
  p.stdout.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        const m = JSON.parse(line);
        if (m.id != null && waiters.has(m.id)) waiters.get(m.id)(m);
      } catch {}
    }
  });
  const dead = new Promise((_, rej) => p.on("error", rej));
  const call = (method, params) =>
    Promise.race([
      new Promise((resolve) => {
        const id = ++nextId;
        waiters.set(id, resolve);
        p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      }),
      dead,
    ]);
  await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "video-studio", version: "1" } });
  p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const tool = async (name, args = {}) => {
    const r = await call("tools/call", { name, arguments: args });
    if (r.error) throw new Error(`${name}: ${JSON.stringify(r.error)}`);
    if (r.result.isError) throw new Error(`${name}: ${r.result.content?.[0]?.text}`);
    return r.result.structuredContent ?? JSON.parse(r.result.content[0].text);
  };
  return { tool, close: () => p.kill() };
}
