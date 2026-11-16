# AdsInTxt — Local AI Video Studio

Goal: premium animated explainer for AdsInTxt (https://adsintxt.com/), produced fully locally (Remotion + FFmpeg + Whisper + Kokoro TTS).

## READ FIRST (before any change)
1. **`SESSION_HANDOFF.md`** — current state, architecture, audio workflow, commands, known issues, what to do first. Single source of truth.
2. `PROGRESS.md` (top entries) for the chronological log; `BRAND_GUIDE.md` for identity; `docs/ADSINTXT_SOURCE_NOTES.md` for product truth.

**Status:** the video is finished. Best version: `exports/adsintxt-final-explainer-v3.mp4` (132.7 s, composition `AdsInTxtV3`). Do not start new production unprompted; ask the user what to refine.

## Rules
- Everything runs locally. No uploads to third-party services; no paid APIs without approval.
- Never delete or overwrite anything in `raw_footage/`, `references/`, `exports/`, `brand-assets/`, `audio-work/voice*`, `background_music.mp3`. New renders get a **new filename** (e.g. `-v4`).
- Never invent product claims, numbers, pricing or features; illustrative UI/advertisers must be labelled. Only use facts from `docs/ADSINTXT_SOURCE_NOTES.md`.
- Don't delete files just because they look unused. `src/explainer` (theme/anim/ui) is imported by v2/v3; keep `src/explainer2` to reproduce older cuts.
- Do not wrap time-based children in `<Sequence>`; entrances use `sprT`/`ease` only (no beat pulses, idle loops, CSS transitions). See handoff §8.
- Never `pip install` into `tools/whisper-venv` without `--no-deps` (it can replace CUDA torch). Never load downloaded model weights.
- HyperFrames telemetry is disabled; keep it that way.
- Remotion company licence and music publication rights are the user's responsibility (user handles them).

## Layout
| Path | Purpose |
|---|---|
| `exports/` | Final deliverables (v3 = current best) |
| `video-projects/remotion-studio/` | Production engine. `src/explainer3/` = v3, `src/explainer2/` = v1/v2, `src/explainer/` = first cut + shared theme/anim/ui |
| `video-projects/hyperframes-studio/` | HyperFrames starter, unused for the final videos |
| `scripts/` | Pipeline: `make-voice.py`, `word-times.py`, `build-timeline-v3.py`, `mix-audio-v3.py`, QA scripts, `env.ps1`, `healthcheck.ps1`, `narration3.json` |
| `audio-work/` | Narration wavs (`voice3`), word timings, music analysis, final mixes, stems |
| `brand-assets/`, `background_music.mp3` | Logo/illustrations; user's music |
| `temp-render/` | Scratch renders; regenerable |
| `tools/` | `whisper-venv` (Whisper+CUDA torch cu128), `tts-venv` (Kokoro) |
| `docs/` | Source notes, Phase 2 plan |
| `.claude/skills/` | Remotion + HyperFrames skills + SFX library |

## Skills
Invoke before working: `remotion-best-practices` (router), `remotion-render`, `remotion-studio`; HyperFrames skills only if HyperFrames is used.

## Commands (PowerShell, project root)
```powershell
. .\scripts\env.ps1                                   # PATH (ffmpeg) + helpers — run first
.\scripts\healthcheck.ps1                             # smoke-test every tool (~1 min)
cd video-projects\remotion-studio
npx tsc --noEmit                                      # typecheck
npx remotion studio --no-open --port=3000             # preview http://localhost:3000/AdsInTxtV3
npx remotion render AdsInTxtV3 ..\..\temp-render\out-silent.mp4 --concurrency=4 --codec=h264 --crf=16 --muted
```
Full render → colour-convert → mux recipe and the audio rebuild chain are in `SESSION_HANDOFF.md` §6 and §10.

## Hardware
Laptop, Windows 11, RTX 5060 (needs PyTorch cu128), ~15.7 GB RAM. Whisper `small` on CUDA.

## graphify
A knowledge graph of this project exists in `graphify-out/` (`GRAPH_REPORT.md`, `graph.json`, `graph.html`). For architecture or "how do these files relate" questions, read `graphify-out/GRAPH_REPORT.md` first, then query the graph (`graphify query "<question>"`, `graphify path "A" "B"`, `graphify explain "X"`) before grepping. After code changes run `graphify update .` (code only, free); after doc/image changes run `/graphify . --update`.
