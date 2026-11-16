# MIGRATION HANDOFF — AdsInTxt Local AI Video Studio

Written 2026-11-02 on the original PC (Windows 11, i5-13400F, 31.8 GB RAM, GTX 1650 4 GB) so the project can continue on a laptop. **This file plus the files it points to are the complete context. Do not rely on chat history.** The original PC installation is untouched and remains a fallback.

Read order for the next Claude Code session: this file → `CLAUDE.md` → `docs/PHASE2_PLAN.md` → `VIDEO_BRIEF.md` → `BRAND_GUIDE.md` → `docs/ADSINTXT_SOURCE_NOTES.md` → `SETUP_REPORT.md`.

---

## 1. What has been accomplished

**Phase 1 (complete): environment + product study.**
- Installed and **functionally tested** (real renders/transcription, not just version checks): Remotion, HyperFrames, FFmpeg/ffprobe, OpenAI Whisper (GPU), yt-dlp. Results in `SETUP_REPORT.md`; outputs in `tests/output/`.
- Installed official agent skills into `.claude/skills/` (Remotion from `remotion-dev/skills`, HyperFrames from `heygen-com/hyperframes`; recorded in `skills-lock.json`).
- Created the workspace folder structure and reusable scripts.
- Studied https://adsintxt.com/ and the full 12-slide "See how it works" presentation (`/presentation_home.html`) in a real browser: text, interactions, CSS, fonts, colors. Everything written down in `docs/ADSINTXT_SOURCE_NOTES.md`, `BRAND_GUIDE.md`, `VIDEO_BRIEF.md`.
- Wrote `BRAND_GUIDE.md`, `VIDEO_BRIEF.md`, `SETUP_REPORT.md`, `CLAUDE.md`.

**Phase 2 (just approved, NOT started in code).** The user answered "Approved, start Phase 2" to `VIDEO_BRIEF.md`. Claude loaded the Remotion skills and drafted a build plan (`docs/PHASE2_PLAN.md`). The first Phase-2 command (`npx remotion add @remotion/google-fonts @remotion/transitions`) was **rejected by the user**, who asked for this migration instead. Nothing of Phase 2 exists in code. No video has been rendered for the real explainer.

**Migration work (this task):** audit, this handoff, `scripts/setup-laptop.ps1`, `requirements-whisper.txt`, `LAPTOP_START_PROMPT.md`, a migration package, and a restore test.

## 2. Technical architecture

Everything lives in one folder (the "project root", originally `C:\Users\mavra\Desktop\AI Video Editor`). **Git:** the project root is **not** a Git repository. The only repo is a **nested** one at `video-projects/remotion-studio/.git`, created by `create-video` (one commit `6384d53 "Create new Remotion video"` on `main`; no remote, no stash, one worktree = that folder). **Uncommitted work there:** modified `src/Root.tsx` (registers `SmokeTest`) and untracked `src/SmokeTest.tsx`. Both are preserved as ordinary files in the package, and the `.git` folder travels with them; no Git commands that change anything were run for the migration (nothing committed, nothing reset). If Git on the laptop complains about "dubious ownership", run `git config --global --add safe.directory <path-to-remotion-studio>`. The folder is path-independent — nothing hard-codes `C:\Users\mavra`; scripts compute paths from their own location.

```
<root>/
  CLAUDE.md                 how Claude should drive the studio (rules, commands, layout)
  MIGRATION_HANDOFF.md, LAPTOP_START_PROMPT.md, SETUP_REPORT.md, BRAND_GUIDE.md, VIDEO_BRIEF.md
  skills-lock.json          skills CLI lockfile (npx skills experimental_install restores from it)
  requirements-whisper.txt  pinned pip packages for the Whisper venv
  .claude/skills/           Remotion + HyperFrames agent skills (copied, 5.7 MB) ; .claude/settings.local.json
  raw_footage/ references/ exports/   user's folders (ALL EMPTY on the original PC)
  video-projects/remotion-studio/     Remotion 4.0.540 project (blank scaffold + SmokeTest comp); package-lock.json present
  video-projects/hyperframes-studio/  HyperFrames 0.9.5 blank starter (index.html, hyperframes.json, CLAUDE.md/AGENTS.md from the CLI)
  scripts/                  env.ps1, transcribe.py, probe.ps1, download-reference.ps1, healthcheck.ps1, setup-laptop.ps1
  tools/whisper-venv/       Python venv (NOT migrated; recreated) ; tools/hardware-profile.json (per-machine, generated)
  tests/hf-test/            tiny HyperFrames test project ; tests/output/ test renders/transcripts (12.9 MB, included)
  docs/                     ADSINTXT_SOURCE_NOTES.md, PHASE2_PLAN.md
  animations/ product-demos/ brand-assets/ temp-render/   created, empty
```

Division of labor decided: **Remotion** = main timeline/scene composition, captions, final render. **HyperFrames** = HTML/GSAP animated pieces if needed later. **FFmpeg** = cutting/encoding/inspection. **Whisper** (isolated venv) = captions/transcripts. **yt-dlp** = only for videos the user owns/is authorized to download.

## 3. What works and what does not

Works (verified on the original PC): Remotion render of `SmokeTest` (3 s, 1080p); HyperFrames `check` + render (3 s, 1080p, hardware GPU capture); FFmpeg libx264 + `h264_nvenc`, cut/concat/scale/audio-extract; ffprobe; Whisper `small` on CUDA transcribed a synthetic sample perfectly; yt-dlp offline checks (version, extractors) — **no download was ever attempted**; `scripts/healthcheck.ps1` 7/7 PASS.

Does not / not done:
- Phase 2 video: nothing built.
- The "See how" buttons: automated clicks (mouse and script) in the embedded browser did not navigate; both links point to `/presentation_home.html` and the page works by URL. Unexplained — ask the user to click it once in a normal browser.
- Admin dashboard (`/login`) never accessed; `/tos` + privacy never read.
- Logo/illustration files not downloaded (needs user approval; listed in `brand-assets/` plan).
- Minor noise: Whisper prints Triton/CUDA-toolkit warnings (harmless); yt-dlp warns Python 3.10 is deprecated (the laptop venv will use 3.12/3.11 if available); HyperFrames starter loads GSAP from jsDelivr CDN at render time (needs internet; vendor it before final production); `hyperframes doctor` lists optional extras missing (whisper-cpp, Kokoro TTS, MusicGen, Docker) — not needed.

## 4. Important technical decisions (and why)
1. Python venv inside the project (`tools/whisper-venv`) — isolation; recreated per machine instead of copied (4.3 GB, OS/GPU-specific).
2. **PyTorch CUDA 12.6 build** on NVIDIA machines, plain CPU build otherwise. Whisper runs with `fp16=False` (GTX 16xx fp16 unreliable; harmless elsewhere).
3. Whisper model chosen by hardware: `small` on 4 GB GPU; the setup script picks `medium` for ≥10 GB VRAM, `base`/`small` on CPU by RAM. Stored in `tools/hardware-profile.json`; `transcribe` reads it.
4. FFmpeg via **winget `Gyan.FFmpeg`** (full build, includes NVENC). Node/Python/Git reused if present.
5. HyperFrames **telemetry disabled** (user wants everything local; `npx hyperframes telemetry disable`). The setup script repeats this. No HeyGen cloud rendering/publishing, no paid APIs, nothing uploaded.
6. Skills copied into the project's `.claude/skills/` (project-scoped), so they travel with the folder.
7. `download-reference.ps1` refuses to run without `-Confirm` (authorized downloads only).
8. Video approach: 16:9, English, presentation look, captions-only first cut (details/defaults in `docs/PHASE2_PLAN.md`). **These are defaults the user has not explicitly confirmed** — `VIDEO_BRIEF.md` §8 questions are still open.
9. Remotion skill rule: preview in Studio, **don't render MP4 until the user explicitly asks.**
10. Respect the product-truth rule: only claims found on adsintxt.com/presentation; list of unverifiable claims in `VIDEO_BRIEF.md` §8 and `docs/ADSINTXT_SOURCE_NOTES.md`.

## 5. Exact dependencies and versions (original PC)

| Component | Version | Source |
|---|---|---|
| Windows | 11 Pro 10.0.26300 x64 | — |
| Node.js / npm | v24.17.0 / 11.13.0 | pre-existing |
| Python | 3.10.11 (venv); also installed 3.11, 3.13, 3.14 | pre-existing |
| Git | 2.54.0.windows.1 | pre-existing |
| FFmpeg + ffprobe | 9.0.2 (gyan.dev full build; encoders libx264/265, nvenc h264/hevc/av1) | `winget install Gyan.FFmpeg` |
| Remotion | `remotion`, `@remotion/cli` 4.0.540; react/react-dom 19.3.1; typescript 5.9.3; eslint 10.12.0; prettier 3.8.1 | `video-projects/remotion-studio/package-lock.json` (use `npm ci`) |
| HyperFrames CLI | 0.9.5 (pinned in the project's npm scripts) ; GSAP 3.15.0 via CDN | `npx hyperframes@0.9.5` |
| openai-whisper | 20250625 | pip |
| PyTorch | 2.14.1+cu126 (CUDA 12.6) | pip, `--index-url https://download.pytorch.org/whl/cu126` |
| yt-dlp | 2026.10.21 | pip (in venv) |
| numpy / numba / tiktoken | 2.2.6 / 0.68.1 / 0.14.0 | pip deps |
| Whisper model | `small` (`small.pt`, 461 MB) in `%USERPROFILE%\.cache\whisper` | auto-downloaded |
| Skills | 13 Remotion skills + hyperframes, hyperframes-cli, hyperframes-registry, media-use, figma, slideshow, remotion-to-hyperframes, reverse-any-video | `skills-lock.json` |
| Chrome | stable installed (HyperFrames used system Chrome); Remotion downloads its own headless shell on first use | — |

## 6. Relevant configurations
- `video-projects/remotion-studio/remotion.config.ts`: `Config.setRspack(true)`, `setVideoImageFormat("jpeg")`, `setOverwriteOutput(true)`, `setDefaultPremountInSeconds(2)`. `src/Root.tsx` registers `MyComposition` (scaffold, empty) and `SmokeTest` (1920×1080, 90 frames, 30 fps). Engines: Node ^20.19 || ^22.13 || >=24.
- `video-projects/hyperframes-studio/hyperframes.json`: registry URL, paths (`compositions`, `compositions/components`, `assets`), `media.autoProxy: true`. `package.json` scripts pin `hyperframes@0.9.5` (dev/check/render/publish). Default canvas 1920×1080 landscape.
- `.claude/settings.local.json`: auto-allowed PowerShell/WebSearch/WebFetch permission rules Claude Code added during Phase 1 (contains long command strings from this PC; harmless, may be ignored or deleted on the laptop).
- Outside the project on the PC: `%USERPROFILE%\.hyperframes\config.json` (telemetry flag → recreated by setup script), `%USERPROFILE%\.cache\whisper\small.pt` (re-downloaded), winget FFmpeg install (reinstalled), npm cache (regenerable), Claude conversation transcript `%USERPROFILE%\.claude\projects\C--Users-mavra-Desktop-AI-Video-Editor\c573031d-….jsonl` (see §10 limitation). The Claude auto-memory folder for this project exists but is **empty**.
- No passwords, API keys or tokens exist anywhere in the project. The admin login was never used.

## 7. Known problems and pending tasks
Pending (in order): (a) confirm the open creative defaults with the user; (b) get approval to save the logo/illustration files into `brand-assets/` (or build the wordmark typographically); (c) add `@remotion/google-fonts` + `@remotion/transitions`; (d) write `SCRIPT.md` + `STORYBOARD.md` from `docs/PHASE2_PLAN.md`; (e) build the `Explainer` composition; (f) review frames in Studio with the user; (g) only on explicit request: render to `exports/`, narration, Whisper captions.
Known problems: see §3 (buttons, unaccessed dashboard, CDN dependency, deprecated-Python warning). Remotion licensing: free for individuals/teams ≤3; confirm AdsInTxt/Give IT's situation before commercial use (`remotion-license` skill). Presentation slide 12 contains personal contact details — don't put them in the video. Real names in the deck (Messi, World Cup, Panathinaikos, travelstory.gr) → use fictional stand-ins.

## 8. What was being worked on right before migration
Starting Phase 2: loaded `remotion-best-practices` and its markup/create/multi-scene/compositions/fonts/studio references, finalized the scene plan, was about to run `npx remotion add @remotion/google-fonts @remotion/transitions` (rejected by user). Zero Phase 2 files written.

## 9. Next actions on the laptop
1. Restore (below), run `scripts\setup-laptop.ps1`, confirm `healthcheck` passes.
2. Ask the user the 3–4 creative confirmations (look, English/captions-only, fictional stand-ins, logo approach) — or confirm they accept the defaults in `docs/PHASE2_PLAN.md`.
3. Resume Phase 2 at step (c) in §7. Open the Remotion Studio preview early; don't render MP4 unless asked.
4. If the laptop is much weaker/stronger, adjust `tools/hardware-profile.json` (Whisper model, render concurrency) — e.g. Remotion `--concurrency`, HyperFrames `--workers`; prefer 1080p30 draft renders while iterating.

## 10. Instructions for Claude Code on the laptop (do not redo finished work)
- **Already done — do not redo:** tool selection, tool testing, website + presentation research, `BRAND_GUIDE.md`, `VIDEO_BRIEF.md`, `SETUP_REPORT.md`, skills installation (files are in `.claude/skills/`), workspace folders, helper scripts. **Do not re-research the website** — use `docs/ADSINTXT_SOURCE_NOTES.md` (re-visit the live site only to verify something not covered or if it may have changed).
- **Only environment work that is needed:** run `scripts\setup-laptop.ps1` (idempotent; skips what exists). Do not run `npx create-video`, `hyperframes init`, or `npx skills add` again — the projects and skills are already in the folder.
- Don't create files that already exist (check first); don't overwrite the user's files in `raw_footage/`, `references/`, `exports/`; ask before destructive actions; no paid services; nothing leaves the machine.
- Then continue Phase 2 exactly at §9.
- Start every session with: `. .\scripts\env.ps1` (PowerShell) to refresh PATH and get `transcribe`.

### Windows path-length gotcha (found during the restore test)
Windows cannot launch an executable whose full path exceeds 260 characters, and Remotion's bundled Chrome lives deep inside `node_modules`. Restore the project to a **short path** (e.g. `C:\Projects\AI Video Editor`), not a deeply nested folder. `setup-laptop.ps1` warns when the path is over 100 characters.

### Platform differences (if the laptop is not Windows 11)
`setup-laptop.ps1` is Windows-only (exits otherwise). On **macOS/Linux** do the equivalent by hand: install Node ≥22.13/24 (nvm or brew/apt), Python 3.10–3.12, FFmpeg (`brew install ffmpeg` / `apt install ffmpeg`), Git; `cd video-projects/remotion-studio && npm ci`; `python3 -m venv tools/whisper-venv && tools/whisper-venv/bin/pip install torch && tools/whisper-venv/bin/pip install -r requirements-whisper.txt` (Linux+NVIDIA: use the cu126 index URL; Apple Silicon: default torch uses MPS/CPU — Whisper on CPU is fine, `fp16=False` already set); `npx hyperframes@0.9.5 telemetry disable && npx hyperframes@0.9.5 browser ensure`. Translate `scripts/*.ps1` (small: env, probe, download-reference, healthcheck) to bash — they are ~10 lines each and `transcribe.py` is already portable. Paths in `tools/whisper-venv/Scripts/python.exe` become `tools/whisper-venv/bin/python`. NVENC does not exist on Mac/AMD/Intel-only laptops (use libx264 or VideoToolbox/QSV). Laptops with hybrid graphics: make sure Chrome/render use the discrete GPU if available.

### Claude Code conversation history — limitation
Claude Code stores chat transcripts per machine under `~/.claude/projects/<path-encoded-folder-name>/`. A transcript is bound to the original folder path and to the original machine's Claude installation; a new session on the laptop **starts with no memory of this conversation** even if the JSONL is copied. A copy of the transcript is included in the migration folder for reference/reading only (it is long, private, and not needed). All essential knowledge has been written into the project files listed above, so resuming from `LAPTOP_START_PROMPT.md` is the supported path. The project-specific Claude memory folder was empty, so nothing is lost there.
