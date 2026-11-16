# Video Studio

Local, Claude-Code-driven video studio (Remotion, FFmpeg, Whisper, Kokoro TTS, HyperFrames).
Projects: AdsInTxt explainer (`video-projects/remotion-studio/src/explainer*`) and the Plantaki seller onboarding video (`plantaki-seller-onboarding/`).

## Start on a new Windows device

Clone to a **short path** (Windows 260-character limit breaks Remotion's bundled Chrome in deep folders):

```powershell
git clone https://github.com/PAVLITOS-CODING/video-studio.git C:\Projects\video-studio
cd C:\Projects\video-studio
powershell -ExecutionPolicy Bypass -File .\scripts\setup-laptop.ps1
```

The setup script installs what is missing (Node, Python, FFmpeg via winget), runs `npm ci`, recreates the Whisper venv for that machine's GPU, recreates the Plantaki junction (`scripts/link-projects.ps1`) and runs the health check. Then open Claude Code in the folder; `CLAUDE.md` is read automatically.

## What is and is not in git

| In git | Not in git (rebuilt or local) |
|---|---|
| Remotion source, scripts, docs, skills | `node_modules/`, `tools/*-venv`, `tools/hardware-profile.json` |
| Brand assets, captures, narration wavs, music | Final and intermediate videos (`*.mp4`, `exports/`, `temp-render/`) |
| Word timings, final audio mixes | `references/`, `raw_footage/`, `audio-work/stems*/` |

Final MP4s are not versioned. Rebuild them (Plantaki: `plantaki-seller-onboarding/scripts/rebuild.ps1`; AdsInTxt: `SESSION_HANDOFF.md` §6) or attach them to a GitHub Release.

## Daily flow across devices

```powershell
git pull        # before you start
# ... work ...
git add -A; git commit -m "what changed"; git push
```

Never overwrite an approved export; new versions get new names (`-v5`).
