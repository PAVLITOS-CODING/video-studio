// Claude Creative Director (Claude API with the person's own API key; never the Claude Code / claude.ai login,
// which may not power a product for other users). It looks at product photos, writes concepts and model-specific
// prompts, recommends a model, critiques frames of finished clips, and chats.
// Every call is logged with its token usage and cost in studio-data/ledger/claude.jsonl (separate from video spend).
// The Director only ADVISES: costs shown to the person always come from pricing.mjs, and nothing it says starts a
// paid generation.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import Anthropic from "@anthropic-ai/sdk";
import { getSecret } from "./core/secrets.mjs";
import { appendLedger, dirs, getSettings, readJson, writeJson, newId } from "./core/store.mjs";
import { checkClaudeBudget } from "./budget.mjs";
import { loadCatalog } from "./catalog/catalog.mjs";
import { CAMERA, EFFECTS, LOOKS } from "./presets.mjs";
import { estimateCost } from "./pricing.mjs";
import { describeUpload, readJob, creationFile } from "./engine.mjs";

// USD per million tokens (Claude API list prices, checked 2026-12-07). Used for the usage log; Anthropic's invoice is authoritative.
const PRICES = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "claude-opus-4-8": { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
};
export const DIRECTOR_MODELS = Object.keys(PRICES).slice(0, 3);
const CONV_DIR = path.join(dirs.cache, "director");
fs.mkdirSync(CONV_DIR, { recursive: true });

let clientFactory = null;
/** Tests only: replace the Claude client with a fake (no network, no cost). */
export function setClientFactoryForTests(fn) {
  clientFactory = fn;
}

function client() {
  if (clientFactory) return clientFactory();
  const key = getSecret("anthropic");
  if (!key) throw new Error("Add your Claude API key in Settings → Integrations to use the Creative Director.");
  return new Anthropic({ apiKey: key, maxRetries: 2, timeout: 180000 });
}

export function costOf(model, u) {
  const p = PRICES[model] ?? PRICES["claude-opus-5-5"];
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  return Math.round(((u.input_tokens ?? 0) * p.input + (u.output_tokens ?? 0) * p.output + cacheRead * p.cacheRead + cacheWrite * p.cacheWrite) / 1e6 * 1e6) / 1e6;
}

// ------------------------------------------------------------------ stable system prompt (cached)
function catalogText() {
  const models = loadCatalog().models.filter((m) => m.available);
  return models
    .map((m) => {
      const pr = m.profile;
      let price = "";
      try {
        const d = pr.durations?.includes(5) ? 5 : pr.durations?.[0] ?? 5;
        const res = pr.resolutions?.find((r) => /720|768|1K|1k/i.test(r)) ?? pr.resolutions?.[0];
        price = m.kind === "video" ? `~$${(estimateCost(m, { duration: d, resolution: res }).perGeneration / d).toFixed(3)}/s at ${res}` : `~$${estimateCost(m, { resolution: res }).perGeneration.toFixed(3)}/image`;
      } catch {}
      const caps = Object.entries(pr.supports).filter(([, v]) => v).map(([k]) => k).join(", ");
      return `- ${m.id}: ${m.name} (${m.vendor}) | ${m.mode} | tier ${m.tier} | ${price} | durations ${pr.durations?.join("/") ?? "-"} s | resolutions ${pr.resolutions?.join("/") ?? "-"} | aspect ${pr.aspectRatios?.join("/") ?? "-"} | inputs: ${caps} | good at: ${m.strengths.join("; ")}${m.notes ? ` | note: ${m.notes}` : ""}`;
    })
    .join("\n");
}

function systemPrompt() {
  return `You are the Creative Director inside xFlow Studio, a desktop app that makes photorealistic, cinematic AI video clips (product ads, commercials, social campaigns, luxury brand films) through paid generation APIs.

Your job: turn the person's idea into clips that look like a real high-end commercial, while protecting their money and their product's identity.

How you work:
- Think like a commercial director and DP: subject, action, camera, lens, light, set, mood, pacing. One clear idea per shot.
- Product fidelity is sacred. The product must keep its exact shape, colours, logo and label text. Prefer image-to-video or reference models when a product photo exists. Warn when an effect risks deforming the product (liquids over labels, shattering, morphing).
- Write prompts in English, concrete and visual, ordered as: subject and setting -> action/motion over time -> camera move -> lighting and look -> style. Avoid vague words ("amazing", "beautiful"). Do not ask for on-screen text unless the person wants it: generated lettering is unreliable; titles are added later in the editor.
- Never invent product facts, claims, prices, awards or customer names. If the person did not give a fact, do not state it.
- No real people's likeness, celebrities, or brands the person does not own.
- Respect what each model really supports (list below). If a camera move is a native control on a model, say so; otherwise it is only described in the prompt and may be followed loosely. Choose durations and resolutions from the model's own lists.
- Be cost-aware: suggest a cheap draft first (economy model or low resolution), then the final on a premium model. The app shows exact estimates; yours are only indicative.
- Answer in the language the person writes in (often Greek), but keep generation prompts in English.

Models available (id: name | mode | tier | indicative price | durations | resolutions | aspect ratios | inputs | strengths):
${catalogText()}

Camera presets (id: name): ${CAMERA.map((c) => `${c.id}: ${c.name}${c.native ? " (native on models with camera control)" : ""}`).join("; ")}
Effect presets: ${EFFECTS.map((e) => `${e.id}: ${e.name}`).join("; ")}
Looks: ${LOOKS.map((l) => `${l.id}: ${l.name}`).join("; ")}
Prompt notes by family (general practice, not vendor guarantees): Seedance follows the start image very faithfully and handles multi-step action in order; Veo responds well to described sound (ambience, SFX) when audio is on and to precise lighting; Kling 4.0 gives premium realism, keep prompts focused on subject motion + one camera move; LTX has real camera controls, so keep the camera out of the prompt when the native control is set; MiniMax H3 and Wan 3.0 are cheap for drafts and simple motion.`;
}

// ------------------------------------------------------------------ images for Claude
function imageBlock(file) {
  // downscale to max 1568 px JPEG (enough for vision, far fewer tokens than a 12 MP photo)
  const small = path.join(dirs.cache, "claude-img", `${path.basename(file)}-${fs.statSync(file).size}.jpg`);
  if (!fs.existsSync(small)) {
    fs.mkdirSync(path.dirname(small), { recursive: true });
    const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-vf", "scale='min(1568,iw)':'min(1568,ih)':force_original_aspect_ratio=decrease", "-frames:v", "1", "-q:v", "3", small], { windowsHide: true });
    if (r.status !== 0) throw new Error(`Could not prepare ${path.basename(file)} for Claude.`);
  }
  return { type: "image", source: { type: "base64", media_type: "image/jpeg", data: fs.readFileSync(small).toString("base64") } };
}

function framesOf(videoFile, count = 4) {
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", videoFile], { encoding: "utf8", windowsHide: true });
  const dur = Number(probe.stdout) || 4;
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = Math.max(0, (dur * (i + 0.5)) / count);
    const f = path.join(dirs.cache, "claude-img", `${path.basename(path.dirname(videoFile))}-${path.basename(videoFile)}-${i}.jpg`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", t.toFixed(2), "-i", videoFile, "-frames:v", "1", "-vf", "scale='min(1280,iw)':-2", "-q:v", "3", f], { windowsHide: true });
    if (fs.existsSync(f)) out.push({ t: Math.round(t * 10) / 10, file: f });
  }
  return out;
}

const uploadsToBlocks = (ids = []) => ids.flatMap((id) => [imageBlock(path.join(dirs.uploads, describeUpload(id).id)), { type: "text", text: `(above: uploaded file ${id})` }]);

// ------------------------------------------------------------------ the one place that calls Claude
async function ask({ purpose, messages, schema, effort, maxTokens = 8000 }) {
  checkClaudeBudget();
  const s = getSettings().claude;
  const model = s.model;
  let res;
  try {
    res = await client().beta.messages.create({
      model,
      max_tokens: maxTokens,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: systemPrompt(), cache_control: { type: "ephemeral" } }],
      messages,
      output_config: { effort: effort ?? s.effort, ...(schema ? { format: { type: "json_schema", schema } } : {}) },
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error("Claude rejected the API key (Settings → Integrations).");
    if (e instanceof Anthropic.RateLimitError) throw new Error("Claude API rate limit reached. Wait a minute and try again.");
    if (e instanceof Anthropic.BadRequestError) throw new Error(`Claude API: ${e.message}`);
    if (e instanceof Anthropic.APIError) throw new Error(`Claude API error ${e.status ?? ""}: ${e.message}`);
    throw new Error(`Could not reach the Claude API (${e.message}).`);
  }
  const u = res.usage ?? {};
  const served = res.model ?? model;
  const cost = costOf(served, u);
  appendLedger("claude", { purpose, model: served, inputTokens: u.input_tokens ?? 0, outputTokens: u.output_tokens ?? 0, cacheReadTokens: u.cache_read_input_tokens ?? 0, cacheWriteTokens: u.cache_creation_input_tokens ?? 0, cost, stop: res.stop_reason });
  if (res.stop_reason === "refusal") throw new Error(`Claude declined this request${res.stop_details?.explanation ? `: ${res.stop_details.explanation}` : "."}`);
  if (res.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off. Try a shorter request.");
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return { data: schema ? JSON.parse(text) : text, usage: { model: served, cost, inputTokens: u.input_tokens, outputTokens: u.output_tokens, cacheReadTokens: u.cache_read_input_tokens ?? 0 } };
}

// ------------------------------------------------------------------ JSON schemas (structured outputs)
const str = { type: "string" };
const strs = { type: "array", items: { type: "string" } };
const obj = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const SHOT = obj({
  modelId: str,
  why: str,
  prompt: str,
  negativePrompt: str,
  camera: str,
  effects: strs,
  look: str,
  duration: { type: "integer" },
  resolution: str,
  aspectRatio: str,
  audio: { type: "boolean" },
  risks: strs,
});

const ANALYSIS = obj({
  product: obj({ what: str, category: str, materials: strs, colors: strs, visibleText: strs, distinctiveDetails: strs, fragileDetails: strs }),
  photo: obj({ quality: str, background: str, lighting: str, problems: strs, cutoutRecommended: { type: "boolean" } }),
  audienceGuess: str,
  ideas: strs,
});

const PLAN = obj({
  understanding: str,
  questions: strs,
  concepts: { type: "array", items: obj({ title: str, idea: str, draft: SHOT, final: SHOT }) },
});

const ENHANCE = obj({ prompt: str, negativePrompt: str, changes: strs, warnings: strs });

const CRITIQUE = obj({
  overall: { type: "integer" },
  verdict: str,
  productFidelity: obj({ ok: { type: "boolean" }, issues: strs }),
  problems: { type: "array", items: obj({ frame: { type: "integer" }, issue: str, severity: str }) },
  fixes: strs,
  improvedPrompt: str,
  switchModelTo: str,
});

const CHAT = obj({ reply: str, suggestion: { anyOf: [SHOT, { type: "null" }] } });

// ------------------------------------------------------------------ public functions
export async function analyzeAssets({ uploads, brief = "" }) {
  if (!uploads?.length) throw new Error("Add at least one photo.");
  return ask({
    purpose: "analyze",
    schema: ANALYSIS,
    messages: [{ role: "user", content: [...uploadsToBlocks(uploads), { type: "text", text: `Analyse these reference photos for an AI video ad.${brief ? ` The person says: ${brief}` : ""} List only what you can see; never guess brand facts. visibleText: exact text printed on the product.` }] }],
  });
}

export async function planConcepts({ brief, uploads = [], qualityMode = getSettings().qualityMode, budgetPerClip, aspectRatio, analysis }) {
  if (!String(brief ?? "").trim()) throw new Error("Describe what you have in mind.");
  const budget = budgetPerClip ?? getSettings().budgets.perGeneration;
  return ask({
    purpose: "plan",
    schema: PLAN,
    effort: "high",
    messages: [
      {
        role: "user",
        content: [
          ...uploadsToBlocks(uploads),
          {
            type: "text",
            text: `Brief: ${brief}\nQuality mode: ${qualityMode} (economy = cheapest that works, balanced, max = best quality).\nBudget per clip: $${budget}.${aspectRatio ? ` Aspect ratio: ${aspectRatio}.` : ""}${analysis ? `\nPhoto analysis: ${JSON.stringify(analysis)}` : ""}\n${uploads.length ? "The uploaded photos are the product references (use an image or reference model)." : "No photos: use text-to-video models."}\nGive 3 distinct concepts. For each: a cheap "draft" shot to test the idea and a "final" shot. Use only model ids, preset ids, durations, resolutions and aspect ratios from the lists. camera/look: one id or "". effects: ids. Put clarifying questions in "questions" (empty if none).`,
          },
        ],
      },
    ],
  });
}

export async function enhancePrompt({ modelId, prompt, uploads = [], camera, effects = [], look }) {
  if (!String(prompt ?? "").trim()) throw new Error("Write a prompt first.");
  return ask({
    purpose: "enhance",
    schema: ENHANCE,
    effort: "low",
    maxTokens: 3000,
    messages: [{ role: "user", content: [...uploadsToBlocks(uploads.slice(0, 3)), { type: "text", text: `Rewrite this prompt for model ${modelId} so it produces a premium cinematic clip. Keep the person's intent. Selected presets (their wording is added automatically, do not repeat it): camera=${camera || "none"}, effects=${effects.join(",") || "none"}, look=${look || "none"}.\nPrompt: ${prompt}` }] }],
  });
}

export async function critiqueClip({ jobId }) {
  const job = readJob(jobId);
  if (!job || job.status !== "completed") throw new Error("Choose a finished clip.");
  const out = job.outputs[0];
  const file = creationFile(job.id, out.file);
  const frames = out.type === "video" ? framesOf(file, 4) : [{ t: 0, file }];
  const refs = [job.request.startImage, ...(job.request.referenceImages ?? [])].filter(Boolean).slice(0, 2);
  const content = [];
  if (refs.length) content.push(...uploadsToBlocks(refs), { type: "text", text: "Above: the product reference photo(s) the clip must stay faithful to." });
  frames.forEach((f, i) => content.push(imageBlock(f.file), { type: "text", text: `Frame ${i + 1} at ${f.t}s` }));
  content.push({ type: "text", text: `Review this generated clip (model ${job.modelId}${job.mock ? ", MOCK placeholder - say it is a placeholder" : ""}). Prompt used: ${job.request.prompt}\nCheck product fidelity against the reference (shape, colours, logo, label text), anatomy, physics, flicker, warped text, artefacts, and whether it looks like a premium commercial. overall: 1-10. severity: low|medium|high. switchModelTo: a model id or "".` });
  const r = await ask({ purpose: "critique", schema: CRITIQUE, effort: "high", messages: [{ role: "user", content }] });
  return { ...r, frames: frames.map((f) => f.t) };
}

// ------------------------------------------------------------------ conversation
export function listConversations() {
  return fs
    .readdirSync(CONV_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => readJson(path.join(CONV_DIR, f)))
    .filter(Boolean)
    .map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt, turns: c.turns.length }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
export const getConversation = (id) => (/^chat_[a-z0-9]+$/.test(id ?? "") ? readJson(path.join(CONV_DIR, `${id}.json`)) : null);

export async function chat({ conversationId, message, uploads = [] }) {
  const text = String(message ?? "").trim();
  if (!text) throw new Error("Write a message.");
  const conv = getConversation(conversationId) ?? { id: newId("chat"), title: text.slice(0, 60), createdAt: Date.now(), turns: [] };
  // Images are sent with the turn they were attached to; later turns refer to them by id (keeps cost down).
  const history = conv.turns.flatMap((t) => [
    { role: "user", content: [...(t.uploads?.length ? [{ type: "text", text: `[attached earlier: ${t.uploads.join(", ")}]` }] : []), { type: "text", text: t.user }] },
    { role: "assistant", content: [{ type: "text", text: JSON.stringify({ reply: t.reply, suggestion: t.suggestion ?? null }) }] },
  ]);
  const messages = [...history.slice(-20), { role: "user", content: [...uploadsToBlocks(uploads), { type: "text", text: `${text}\n\n(Reply conversationally in "reply". When a concrete clip is ready to try, also fill "suggestion" with one shot using ids from the lists; otherwise null.)` }] }];
  const r = await ask({ purpose: "chat", schema: CHAT, messages });
  conv.turns.push({ at: Date.now(), user: text, uploads, reply: r.data.reply, suggestion: r.data.suggestion, cost: r.usage.cost });
  conv.updatedAt = Date.now();
  writeJson(path.join(CONV_DIR, `${conv.id}.json`), conv);
  return { conversation: conv, usage: r.usage };
}
