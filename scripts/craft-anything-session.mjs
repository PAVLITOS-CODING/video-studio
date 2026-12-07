// Drives craft-anything-cli's MCP server over stdio so several tools share one browser session.
// Usage: node ca-mcp-session.mjs <cli.exe> <project.cany> <calls.json> <out.json>
import { spawn } from "node:child_process";
import fs from "node:fs";

const [cli, project, callsFile, outFile] = process.argv.slice(2);
const calls = JSON.parse(fs.readFileSync(callsFile, "utf8"));
const p = spawn(cli, ["mcp", "--clean-room", "--allow-run", "--all-tools", "--project", project], { stdio: ["pipe", "pipe", "inherit"], windowsHide: true });

let buf = "";
const waiting = new Map();
p.stdout.on("data", (d) => {
  buf += d.toString();
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id != null && waiting.has(msg.id)) {
        waiting.get(msg.id)(msg);
        waiting.delete(msg.id);
      }
    } catch {}
  }
});
let nextId = 1;
const rpc = (method, params) =>
  new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve);
    p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });

const results = [];
await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "studio-smoke", version: "1" } });
p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
const list = await rpc("tools/list", {});
const names = (list.result?.tools || []).map((t) => t.name);
results.push({ tools_listed: names.length, web_tools: names.filter((n) => n.startsWith("web_")) });
for (const c of calls) {
  const t0 = Date.now();
  const r = await rpc("tools/call", { name: c.name, arguments: c.arguments || {} });
  const text = (r.result?.content || []).map((x) => x.text || "").join("\n");
  results.push({ call: c.name, ms: Date.now() - t0, isError: !!r.result?.isError || !!r.error, error: r.error, text: text.slice(0, 6000) });
  console.log(c.name, Date.now() - t0, "ms", r.error ? "RPC ERROR" : r.result?.isError ? "TOOL ERROR" : "ok");
}
fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
p.stdin.end();
p.kill();
