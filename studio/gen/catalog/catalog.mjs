// The model catalog the app shows: curated models.json + their input schemas.
// snapshot.json (in git) = schemas and price texts as last checked by a person.
// studio-data/cache/live-models.json = the latest automatic fetch. If a price text changed since the snapshot,
// the model is marked "price stale" and paid generation with it is blocked until someone re-checks the price.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dirs, readJson, writeJson, sha256 } from "../core/store.mjs";
import { normalizeOpenApi, profileFromSchema } from "./capabilities.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MODELS_FILE = path.join(HERE, "models.json");
export const SNAPSHOT_FILE = path.join(HERE, "snapshot.json");
export const LIVE_FILE = path.join(dirs.cache, "live-models.json");

let cached = null;
export function invalidateCatalog() {
  cached = null;
}

export function loadCatalog() {
  if (cached) return cached;
  const curated = readJson(MODELS_FILE, { models: [] }).models;
  const snap = readJson(SNAPSHOT_FILE, { endpoints: {} });
  const live = readJson(LIVE_FILE, { endpoints: {} });
  const models = curated.map((m) => {
    const s = snap.endpoints[m.endpoint];
    const l = live.endpoints[m.endpoint];
    // models with a built-in schema (Google Flow via flow-mcp) are not on fal and are not synced
    const schema = m.schema ?? l?.input ?? s?.input ?? null;
    const priceStale = Boolean(s?.pricingHash && l?.pricingHash && s.pricingHash !== l.pricingHash);
    const gone = l?.status === "missing" || l?.status === "deprecated";
    return {
      ...m,
      profile: schema ? profileFromSchema(schema, m) : null,
      schemaFrom: m.schema ? "built in (flow-mcp)" : l?.input ? `live ${l.fetchedAt}` : s?.input ? `snapshot ${s.fetchedAt}` : null,
      priceStale,
      available: Boolean(schema) && !gone,
      problem: !schema ? "Input schema not downloaded yet (run: node studio/cli.mjs gen sync)." : gone ? `fal reports this model as ${l.status}.` : priceStale ? "fal changed this model's price text since it was last checked. Re-check before paying." : null,
    };
  });
  cached = { models, byId: Object.fromEntries(models.map((m) => [m.id, m])) };
  return cached;
}

export const getModel = (id) => loadCatalog().byId[id] ?? null;

// ------------------------------------------------------------------ sync (public endpoints; a key raises the rate limit)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchRetry(url, headers, label) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, { headers });
    if (r.status === 429) {
      await sleep(4000 * (i + 1));
      continue;
    }
    return r;
  }
  throw new Error(`${label}: fal keeps answering "too many requests". Try again in a minute (or add your fal key).`);
}

export function pricingParagraph(llmsTxt) {
  const m = /^## Pricing\s*\n([\s\S]*?)(?:\nFor more details|\n## )/m.exec(llmsTxt);
  return m ? m[1].trim() : null;
}

/**
 * Downloads each curated model's schema (fal model search API) and its price text (llms.txt).
 * target "live" writes the cache; "snapshot" writes snapshot.json (only after a person checked the prices).
 */
export async function syncCatalog({ falKey = null, target = "live", only = null, log = () => {} } = {}) {
  const curated = readJson(MODELS_FILE, { models: [] }).models.filter((m) => m.provider === "fal" && (!only || only.includes(m.id)));
  const file = target === "snapshot" ? SNAPSHOT_FILE : LIVE_FILE;
  const out = readJson(file, { endpoints: {} });
  const headers = falKey ? { Authorization: `Key ${falKey}` } : {};
  for (const m of curated) {
    log(`- ${m.endpoint}`);
    const r = await fetchRetry(`https://api.fal.ai/v1/models?endpoint_id=${encodeURIComponent(m.endpoint)}&expand=openapi-3.0`, headers, m.endpoint);
    const j = await r.json().catch(() => ({}));
    const rec = j.models?.[0];
    const entry = { fetchedAt: new Date().toISOString().slice(0, 10) };
    if (!r.ok || !rec) entry.status = "missing";
    else {
      entry.status = rec.metadata?.status ?? "active";
      entry.displayName = rec.metadata?.display_name ?? null;
      entry.input = rec.openapi ? normalizeOpenApi(rec.openapi) : null;
    }
    const t = await fetchRetry(`https://fal.ai/models/${m.endpoint}/llms.txt`, {}, `${m.endpoint} pricing`);
    const text = t.ok ? pricingParagraph(await t.text()) : null;
    entry.pricingText = text;
    entry.pricingHash = text ? sha256(text) : null;
    out.endpoints[m.endpoint] = entry;
    await sleep(falKey ? 300 : 2500);
  }
  out.generatedAt = new Date().toISOString();
  writeJson(file, out);
  invalidateCatalog();
  return out;
}

/** Copy the latest automatic fetch of the given models into the snapshot: "I checked these prices". */
export function acceptLive(ids) {
  const live = readJson(LIVE_FILE, { endpoints: {} });
  const snap = readJson(SNAPSHOT_FILE, { endpoints: {} });
  const curated = readJson(MODELS_FILE, { models: [] }).models;
  const accepted = [];
  for (const m of curated.filter((x) => ids.includes(x.id) || ids.includes("all"))) {
    if (live.endpoints[m.endpoint]) {
      snap.endpoints[m.endpoint] = live.endpoints[m.endpoint];
      accepted.push(m.id);
    }
  }
  snap.generatedAt = new Date().toISOString();
  fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(snap, null, 1));
  invalidateCatalog();
  return accepted;
}
