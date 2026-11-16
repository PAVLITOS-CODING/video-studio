# Phase 1 Setup Report — AdsInTxt Local AI Video Studio

Date: 2026-11-02 · Machine: Windows 11 Pro (10.0.26300, x64)

## 1. Hardware and compatibility
| Item | Value | Verdict |
|---|---|---|
| CPU | Intel Core i5-13400F, 10 cores / 16 threads | Good for Remotion/HyperFrames parallel capture |
| RAM | 31.8 GB | Plenty |
| GPU | NVIDIA GeForce GTX 1650, 4 GB VRAM, driver 610.88 | Works; VRAM limits Whisper to `small` (`medium` is borderline) |
| Disk | C: 132.8 GB free before install | Enough; ~tens of GB headroom for renders |
| Existing tools reused | Node v24.17.0, npm 11.13.0, Git 2.54, Python 3.10.11 (+3.13/3.14), Chrome, winget | No reinstall needed |

No administrator permission or major system change was required. No system settings were modified.

## 2. Installed tools and versions
| Tool | Version | How / where |
|---|---|---|
| FFmpeg + ffprobe | 9.0.2 (Gyan full build) | `winget install Gyan.FFmpeg` (PATH updated; new shells see it, `scripts\env.ps1` refreshes PATH for the current one) |
| Remotion | 4.0.540 | `video-projects/remotion-studio` (from `create-video --blank`) |
| Remotion agent skills | 13 skills (`remotion-best-practices`, `-create`, `-render`, `-studio`, `-captions`, `-markup`, `-docs`, `-license`, `-maps`, `-multimedia`, `-interactivity`, `-saas`, `-upgrade`) | `npx skills add remotion-dev/skills` → `.claude/skills/` |
| HyperFrames | CLI 0.9.5 | `video-projects/hyperframes-studio` (`hyperframes init`) |
| HyperFrames skills | `hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use` (core) + `figma`, `slideshow`, `remotion-to-hyperframes`, `reverse-any-video` | `npx skills add heygen-com/hyperframes` → `.claude/skills/` (the installer added the four extras; unused, removable) |
| OpenAI Whisper | openai-whisper 20250625, PyTorch 2.14.1+cu126 (CUDA available) | `tools/whisper-venv` (Python 3.10.11), model `small` |
| yt-dlp | 2026.10.21 | same venv (`tools/whisper-venv/Scripts/yt-dlp.exe`) |
| Node/npm/Python | v24.17.0 / 11.13.0 / 3.10.11 | pre-existing |

## 3. Functional tests (all real runs; outputs in `tests/output/`)
| Test | Result | Evidence |
|---|---|---|
| Remotion render (3 s, 1920×1080, 90 frames) | **PASS** | `remotion-test.mp4`, H.264 1080p30 3.0 s |
| HyperFrames check + render | **PASS** (1 non-blocking lint warning: frame 0 shows only background) | `hyperframes-test.mp4`, H.264 1080p30 3.0 s, rendered in 15 s |
| FFmpeg libx264 encode, cut, concat, scale, audio extract | **PASS** | `tests/output/ffmpeg/*` |
| FFmpeg NVENC (`h264_nvenc`) GPU encode | **PASS** | `ffmpeg/nvenc.mp4` |
| ffprobe media inspection (JSON) | **PASS** | concat.mp4 → h264 1920×1080 + aac, 3.0 s |
| Whisper transcription on GPU | **PASS** — sample speech generated with Windows speech synthesis; transcript matched word-for-word | `tests/output/whisper/sample-speech.{srt,vtt,txt,json}` |
| yt-dlp | **PASS (offline only)** — version, 1755 extractors, command parsing. **No download or network fetch was attempted**, by design | — |
| End-to-end `scripts\healthcheck.ps1` | **PASS** (7/7) | re-run any time |

Failed tests: none. Notes on non-fatal findings:
- First Remotion-skills install hit a transient DNS error for github.com; retry succeeded.
- Whisper prints Triton/CUDA-toolkit warnings and falls back to slower timestamp kernels; output is correct.
- yt-dlp warns that Python 3.10 support is deprecated. Works today; a newer Python (3.13 is installed) would be needed for a future yt-dlp major update.
- `hyperframes doctor` reports optional extras missing (whisper-cpp, Kokoro TTS, MusicGen) and Docker not running — none needed.

## 4. GPU acceleration
- Whisper: CUDA works (PyTorch sees the GTX 1650); transcribes ~10 s of audio in ~3 s.
- FFmpeg: NVENC encoders available (H.264, HEVC, AV1).
- HyperFrames: reported `hardware gpu` capture on the test render.
- Remotion: rendered with its default (CPU/headless Chrome) path.

## 5. Everything local?
Yes for rendering, transcription and media processing. Network was used only to install packages/models and read the website. **Caveats:** the HyperFrames starter loads GSAP from the jsDelivr CDN at render time (works offline only if vendored; we should vendor it before final production); Remotion loads Google Fonts only if a composition asks for them. HyperFrames usage telemetry was **on by default** and has been **disabled**. HyperFrames also offers optional HeyGen cloud rendering/publishing — not used or configured. No footage or assets were uploaded anywhere.

## 6. Workspace
Existing `raw_footage/`, `references/`, `exports/` untouched (they were empty; note the folder is `raw_footage` with an underscore). Added: `video-projects/`, `animations/`, `scripts/`, `brand-assets/`, `temp-render/`, `product-demos/`, `docs/`, `tools/`, `tests/`. Added `CLAUDE.md` (how Claude should drive the studio) and scripts: `env.ps1`, `transcribe.py`, `probe.ps1`, `download-reference.ps1`, `healthcheck.ps1`. `.claude/settings.local.json` still holds only the permissions Claude Code added.

## 7. Website and presentation inspection
- Homepage inspected in a real browser: copy, five feature tabs (all text read from the DOM), CSS, fonts, colors, images list, links.
- **"See how" presentation: all 12 of 12 slides reviewed** (text extracted and each slide viewed). The slide-5 interaction (tap on keyword → pop-up) was observed running.
- **Not accessed:** the logged-in admin dashboard (`/login` — no credentials were used or requested), and nothing behind it. The `/tos` pages were not read.
- **Button-click note:** I confirmed both "See how"/"See how it works" links point to `/presentation_home.html` and opened that page by URL. My automated clicks on the buttons (mouse click and script click, in the embedded browser) did **not** navigate. Likely an automation quirk, but please click the button once in your normal browser to confirm it works for visitors.

## 8. Deliverables status
| Document | Status |
|---|---|
| `BRAND_GUIDE.md` | Complete for public pages (logo files and admin UI not covered) |
| `VIDEO_BRIEF.md` | Complete as a direction draft, awaiting your approval; contains open questions |
| `SETUP_REPORT.md` | This file |

## 9. Outstanding issues
1. Two visual identities (marketing site vs presentation) and three spellings (AdsInTxt / Ads in Text / Ads In Text) — need a decision.
2. Product facts not on the site (revenue model, pricing, AI details, click-vs-hover, limits) — see `VIDEO_BRIEF.md` §8.
3. Sample names in the deck (real sports figures/teams, "travelstory.gr") may need stand-ins in a public video.
4. The presentation slide contact block lists personal contact details; the video should not show them unless you want that.
5. Logo and illustration files not yet saved into `brand-assets/` (needs your OK).
6. Remotion company licensing: free up to 3-person teams; confirm AdsInTxt/Give IT's situation before commercial use.
7. Extra skills (`figma`, `slideshow`, `reverse-any-video`, `remotion-to-hyperframes`) were installed by the HyperFrames package; remove if unwanted. Skills run with full agent permissions — they came from the official `heygen-com/hyperframes` and `remotion-dev/skills` repos.
8. Restart the Claude Code session so the new skills load.

## 10. Recommended next steps
1. Read `VIDEO_BRIEF.md` and answer the creative questions (look, language, narration, length).
2. Click "See how it works" in your own browser and tell me if it works.
3. Approve saving the logo/illustrations to `brand-assets/` and share real admin-dashboard screenshots (or let me know the dashboard is off-limits).
4. Confirm the open product facts.
5. Then Phase 2: script → storyboard → build scenes (Remotion for the timeline/captions, HyperFrames for the animated UI scenes) → Whisper captions → render to `exports/`.
