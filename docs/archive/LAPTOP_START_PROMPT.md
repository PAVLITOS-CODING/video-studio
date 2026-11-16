# Paste this into a fresh Claude Code session on the laptop

Open Claude Code **with the restored project folder as the working directory** (the folder that contains `CLAUDE.md` and `MIGRATION_HANDOFF.md`), then paste everything inside the box below.

```text
You are continuing an existing project, not starting a new one. This folder is "AdsInTxt — Local AI Video Studio": a local, Claude-Code-driven studio (Remotion, HyperFrames, FFmpeg, Whisper, yt-dlp) to produce a professional, very simple animated product-explainer video for AdsInTxt (https://adsintxt.com/). It was migrated from my old PC to this laptop because the PC was too weak for video production. All essential context is in files in this folder; you have no memory of earlier conversations, and that is expected.

STEP 1 — Read, in this order, before doing anything else:
1. MIGRATION_HANDOFF.md  (what was done, architecture, decisions, versions, pending work, rules for you)
2. CLAUDE.md
3. docs/PHASE2_PLAN.md
4. VIDEO_BRIEF.md, BRAND_GUIDE.md, docs/ADSINTXT_SOURCE_NOTES.md, SETUP_REPORT.md
Then inspect the folder (ls, scripts/, video-projects/, .claude/skills/, tests/output/) and tell me in a short summary what you found and which milestone we are at.

STEP 2 — Restore the environment WITHOUT redoing finished work:
- Detect this laptop's OS, CPU, GPU, RAM, disk (the setup script does this).
- Run: powershell -ExecutionPolicy Bypass -File .\scripts\setup-laptop.ps1 -DetectOnly   and show me the result.
- If the OS is Windows: run the script without -DetectOnly (it installs only what is missing via winget/official sources, runs `npm ci`, recreates the Whisper venv with a PyTorch build that fits this laptop's GPU/CPU, picks a Whisper model for this hardware, disables HyperFrames telemetry, and runs scripts\healthcheck.ps1). If it asks for administrator rights or does anything major, ask me first.
- If the OS is NOT Windows: follow "Platform differences" in MIGRATION_HANDOFF.md and port the few small scripts in scripts/ instead of using setup-laptop.ps1.
- Do NOT re-run create-video, hyperframes init, or `npx skills add`; the projects and skills are already in the folder. Do NOT re-research the website; use docs/ADSINTXT_SOURCE_NOTES.md. Do not overwrite or delete anything in raw_footage/, references/, exports/.
- If anything fails, investigate and fix it; do not report success until scripts\healthcheck.ps1 passes (Remotion render, HyperFrames render, FFmpeg, ffprobe, yt-dlp, Whisper). Tell me the hardware profile that was chosen (tools\hardware-profile.json) and any performance differences from the old PC (GTX 1650 4 GB; Whisper "small").

STEP 3 — Check whether large media from the old PC still needs copying (raw_footage/, references/, exports/ were EMPTY on the old PC, so normally nothing). If anything is missing compared with MIGRATION_HANDOFF.md, tell me exactly what.

STEP 4 — Continue from the exact milestone: Phase 2 had just been approved by me ("Approved, start Phase 2") but NO Phase 2 code exists yet. Resume at the first pending item in MIGRATION_HANDOFF.md §7: first ask me, in one short message, to confirm or change the creative defaults in docs/PHASE2_PLAN.md (look = presentation style; English captions-only first cut; fictional stand-ins instead of real names; typographic wordmark unless I approve saving the real logo from the site). After I answer: add the Remotion packages, write SCRIPT.md and STORYBOARD.md from the plan, then build the "Explainer" composition in video-projects/remotion-studio, opening the Remotion Studio preview early. Do NOT render MP4s unless I explicitly ask. Never invent product features: only use what docs/ADSINTXT_SOURCE_NOTES.md supports; keep illustrative data labelled illustrative.

RULES: everything stays local (no uploading footage/assets, no paid APIs without my approval); don't download anything from the internet beyond tool installs and the Whisper model without telling me the file, source and size first; ask before destructive changes; update MIGRATION_HANDOFF.md's "What is done / next" section (or a new PROGRESS.md) as you reach milestones so a future migration is painless.
```
