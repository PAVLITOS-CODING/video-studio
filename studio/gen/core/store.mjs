// Storage layer of the generative engine. Today: files on this PC under studio-data/ (ignored by git).
// Everything goes through this module so a SaaS build can swap it for a database + object storage
// without touching the engine. Every record carries tenantId/userId ("local" on the desktop).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ROOT } from "../../lib/env.mjs";

export const DATA_DIR = process.env.STUDIO_DATA_DIR ? path.resolve(process.env.STUDIO_DATA_DIR) : path.join(ROOT, "studio-data");
export const TENANT = { tenantId: "local", userId: "local" };

export const dirs = {
  creations: path.join(DATA_DIR, "creations"),
  ledger: path.join(DATA_DIR, "ledger"),
  secrets: path.join(DATA_DIR, "secrets"),
  cache: path.join(DATA_DIR, "cache"),
  uploads: path.join(DATA_DIR, "uploads"),
};
for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });

/** Write JSON atomically (temp file + rename), so a crash never leaves half a file. */
export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(3).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 1));
  fs.renameSync(tmp, file);
}

export function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
  } catch {
    return fallback;
  }
}

/** Append-only event log (one JSON object per line). Used for money: never rewritten. */
export function appendLedger(name, event) {
  const file = path.join(dirs.ledger, `${name}.jsonl`);
  fs.appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), ...TENANT, ...event }) + "\n");
}

export function readLedger(name) {
  const file = path.join(dirs.ledger, `${name}.jsonl`);
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export const newId = (prefix) => `${prefix}_${Date.now().toString(36)}${crypto.randomBytes(4).toString("hex")}`;
export const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");
export const fileHash = (file) => sha256(fs.readFileSync(file));

/** Stable JSON (sorted keys) so equal requests hash equally. */
export function stableStringify(v) {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(",")}}`;
  return JSON.stringify(v);
}

// ------------------------------------------------------------------ settings
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");
export const DEFAULT_SETTINGS = {
  currency: "USD",
  qualityMode: "balanced", // economy | balanced | max
  budgets: {
    perGeneration: 3, // USD: one generation may not be estimated above this
    monthly: 30, // USD: hard monthly limit for video/image generations
    warnAtPercent: 80,
    autoApproveUnder: 0, // USD: 0 = every paid generation needs a click on "Approve"
  },
  credits: { perGeneration: 30, monthly: 1000, autoApproveUnder: 0 }, // Google Flow subscription credits (separate from USD)
  claude: { model: "claude-opus-5-5", effort: "medium", monthlyBudget: 20 },
  providers: { flow: { enabled: true }, fal: { enabled: true }, mock: { enabled: true } },
  // keepProviderPayloads=false sends X-Fal-Store-IO: 0 (fal keeps no request history; more private, but a result
  // that was not downloaded yet may be harder to recover). cdnDays: how long fal keeps uploaded/generated files.
  retention: { keepProviderPayloads: true, cdnDays: 30 },
};

export function getSettings() {
  const s = readJson(SETTINGS_FILE, {});
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    budgets: { ...DEFAULT_SETTINGS.budgets, ...(s.budgets ?? {}) },
    credits: { ...DEFAULT_SETTINGS.credits, ...(s.credits ?? {}) },
    claude: { ...DEFAULT_SETTINGS.claude, ...(s.claude ?? {}) },
    providers: Object.fromEntries(Object.entries({ ...DEFAULT_SETTINGS.providers, ...(s.providers ?? {}) }).map(([k, v]) => [k, { ...(DEFAULT_SETTINGS.providers[k] ?? {}), ...v }])),
    retention: { ...DEFAULT_SETTINGS.retention, ...(s.retention ?? {}) },
  };
}

export function saveSettings(patch) {
  const cur = getSettings();
  const next = {
    ...cur,
    ...patch,
    budgets: { ...cur.budgets, ...(patch.budgets ?? {}) },
    credits: { ...cur.credits, ...(patch.credits ?? {}) },
    claude: { ...cur.claude, ...(patch.claude ?? {}) },
    providers: { ...cur.providers, ...(patch.providers ?? {}) },
    retention: { ...cur.retention, ...(patch.retention ?? {}) },
  };
  for (const k of ["perGeneration", "monthly", "warnAtPercent", "autoApproveUnder"]) {
    const n = Number(next.budgets[k]);
    if (!Number.isFinite(n) || n < 0) throw new Error(`Budget "${k}" must be a number of 0 or more.`);
    next.budgets[k] = n;
  }
  if (next.budgets.autoApproveUnder > next.budgets.perGeneration) throw new Error("Auto-approve cannot be higher than the per-generation budget.");
  for (const k of ["perGeneration", "monthly", "autoApproveUnder"]) {
    const n = Number(next.credits[k]);
    if (!Number.isFinite(n) || n < 0) throw new Error(`Flow credit limit "${k}" must be a number of 0 or more.`);
    next.credits[k] = n;
  }
  if (next.credits.autoApproveUnder > next.credits.perGeneration) throw new Error("Credit auto-approve cannot be higher than the credits allowed per generation.");
  if (!["economy", "balanced", "max"].includes(next.qualityMode)) throw new Error("Unknown quality mode.");
  writeJson(SETTINGS_FILE, next);
  return next;
}

// ------------------------------------------------------------------ projects (collections of creations)
const PROJECTS_FILE = path.join(DATA_DIR, "projects.json");
export function listProjects() {
  return readJson(PROJECTS_FILE, []);
}
export function saveProject(p) {
  const all = listProjects();
  const i = all.findIndex((x) => x.id === p.id);
  const rec = { ...TENANT, budget: null, ...(i >= 0 ? all[i] : { createdAt: Date.now() }), ...p, updatedAt: Date.now() };
  if (rec.budget !== null && rec.budget !== undefined && (!Number.isFinite(Number(rec.budget)) || Number(rec.budget) < 0)) throw new Error("Project budget must be a number of 0 or more.");
  if (i >= 0) all[i] = rec;
  else all.push(rec);
  writeJson(PROJECTS_FILE, all);
  return rec;
}
