# xFlow AI Studio: architecture, state and roadmap

Status on 2026-12-07 (branch `ai-engine`). This document is the map of the generative part of the app: cinematic AI clips and images made through **Google Flow with the person's own subscription (credits, no money; personal use only)** or paid model APIs (fal.ai), planned by a Claude "AI Director", finished locally on the CPU.

The older story-video pipeline (script → Kokoro voice → Remotion animation) is unchanged and still reachable from the side bar ("Story video", "Projects"). Its audit is in `docs/engine/EXISTING_APPLICATION_AUDIT.md`.

## 1. What the PC can and cannot do

i5-10400, 16 GB RAM, Intel UHD 630, no NVIDIA GPU. Consequences:

- **All generative work runs remotely** (fal.ai queue API). No local diffusion or video model is realistic on this hardware.
- **Post-production is local and CPU-only** (FFmpeg): trim, crop, speed, grading, text, logo, fades, music/voice mix, upscale (Lanczos + sharpen), composition, exports. Motion interpolation (`minterpolate`) works but is slow: minutes per few seconds of 1080p.
- **AI upscaling / AI frame interpolation / AI background removal for video** would need a paid API model (later phase) or a GPU.

## 2. How a clip is made (and how money is protected)

```
Browser (no keys)                     Local server 127.0.0.1:4173 (studio/ui/server.mjs → studio/gen/api.mjs)
───────────────────                   ─────────────────────────────────────────────────────────────────────
Create Video form ── POST /quote ───▶ engine.createQuote: model available? price list current? options supported?
                                        estimate (pricing.mjs) + budgets (budget.mjs) + duplicate check
                  ◀── price check ───   (nothing is sent to any provider)
"Generate for $X" ── POST /approve ─▶ approveQuote: single-use, 15-min quote, budgets re-checked → jobs "pending"
                                      worker (engine.mjs, max 2 active):
                                        upload pictures to fal CDN (free) → submit ONCE → poll → download → thumb
                                        → billing-events: confirmed charge stored next to the estimate
```

Rules enforced in code (`studio/gen/engine.mjs`, tests in `studio/gen/test/`):

| Risk | Protection |
|---|---|
| Paid run without consent | Only an approved quote creates a job. Auto-approve only below a limit the person sets (default off) and never when there is a budget warning or a duplicate. |
| Double click / duplicate request | A quote can be used once. Identical inputs (same model, settings and picture hashes) are flagged; running them again needs an explicit tick. "Variation" is a deliberate new run. |
| Uncontrolled retries | The submit call is made once. If its answer is lost (network), the job becomes **needs checking** and is never resent; the person checks the fal request history and tells the studio whether it ran. Polling, result fetch and downloads (free) are retried. |
| Crash / restart | Jobs are files (`studio-data/creations/<id>/job.json`). On start the worker resumes polling by provider request id; a job caught "submitting" without a request id becomes needs checking. |
| Estimate ≠ charge | `cost.estimated` (our calculation) and `cost.confirmed` (fal billing-events per request id) are stored separately; budgets use the confirmed value once known. |
| Cancel | "Cancel" asks fal to stop. The UI says a charge is still possible; the outcome is recorded. |
| Wrong prices | Prices come from the official per-model pricing pages (`llms.txt`), dated in `catalog/models.json`. `gen sync` re-reads them; if a model's pricing text changed, that model is blocked until a person accepts the change. |
| Photo shape ≠ clip shape | A start or end photo whose shape differs from the clip's aspect ratio (more than 12 %) is cropped by the model: the first real Flow clip, a square still in a 16:9 clip, lost the top of the bottle cap. The playground shows a warning as soon as the photo and ratio are chosen, the price check repeats it, and such a quote is never auto-approved (`studio/gen/shape.mjs`). |
| Unsupported options | Each model's capability profile is built from its official OpenAPI schema (field names, enums, min/max). Unsupported options are disabled in the UI and refused by the server before any call. |
| Flow credits | Google Flow runs are priced in **credits**, a separate pot from money: own per-generation limit (default 30), monthly limit (default 1000) and auto-approve limit (default 0 = always ask). The approved estimate is passed to flow-mcp as `max_credits`, so flow-mcp refuses a scene whose live Flow quote is higher. Credits Flow actually took (flow-mcp reads the balance before and after) are stored as the confirmed amount. |
| flow-mcp restart | flow-mcp keeps its queue in memory. If it restarts, the studio cannot know whether Flow spent credits: the job becomes **needs checking** (look in the Flow project in Chrome), never resent. |
| Keys | Stored with Windows DPAPI (current user) under `studio-data/secrets/`. Never sent to the browser, never in the repo or an installer. The API refuses calls from other websites (Origin / Host / Sec-Fetch-Site check). |

## 3. Code map

| Path | What |
|---|---|
| `studio/gen/core/store.mjs` | data folder (`studio-data/`, or `STUDIO_DATA_DIR`), atomic JSON, ledgers (jsonl), settings, projects, tenant fields (`tenantId`, `userId` = "local" for now) |
| `studio/gen/core/secrets.mjs` | DPAPI key storage; environment variables `FAL_KEY`, `ANTHROPIC_API_KEY` win |
| `studio/gen/catalog/models.json` | the curated model list: endpoint, mode, tier, strengths, price table + source + date |
| `studio/gen/catalog/snapshot.json` | official schemas and pricing-text hashes captured from fal (in git, so the app works offline) |
| `studio/gen/catalog/capabilities.mjs` | schema → capability profile; request → native input (with validation) |
| `studio/gen/catalog/catalog.mjs` | merges catalog + snapshot + live sync; availability and stale-price detection |
| `studio/gen/pricing.mjs` | estimates (per second / per image, resolution, audio, HDR, input video, reference images), model comparison |
| `studio/gen/budget.mjs` | spend (estimated vs confirmed), per-generation / monthly / project limits, Claude spend (separate pot) |
| `studio/gen/presets.mjs` | 18 camera moves, 12 effects, 5 looks; native control where a model has one, prompt wording otherwise |
| `studio/gen/providers/fal.mjs` | fal queue REST adapter (submit, status, result, cancel, CDN upload, billing events, balance) |
| `studio/gen/providers/flow.mjs` | Google Flow through the local **flow-mcp** program (`~/flow-mcp`, its own Chrome window): talks to flow-mcp's single "owner" process over `http://127.0.0.1:8787` with the token in `~/.flow-mcp/token` (starts the owner if none runs), so the studio, Claude Code and flow-mcp's own panel never drive Flow at once. Env overrides: `FLOW_MCP_DIR`, `FLOW_MCP_HOME`, `FLOW_MCP_PORT` |
| `studio/gen/providers/mock.mjs` | free test provider: FFmpeg placeholder stamped "MOCK - NOT AI GENERATED" |
| `studio/gen/engine.mjs` | quotes, approvals, job worker, recovery, downloads, confirmed charges, history, variations |
| `studio/gen/director.mjs` | AI Director on the Claude API: analyse photos, plan concepts, improve prompts, review clips, chat |
| `studio/gen/post.mjs` | local post-production recipes and multi-clip composition (non-destructive) |
| `studio/gen/api.mjs` | HTTP routes `/api/gen/*`, `/gen-files/*`, `/gen-comp/*` |
| `studio/ui/public/gen.js`, `gen.css` | the AI studio pages (Home, Create Video, Create Image, AI Director, Camera & Effects, My Creations, Video Editor, Usage & Costs, Settings & Integrations) |
| `studio/gen/test/*.test.mjs` | 29 tests (engine, money rules, post-production, Director with a fake client, HTTP API through the real server, Google Flow against a fake flow-mcp) |

Adding a provider (e.g. a future Higgsfield API or a direct vendor API) = one file in `providers/` with the same methods (`ready, uploadFile, submit, status, result, cancel, billing, balance, download`) + catalog entries with `provider: "<id>"`. Nothing else knows provider details.

## 4. Models in the catalog (prices checked 2026-12-07)

**Google Flow (your subscription, credits):** Omni 1.2 Flash (image, text, first+last frame, references; 3–15 s; 720p 3 credits/s up to 10 s then 6/s, 360p a third of that), Veo 3.1 Lite (image, text, first+last frame; fixed 8 s, 10 credits), Nano Banana images (text, edit/place product; 0 credits). Prices from flow-mcp's playbook, checked 2026-12-07. When Flow is connected, "Automatic" prefers these.

**fal.ai (money):** Video: Seedance 2.5 Flash (image, text, references), Seedance 2.5 US-hosted, Kling 4.0 and 4.0 Flash, Kling 4.0 text, Veo 3.1 Fast (image, text, first+last frame), Wan 3.0, LTX 2.5 Fast (native camera moves). Images: Seedream 5.5 Edit (product into new scenes), FLUX 3.1. Exact endpoints and rates: `studio/gen/catalog/models.json`.

The Director recommends among these by quality mode (Economy / Balanced / Max) and budget, with a cheap draft before a final.

## 5. AI Director (Claude API)

- Uses the **Claude API with its own key** (console.anthropic.com, pay per use; the $100/month credits). It never uses the Claude Max subscription or the Claude Code login: those are personal and their terms do not allow powering an app.
- Model `claude-opus-5-5` by default (Settings can switch), structured JSON outputs, prompt caching of the system prompt, server-side fallback beta.
- Every call is logged in `studio-data/ledger/claude.jsonl` (purpose, tokens, cost) and has its own monthly budget, separate from generation costs.
- Photos are downscaled to ≤1568 px before sending. The Director is told never to invent product facts and to report only visible text.

## 6. Testing without spending money

```powershell
node --test "studio/gen/test/*.test.mjs"
```

`studio/gen/test/flow.test.mjs` runs the Flow provider against a fake flow-mcp server (no Google, no credits).

In the app, with neither Google Flow nor a fal key every generation is a **test run** through the mock provider and every result carries a "MOCK · not AI" badge. With a key, the "Test run" box still allows free pipeline checks. No paid call has been made during development.

## 7. Roadmap

| Phase | Content | State |
|---|---|---|
| 1. Engine foundation | provider-independent engine, fal adapter, mock, catalog from official schemas, price table, quotes/approvals, budgets, job recovery, DPAPI keys | **done**, tested with mocks |
| 2. Creation UI | Create Video / Image playground with dynamic options, price check, history, favorites, projects, regenerate/variation, needs-check flow | **done** (first version) |
| 3. AI Director | photo analysis, concepts (draft + final), prompt improvement, clip review with product-fidelity check, chat with "use this shot" | **done**, needs a real key for a live test |
| 4. Post-production | trim/crop/speed/grade/text/logo/fades/music/voice-over/upscale/interpolation/exports, composition | **done** (CPU); AI upscale/interpolation via API later |
| 5. Real-key validation | first paid clips with the user's approval: check each model's real output, timing, confirmed charges vs estimates; tune prompts/presets per model | **next** (needs keys) |
| 6. Quality loop | automatic draft → review → final with the Director, product-consistency scoring, more models (motion reference, video-to-video, extension) | planned |
| 7. SaaS readiness | accounts and roles, server-side secret store, per-tenant storage and limits, credit wallet and payments, admin, moderation pipeline, AI-output labelling | planned; blocked by the legal items in `docs/LEGAL-COMPLIANCE.md` |

## 8. Known limits

- Google Flow needs flow-mcp installed (`~/flow-mcp`) and Google Chrome. The studio handles the rest (`providers/flow-window.mjs`): it starts flow-mcp's Chrome window itself **off-screen and off the taskbar** (still a normal, shown window to Flow, with Chrome's background throttling switched off; the taskbar button is removed on Windows by `providers/flow-taskbar.ps1`), re-opens the studio's own Flow project (remembered in `studio-data/cache/flow-project.json`, created once as "xFlow Studio" if there is none) and hides the window again. The person signs in to Google **once** from the Google Flow panel (Home or Settings → "Sign in to Google Flow"), which shows the window only for that. `FLOW_STUDIO_WINDOW=off` leaves the window alone. flow-mcp paces generations (one at a time, 25–70 s pauses), so a Flow clip can take minutes.
- Chrome remembers the off-screen position: if flow-mcp is later started without the studio (`npm run login`, Claude Code), its window may open off-screen too. "Show Flow window" in the panel brings it back.

- Estimates for "draft" modes and some add-ons are marked approximate; the confirmed charge is the truth.
- Confirmed charges need a fal key allowed to read billing; otherwise the studio shows estimates only (and says why).
- The fal balance endpoint may be unavailable for some key types; the UI says so instead of guessing.
- Interpolation and 2× upscale are slow on this CPU.
- The model list is curated by hand; `node studio/cli.mjs gen sync` checks schemas and prices but does not add new models.
