# Legal, licensing and compliance notes (AI studio)

Status 2026-12-07. Written by an engineer from the public terms, **not legal advice**. Any point marked **UNCLEAR** or **BLOCKER** stays a launch blocker for selling the product or the clips to third parties until a lawyer or the provider confirms it in writing. Using the studio internally, for your own projects, is not blocked by these items, except where noted.

## 1. Launch blockers (must be resolved before a commercial / SaaS release)

| # | Item | Why | What resolves it |
|---|---|---|---|
| B1 | **fal.ai: offering the studio to other people** | fal Terms of Service: §4(a) the Services are for your own internal use; §4(b) the API may be integrated into a "Customer Solution", but the licence is non-sublicensable and the APIs must not be exposed directly to end users; §6(e)(iv) no selling/reselling the Services; §6(e)(vi) no competing product; §6(e)(ix) integration software needs fal's written authorisation; §6(e)(xii) no service-bureau or third-party benefit; API Services §2.5 requires end-user agreements. A studio whose main value is "generate with fal models" sold to others is close to several of these. | Written enterprise/reseller agreement with fal, **or** a bring-your-own-key model where every customer has their own fal account and contract (the current design already supports BYOK). |
| B2 | **No bundled API keys** | A developer key inside a distributed desktop app would be extractable and breach fal §6(e)(viii) (credential sharing) and Anthropic's terms. | Never ship keys. Today: each installation stores its own keys (DPAPI). SaaS: server-side secret manager, keys never reach clients. |
| B3 | **Model vendors' own terms** (ByteDance Seedance/Seedream, Kuaishou Kling, Google Veo, Alibaba Wan, Lightricks LTX, Black Forest Labs FLUX) | fal shows a "Commercial use" badge, but the vendors' licence terms passed through fal are not published on the model pages. Some vendor licences restrict use by large companies, certain regions or competing services. | **UNCLEAR.** Ask fal for the pass-through terms per model, and list in `catalog/models.json` which models are "commercially approved" vs "internal only". Until then all models count as internal-only for resale purposes. |
| B4 | **Ownership of outputs** | fal's terms do not expressly assign output ownership to the customer; AI output may not be copyrightable in some jurisdictions (e.g. US Copyright Office guidance on human authorship). | **UNCLEAR.** Confirm with fal (and vendors); tell customers plainly what rights they get. |
| B5 | **EU AI Act Art. 50 transparency** | Providers/deployers of generative systems must mark synthetic audio/video/images in a machine-readable way and disclose deepfakes; applicable from 2 Aug 2026 per our reading (verify against EUR-Lex and any "Digital Omnibus" postponement). | Add machine-readable marking (e.g. C2PA manifest or metadata tag) to exports and a visible "AI-generated" disclosure option; document it in the user terms. **Not yet implemented.** |
| B6 | **Personal data / likeness** | fal's Acceptable Use Policy forbids non-consensual likeness, biometric misuse and deepfakes; CSAM is reported. Users may upload photos of people. | Upload consent checkbox for photos of people, moderation step before submission in the SaaS version, abuse reporting, logging. |
| B7 | **Remotion licence** (story-video part) | Free for individuals and companies of up to 3 people. Automated/server rendering for customers: "Automators" licence ($0.01 per render, $100/month minimum per their pricing page). User-uploaded Remotion code is not allowed. Telemetry cannot be switched off client-side. | Buy the right Remotion licence before a SaaS launch that renders story videos for customers. The AI clip part does not use Remotion. |
| B9 | **Google Flow through flow-mcp** | flow-mcp automates Flow's web interface in a Chrome window. Its own README warns that automated use may be against Google's terms; a Google AI subscription (Flow Pro) is a personal consumer plan. It cannot power a product or service for other people, and its clips' commercial-use terms follow Google's consumer terms for Flow. | **BLOCKER for any commercial or shared use.** Personal use only, at the account owner's own risk. A commercial version must use a paid API with commercial terms instead (e.g. fal.ai, or Google's Vertex AI / Gemini API for Veo under a business agreement). |
| B8 | **xFlow / Concat editor (AGPL-3.0)** | Downloaded separately and run as a separate program (not linked). Offering it inside a network service would trigger AGPL source-offer duties. | Keep it a separate optional download; never modify it inside the product, or provide source. |

## 2. Anthropic (AI Director)

- **Claude Max / Pro subscription and Claude Code login:** consumer terms; not for powering an app or automated service. The studio therefore uses only an **API key** for the AI Director. (`claude -p` remains only in the older story-video script writer, which is a personal tool; for a commercial version that part must also move to the API.)
- **Commercial Terms (API):** building products on the API is allowed; no reselling raw API access or building a competing model without approval; tell users that outputs may be inaccurate (the UI states that the Director can be wrong and never invents product facts by instruction).
- Usage is logged separately (`studio-data/ledger/claude.jsonl`) with its own monthly budget.

## 3. fal.ai, other points

- Credits are non-refundable and expire after 365 days; liability is capped (greater of $50 or 12 months of fees). Users must be 18+.
- **Data:** request payloads are kept in fal's request history for 90 days by default. Setting "keep provider payloads" off sends `X-Fal-Store-IO: 0` (no history; harder recovery after a crash). Uploaded files on fal's CDN get an expiry (`X-Fal-Object-Lifecycle-Preference`, default 30 days in Settings).
- fal's DPA is incorporated in its terms (EU Standard Contractual Clauses, Module 2; Irish law). Third-party model vendors receive the content needed to run a request.
- The "US-hosted" Seedance variant runs in the United States; it does not make the processing EU-resident.

## 4. GDPR and retention (for a commercial version)

- Roles: for SaaS, the operator is controller for account data and processor for customer uploads; fal and Anthropic are sub-processors (list them in the privacy notice, sign their DPAs).
- Data kept locally today: uploads (`studio-data/uploads`, content-hashed), creations, ledgers, conversations with the Director (`studio-data/cache/director`). Nothing is deleted automatically yet. **To do:** retention settings (auto-delete uploads/creations after N days), export/delete per user, deletion also of fal CDN files where possible.
- Ledgers keep cost records after a creation is deleted (needed for accounting); they contain no images.

## 5. Moderation and AI transparency (to do for SaaS)

- Pre-submission check of prompts and uploaded images (provider moderation APIs or a classifier), refusal messages, audit log.
- Output labelling (B5), "made with AI" disclosure guidance for ads (platform rules: Meta, TikTok, YouTube require AI-content labels in some cases).

## 6. Licence inventory

| Component | Use | Licence |
|---|---|---|
| `@fal-ai/client` 1.11 | CDN upload helper | MIT |
| `@anthropic-ai/sdk` 1.17 | Claude API client | Apache-2.0 |
| their dependencies (`@msgpack/msgpack` ISC, `robot3` BSD-2-Clause, `fast-sha256` Unlicense, `eventsource-parser`, `json-schema-to-ts`, `ts-algebra`, `standardwebhooks`, `@stablelib/base64`, `@babel/runtime` MIT, `@opentelemetry/api` Apache-2.0) | runtime | as listed |
| flow-mcp (GTAI-1/flow-mcp), installed separately in the user folder | drives Google Flow for the person's own subscription | its repository licence + Google's terms (B9) |
| fal.ai service + hosted models | generation | fal Terms of Service + vendor terms (B1, B3) |
| Claude API | AI Director | Anthropic Commercial Terms |
| FFmpeg | post-production, mock provider | LGPL/GPL (installed separately, run as a program) |
| Remotion | story videos | Remotion licence (B7) |
| Kokoro, ISNet, Real-ESRGAN, three.js, Plus Jakarta Sans, Concat | see `THIRD_PARTY.md` | as listed there |

## 7. Internal vs commercially approved models

Until B3 is resolved, every model in `studio/gen/catalog/models.json` is **internal use only** for the purpose of reselling the service. Clips made for your own business are covered by fal's "Commercial use" badge as far as fal's own terms go, with the output-ownership question (B4) still open.
