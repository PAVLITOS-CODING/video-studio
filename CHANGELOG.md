# Changelog

## 2026-12-09: Motion design mode (branch `ai-engine`)

Added
- Motion design as its own kind of video: `studio/MOTION.md` (the template, plan schema, page contract and originality rule given to Claude), `node studio/cli.mjs motion new|<job>` with the steps beats -> plan -> your OK -> html -> beatcheck -> your OK -> render, and `--approve`, `--change "..."`, `--yes`, `--again`.
- Beat grid from the song with numpy (`studio/py/beats.py`, calibrated against a click train to within 10 ms), a royalty-free song and UI sounds synthesized on the PC (`studio/py/motion_audio.py`); sounds land on their events.
- Plan validator with exact errors (every beat has an action, the loop closes, formats and palettes); placing the plan on measured beats.
- One-file animation pages with a `window.seek(t)` contract and a runtime of closed-form springs (`studio/motion/runtime.js`: morphs, liquid two-edge indicators, content swaps, cursor) that loops seamlessly, plus a static check (no CSS transitions/animations, timers, requestAnimationFrame, Date, Math.random, will-change, network).
- Beat check: one still per beat, a pixel loop check (first frame = last frame) and a determinism check. Render: Playwright with a pinned, checksummed Chromium in `tools/motion` (`node studio/cli.mjs motion-setup`, falls back to Remotion's browser), 4 subframes blended for motion blur, 60 fps, music and sounds muxed, a new file name per version.
- Reference videos: bulk upload or `node studio/cli.mjs motion-batch <folder>` (resumable queue, 1-2 at a time, CPU only). Analysis cached per file in `studio-data/references/<sha1>/` (ffprobe, cuts, motion energy, keyframes and contact sheet, palette, tempo, optional speech pace); Claude reads the contact sheet into a style brief; "one per reference" or "mix"; `summary.html` per batch with reference vs result and abstracted brands.
- Web UI: "Motion design" next to "Story video" in the create box (states, colours, song or royalty-free, format, reference videos), the plan on the beat grid, the beat stills, approve or type a change, batch page with per-reference progress.
- `doctor` checks Playwright + Chromium, numpy and ffprobe. Install.bat sets up the motion browser. Claude Code skill `.claude/skills/motion-design`. Demo in `studio/examples/motion-demo`. Tests in `studio/test`.

Fixed
- Install.bat re-installed the AI studio packages on every run (a line break inside the path it checks).

## 2026-12-07: Google Flow provider (branch `ai-engine`)

Added
- Google Flow as a provider (`studio/gen/providers/flow.mjs`) through the local flow-mcp program: uses the credits of your own Flow subscription, no money. Models: Omni 1.2 Flash (image, text, first+last frame, references), Veo 3.1 Lite, Nano Banana images (0 credits). "Automatic" prefers Flow when it is connected.
- Credits as their own budget: per-generation, monthly and auto-approve limits in Settings; quotes, buttons, Usage and Home show credits. The approved estimate is Flow's `max_credits` cap; credits actually taken are recorded as confirmed.
- Settings: "Check Flow" (sign-in, open project, credits left) and a Flow on/off switch. Usage: Flow credits tile, meter and columns.
- A job flow-mcp forgot after a restart becomes "needs checking" (never resent). 6 new tests with a fake flow-mcp.

- Google Flow without touching Flow: the studio starts Flow's Chrome window off-screen and without a taskbar icon, re-opens its own project (or creates "xFlow Studio" once) and shows the window only for a one-time Google sign-in. New Google Flow panel on Home and in Settings (status, credits left, sign in, show/hide window). A missing sign-in fails a job as "not sent" before anything reaches Flow.
- Clearer playground: the Create Video / Create Image panel is now numbered steps (which AI, your pictures, describe it, camera, look, size & settings), each with one line on what it does. Settings are grouped with an explanation per option: shape as picture buttons (Landscape for YouTube, Vertical for Reels...), length, sharpness, sound, how many versions, project; Seed, HDR and Draft sit under "Advanced". Options and photo slots the model does not use are hidden instead of greyed out.
- Photo-shape check: a start/end photo whose shape differs from the clip (e.g. a square still in a 16:9 clip) is flagged in the playground and the price check, and never auto-approved, because the model crops it.

Fixed
- Auto-approve 0 now always asks, also for a 0-cost run (before, a 0-credit image started without asking).

Removed
- MiniMax H3 (its licence excludes the EU).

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
