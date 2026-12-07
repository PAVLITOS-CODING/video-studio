# Changelog

## 2026-12-07: AI Studio (branch `ai-engine`)

Added
- Generative engine `studio/gen/`: provider-independent job queue with quotes, single-use approvals, budgets (per generation, monthly, per project, auto-approve limit), duplicate protection, no blind resubmits ("needs checking"), crash recovery, downloads, thumbnails, estimated vs confirmed charges (fal billing events).
- fal.ai provider (queue REST, CDN upload, cancel, billing, balance) and a free mock provider whose output is stamped "MOCK - NOT AI GENERATED".
- Curated catalog of 15 fal models with capability profiles from their official schemas, dated price table from the official pricing pages, live sync and stale-price blocking (`node studio/cli.mjs gen sync|accept`).
- Camera (18), effect (12) and look (5) presets, native where a model has a control, prompt-based otherwise.
- AI Director on the Claude API (own key): photo analysis, three concepts with draft and final shots, prompt improvement, clip review with product-fidelity check, chat with "use this shot". Separate cost ledger and monthly budget.
- Local post-production: trim, crop, speed, grading, text, logo, fades, music, Kokoro voice-over, upscale, interpolation, MP4/WebM/MOV/GIF, multi-clip composition. Originals are never changed.
- Web UI sections: AI Studio home, Create Video, Create Image, AI Director, Camera & Effects (animated previews), My Creations, Video Editor, Usage & Costs, Settings & Integrations.
- Keys encrypted with Windows DPAPI; API protected against calls from other websites.
- Docs: `docs/AI-STUDIO.md`, `docs/LEGAL-COMPLIANCE.md`; 20 automated tests.

Changed
- The app opens on the AI Studio; the story-video maker stays in the side bar ("Story video", "Projects").
- `Install.bat` / updater install the AI studio packages (`studio/package.json`); `doctor` checks them.
