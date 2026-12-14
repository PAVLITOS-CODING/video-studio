// API keys. Never in git, never sent to the browser, never in the installer.
// Windows: encrypted with DPAPI (CurrentUser scope), so the file is useless on another PC or Windows account.
// Linux/macOS (the online server): AES-256-GCM with a random master key kept in its own 0600 file
// (STUDIO_SECRET_KEY_FILE, default studio-data/secrets/.master.key). On the server the keys normally come from the
// root-only environment file instead (/etc/xflow-studio/studio.env), which is read first.
// Order of lookup: environment variable (FAL_KEY / ANTHROPIC_API_KEY) -> encrypted file.
// SaaS later: replace this module with a server-side secret manager; the engine only calls getSecret().
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { dirs } from "./store.mjs";

export const SECRET_NAMES = {
  fal: { env: "FAL_KEY", label: "fal.ai API key" },
  anthropic: { env: "ANTHROPIC_API_KEY", label: "Claude API key" },
};

const file = (name) => path.join(dirs.secrets, `${name}.dpapi`);
const win = process.platform === "win32";

function ps(script, input) {
  const r = spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], { input, encoding: "utf8", windowsHide: true });
  if (r.status !== 0) throw new Error(`Windows secure storage failed: ${(r.stderr || "").trim().slice(0, 200)}`);
  return r.stdout.trim();
}

// The secret travels on stdin, never on the command line (command lines are visible to other processes).
const PROTECT = "Add-Type -AssemblyName System.Security; $s=[Console]::In.ReadToEnd(); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($s),$null,'CurrentUser'))";
const UNPROTECT = "Add-Type -AssemblyName System.Security; $s=[Console]::In.ReadToEnd(); [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($s),$null,'CurrentUser'))";

// ------------------------------------------------------------------ Linux / macOS
const masterFile = () => process.env.STUDIO_SECRET_KEY_FILE || path.join(dirs.secrets, ".master.key");
function masterKey() {
  const f = masterFile();
  if (!fs.existsSync(f)) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, crypto.randomBytes(32).toString("base64"), { mode: 0o600, flag: "wx" });
  }
  const k = Buffer.from(fs.readFileSync(f, "utf8").trim(), "base64");
  if (k.length !== 32) throw new Error(`The key file ${f} is damaged.`);
  return k;
}
export function sealSecret(v) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", masterKey(), iv);
  const ct = Buffer.concat([c.update(v, "utf8"), c.final()]);
  return "v1:" + Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}
export function openSecret(raw) {
  if (!raw.startsWith("v1:")) return Buffer.from(raw, "base64").toString("utf8"); // written by an older version (encoded only)
  const b = Buffer.from(raw.slice(3), "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", masterKey(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

const cache = new Map();

export function setSecret(name, value) {
  if (!SECRET_NAMES[name]) throw new Error("Unknown key.");
  const v = String(value ?? "").trim();
  if (v.length < 8 || /\s/.test(v)) throw new Error("That does not look like an API key.");
  if (win) fs.writeFileSync(file(name), ps(PROTECT, v));
  else fs.writeFileSync(file(name), sealSecret(v), { mode: 0o600 });
  cache.set(name, v);
}

export function deleteSecret(name) {
  fs.rmSync(file(name), { force: true });
  cache.delete(name);
}

export function getSecret(name) {
  const env = process.env[SECRET_NAMES[name]?.env];
  if (env) return env.trim();
  if (cache.has(name)) return cache.get(name);
  if (!fs.existsSync(file(name))) return null;
  const raw = fs.readFileSync(file(name), "utf8").trim();
  const v = win ? ps(UNPROTECT, raw) : openSecret(raw);
  cache.set(name, v);
  return v;
}

/** What the UI may see: whether a key exists and its last 4 characters. */
export function secretStatus() {
  const out = {};
  for (const [name, meta] of Object.entries(SECRET_NAMES)) {
    let v = null;
    try {
      v = getSecret(name);
    } catch {}
    out[name] = { set: Boolean(v), hint: v ? `…${v.slice(-4)}` : null, from: process.env[meta.env] ? "environment" : v ? "encrypted file" : null, label: meta.label };
  }
  return out;
}
