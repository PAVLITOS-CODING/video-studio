// fal.ai adapter. Documented REST queue API (https://fal.ai/docs/documentation/model-apis/inference/queue):
//   submit POST queue.fal.run/<endpoint>  -> request_id, status_url, response_url, cancel_url
//   status GET <status_url>?logs=1         -> IN_QUEUE | IN_PROGRESS | COMPLETED (+ error)
//   result GET <response_url>
//   cancel PUT <cancel_url>                -> 200 removed | 202 cancellation requested | 400 already completed | 404
// Uploads use the official @fal-ai/client storage helper (the raw upload API is not documented).
// The submit call is never retried automatically: a retry after a lost answer could be charged twice.
import fs from "node:fs";
import path from "node:path";
import { getSecret } from "../core/secrets.mjs";
import { getSettings } from "../core/store.mjs";

const QUEUE = "https://queue.fal.run";
const API = "https://api.fal.ai/v1";
const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4" };

export class ProviderError extends Error {
  constructor(message, { status, retryable = false, accepted = null } = {}) {
    super(message);
    this.status = status;
    this.retryable = retryable;
    // accepted: true = provider has the job, false = it surely did not, null = unknown (network failure mid-request)
    this.accepted = accepted;
  }
}

function key() {
  const k = getSecret("fal");
  if (!k) throw new ProviderError("No fal.ai key yet. Add it in Settings → Integrations.", { accepted: false });
  return k;
}

const auth = () => ({ Authorization: `Key ${key()}` });

function friendly(status, body) {
  const msg = body?.detail?.[0]?.msg ?? body?.detail ?? body?.error?.message ?? body?.message ?? (typeof body === "string" ? body : "");
  if (status === 401 || status === 403) return "fal.ai rejected the key (check it in Settings → Integrations).";
  if (status === 402) return "fal.ai says the account has no balance left. Top up on fal.ai, then try again.";
  if (status === 422) return `fal.ai did not accept the settings: ${typeof msg === "string" ? msg : JSON.stringify(msg).slice(0, 300)}`;
  if (status === 429) return "fal.ai is rate-limiting this account. Wait a minute.";
  return `fal.ai error ${status}${msg ? `: ${String(typeof msg === "string" ? msg : JSON.stringify(msg)).slice(0, 300)}` : ""}`;
}

async function call(url, opts = {}, { retries = 0 } = {}) {
  for (let attempt = 0; ; attempt++) {
    let r;
    try {
      r = await fetch(url, { ...opts, headers: { ...auth(), ...(opts.headers ?? {}) } });
    } catch (e) {
      if (attempt < retries) {
        await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
        continue;
      }
      throw new ProviderError(`Could not reach fal.ai (${e.cause?.code ?? e.message}).`, { retryable: true, accepted: null });
    }
    const text = await r.text();
    let body;
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      body = text;
    }
    if ((r.status === 429 || r.status >= 500) && attempt < retries) {
      await new Promise((res) => setTimeout(res, 2000 * (attempt + 1)));
      continue;
    }
    return { status: r.status, ok: r.ok, body };
  }
}

export const fal = {
  id: "fal",
  label: "fal.ai",
  real: true,

  ready() {
    try {
      key();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: e.message };
    }
  },

  async uploadFile(file) {
    const { createFalClient } = await import("@fal-ai/client");
    const client = createFalClient({ credentials: key() });
    const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
    const blob = new Blob([fs.readFileSync(file)], { type });
    try {
      return await client.storage.upload(blob);
    } catch (e) {
      throw new ProviderError(`Uploading ${path.basename(file)} to fal.ai failed: ${e.message}`, { retryable: true, accepted: false });
    }
  },

  /** One attempt only. Unknown outcome => ProviderError with accepted:null (the job is then marked "needs checking"). */
  async submit({ endpoint, input }) {
    const s = getSettings();
    const headers = { "Content-Type": "application/json", "X-Fal-Object-Lifecycle-Preference": JSON.stringify({ expiration_duration_seconds: Math.round((s.retention.cdnDays || 30) * 86400) }) };
    if (!s.retention.keepProviderPayloads) headers["X-Fal-Store-IO"] = "0";
    const r = await call(`${QUEUE}/${endpoint}`, { method: "POST", headers, body: JSON.stringify(input) });
    if (!r.ok) throw new ProviderError(friendly(r.status, r.body), { status: r.status, accepted: false });
    if (!r.body.request_id) throw new ProviderError("fal.ai answered without a request id.", { accepted: null });
    return { requestId: r.body.request_id, statusUrl: r.body.status_url, responseUrl: r.body.response_url, cancelUrl: r.body.cancel_url, queuePosition: r.body.queue_position ?? null };
  },

  async status(job) {
    const r = await call(`${job.provider.statusUrl}?logs=1`, {}, { retries: 3 });
    if (!r.ok) throw new ProviderError(friendly(r.status, r.body), { status: r.status, retryable: true, accepted: true });
    const b = r.body;
    const logs = (b.logs ?? []).map((l) => l.message).filter(Boolean).slice(-5);
    if (b.status === "IN_QUEUE") return { state: "queued", queuePosition: b.queue_position ?? null, logs };
    if (b.status === "IN_PROGRESS") return { state: "processing", logs };
    if (b.status === "COMPLETED") return b.error ? { state: "failed", error: `${b.error_type ? `${b.error_type}: ` : ""}${b.error}`, logs } : { state: "completed", logs };
    return { state: "processing", logs, raw: b.status };
  },

  async result(job) {
    const r = await call(job.provider.responseUrl, {}, { retries: 3 });
    if (!r.ok) throw new ProviderError(friendly(r.status, r.body), { status: r.status, retryable: r.status >= 500, accepted: true });
    const b = r.body;
    const outputs = [];
    const add = (f, type) => f?.url && outputs.push({ url: f.url, type, contentType: f.content_type ?? null, width: f.width ?? null, height: f.height ?? null, fileName: f.file_name ?? null });
    add(b.video, "video");
    for (const v of b.videos ?? []) add(v, "video");
    for (const im of b.images ?? []) add(im, "image");
    add(b.image, "image");
    add(b.audio, "audio");
    if (!outputs.length) throw new ProviderError("fal.ai finished but returned no file.", { accepted: true });
    return { outputs, seed: b.seed ?? null, raw: b };
  },

  async cancel(job) {
    const r = await call(job.provider.cancelUrl, { method: "PUT" });
    if (r.status === 200) return { result: "removed_from_queue" };
    if (r.status === 202) return { result: "cancellation_requested" };
    if (r.status === 400) return { result: "already_completed" };
    if (r.status === 404) return { result: "not_found" };
    throw new ProviderError(friendly(r.status, r.body), { status: r.status });
  },

  /** Charges fal actually billed for these requests (needs a key with billing permission). */
  async billing(requestIds, sinceIso) {
    const qs = new URLSearchParams({ request_id: requestIds.join(","), start: sinceIso.slice(0, 10), limit: "100" });
    const r = await call(`${API}/models/billing-events?${qs}`, {}, { retries: 2 });
    if (r.status === 401 || r.status === 403) throw new ProviderError("This fal key cannot read billing (create a key with the BILLING or FULL preset to see confirmed charges).", { status: r.status });
    if (!r.ok) throw new ProviderError(friendly(r.status, r.body), { status: r.status });
    return (r.body.billing_events ?? []).map((e) => ({ requestId: e.request_id, endpoint: e.endpoint_id, at: e.timestamp, quantity: e.quantity, unit: e.unit, unitPrice: e.unit_price, costTotal: e.cost_total, currency: "USD" }));
  },

  async balance() {
    const r = await call(`${API}/account/billing?expand=credits`, {}, { retries: 1 });
    if (r.status === 401 || r.status === 403) return { available: false, reason: "This key cannot read the balance (needs the BILLING preset)." };
    if (!r.ok) return { available: false, reason: friendly(r.status, r.body) };
    const c = r.body.credits;
    return c ? { available: true, amount: c.current_balance, currency: c.currency ?? "USD" } : { available: false, reason: "fal did not report a balance." };
  },

  /** Live unit prices (key required). Used to cross-check the published price table. */
  async unitPrices(endpoints) {
    const r = await call(`${API}/models/pricing?endpoint_id=${encodeURIComponent(endpoints.join(","))}`, {}, { retries: 1 });
    if (!r.ok) throw new ProviderError(friendly(r.status, r.body), { status: r.status });
    return r.body.prices ?? [];
  },

  async download(url, dest) {
    let lastErr;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const tmp = `${dest}.part`;
        fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
        fs.renameSync(tmp, dest);
        return dest;
      } catch (e) {
        lastErr = e;
        await new Promise((res) => setTimeout(res, 2000 * (attempt + 1)));
      }
    }
    throw new ProviderError(`Downloading the result failed (${lastErr?.message}). It will be retried.`, { retryable: true, accepted: true });
  },
};
