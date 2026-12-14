// The script writer through the Claude API (an API key), for the online studio: a Claude.ai / Claude Code
// subscription is personal and may not power a service that other people use. Same contract as `claude -p` in
// brain.mjs: the prompt in, the text answer out. Images Claude may look at (callClaude's "--allowedTools Read"
// with a cwd) are sent as image blocks instead of being read from disk.
// Every call is logged in studio-data/ledger/claude.jsonl with its cost and the person who asked (STUDIO_USER),
// and counts towards the monthly Claude budget in Settings.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import Anthropic from "@anthropic-ai/sdk";
import { getSecret } from "../gen/core/secrets.mjs";
import { appendLedger, getSettings } from "../gen/core/store.mjs";
import { claudeSpend } from "../gen/budget.mjs";
import { costOf } from "../gen/director.mjs";

/** "api" when the studio must use the Claude API (the online server), otherwise the local Claude Code login. */
export const claudeBackend = () => (process.env.STUDIO_CLAUDE === "api" ? "api" : "cli");

let clientFactory = null;
/** Tests only: a fake client (no network, no cost). */
export function setStudioClientForTests(fn) {
  clientFactory = fn;
}

function client() {
  if (clientFactory) return clientFactory();
  const key = getSecret("anthropic");
  if (!key) throw new Error("The studio has no Claude API key yet. The administrator adds it on the server (ANTHROPIC_API_KEY).");
  return new Anthropic({ apiKey: key, maxRetries: 2 });
}

const IMAGE = /\.(png|jpe?g|webp)$/i;

/** The images in `dir`, made small enough for Claude (max 1568 px, JPEG), as image blocks. */
export function imageBlocks(dir) {
  if (!dir || !fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => IMAGE.test(f))
    .sort()
    .slice(0, 8)
    .flatMap((f) => {
      const src = path.join(dir, f);
      const small = path.join(dir, `.${f}.claude.jpg`);
      const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-i", src, "-vf", "scale='min(1568,iw)':'min(1568,ih)':force_original_aspect_ratio=decrease", "-frames:v", "1", "-q:v", "3", small], { windowsHide: true });
      const file = r.status === 0 && fs.existsSync(small) ? small : src;
      const type = file === src ? (/\.png$/i.test(f) ? "image/png" : /\.webp$/i.test(f) ? "image/webp" : "image/jpeg") : "image/jpeg";
      const data = fs.readFileSync(file).toString("base64");
      if (file !== src) fs.rmSync(small, { force: true });
      return [{ type: "text", text: `${f}:` }, { type: "image", source: { type: "base64", media_type: type, data } }];
    });
}

function checkBudget() {
  const s = getSettings().claude;
  const spent = claudeSpend();
  if (s.monthlyBudget > 0 && spent.cost >= s.monthlyBudget) throw new Error(`This month's Claude budget ($${s.monthlyBudget}) is used up. The administrator can raise it in Settings → Budgets.`);
}

/** Same signature as brain.callClaude: resolves with Claude's text answer. */
export async function callClaudeApi(prompt, { timeoutMs = 240000, instruction, args = [], cwd } = {}) {
  checkBudget();
  const model = process.env.STUDIO_CLAUDE_MODEL || getSettings().claude.model;
  const effort = process.env.STUDIO_CLAUDE_EFFORT || "high";
  const canLook = args.includes("Read");
  const content = [...(canLook ? imageBlocks(cwd) : []), { type: "text", text: prompt }];
  let res;
  try {
    const stream = client().beta.messages.stream(
      {
        model,
        max_tokens: 64000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: [{ type: "text", text: instruction }],
        messages: [{ role: "user", content }],
        output_config: { effort },
      },
      { timeout: timeoutMs },
    );
    res = await stream.finalMessage();
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error("Claude rejected the studio's API key. The administrator must check ANTHROPIC_API_KEY on the server.");
    if (e instanceof Anthropic.RateLimitError) throw new Error("Claude is busy right now (rate limit). Wait a minute and try again.");
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new Error("Claude took too long to answer. Try again.");
    if (e instanceof Anthropic.BadRequestError) throw new Error(`Claude API: ${e.message}`);
    if (e instanceof Anthropic.APIError) throw new Error(`Claude API error ${e.status ?? ""}: ${e.message}`);
    throw new Error(`Could not reach the Claude API (${e.message}).`);
  }
  const u = res.usage ?? {};
  const served = res.model ?? model;
  appendLedger("claude", {
    purpose: "studio",
    user: process.env.STUDIO_USER || null,
    model: served,
    inputTokens: u.input_tokens ?? 0,
    outputTokens: u.output_tokens ?? 0,
    cacheReadTokens: u.cache_read_input_tokens ?? 0,
    cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
    cost: costOf(served, u),
    stop: res.stop_reason,
  });
  if (res.stop_reason === "refusal") throw new Error(`Claude declined this request${res.stop_details?.explanation ? `: ${res.stop_details.explanation}` : "."}`);
  if (res.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off. Try a shorter request.");
  return res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}
