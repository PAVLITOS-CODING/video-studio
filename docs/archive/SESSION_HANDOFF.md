# SESSION HANDOFF — AdsInTxt explainer video (written 2026-11-03)

Read this first. It is the single source of truth for the project's current state. Older docs (`MIGRATION_HANDOFF.md`, `SETUP_REPORT.md`, `docs/PHASE2_PLAN.md`) are history; `PROGRESS.md` is the chronological log.

## 1. Purpose and creative goals
Produce a professional, premium-SaaS-style animated explainer for **AdsInTxt** (https://adsintxt.com/) that lets someone with zero ad-tech knowledge understand the problem, the solution and how it works. English, 16:9, 1920×1080, 30 fps, local-only production (no cloud services, no paid APIs). Product truth rule: only claims supported by `docs/ADSINTXT_SOURCE_NOTES.md`; never invent features, numbers, revenue or pricing; illustrative UI/advertisers are labelled "ILLUSTRATIVE"/"EXAMPLES". Key product idea: ads appear *inside* an article as a small card on a highlighted word (the "keyword"), not as banners/pop-ups that cover the page.

## 2. Current status — the video is finished and delivered
**Best/final version: `exports/adsintxt-final-explainer-v3.mp4`** (132.7 s, 1920×1080, 30 fps, H.264 High yuv420p BT.709, AAC 48 kHz stereo, ≈20 MB, ≈−16 LUFS, true peak −1.9 dBFS). No render or edit is pending. Verified: tsc clean, Whisper recovers 98.3% of the narration from the final mix, SFX within ~10 ms of cues, music cuts rhythmically seamless (17–36 ms). Not verified: nobody has played the final MP4 in real time (all QA was measurement + still frames).

Exports (all preserved, never overwrite — new versions get a new name):
| File | What |
|---|---|
| `exports/adsintxt-final-explainer-v3.mp4` | **Current best**: concise cut, 132.7 s |
| `exports/adsintxt-final-explainer-v2.mp4` | Refined (smooth, hi-res logo), 197 s |
| `exports/adsintxt-final-explainer.mp4` | First full final (voice+music+SFX), 197 s |
| `exports/explainer.mp4` | Very first captions-only silent cut, 111 s |
| `exports/adsintxt-final-explainer.srt` | Subtitles for the 197 s versions (v1 narration timing) — **not valid for v3**; regenerate from `src/explainer3/timeline.json` if needed (`scripts/make-srt.py` is hard-wired to explainer2) |

### Social ad (vertical, added 2026-11-03)
`exports/adsintxt-social-ad.mp4`: 39.3 s, **1080×1920** 9:16, 30 fps, voice + music + SFX + burned-in word-by-word captions, mixed to ≈−14.7 LUFS for social platforms. Not yet watched in real time by a human. Composition `AdsInTxtSocial`, code in `video-projects/remotion-studio/src/social/` (`Social.tsx` scene order + transitions, `kit.tsx` transitions `circle/push/panel/zoom`, `Cam`, `SBg`, `Captions`; `parts.tsx` `ArticleV` phone article + `Touch`; `scenes/{Hook,Reveal,Demo,How,Setup,Gain,Close}.tsx`). Reuses `Logo`, `AdCard`, `Keyword2`, `BrowserWindow` from `src/explainer3/parts.tsx`.
Pipeline: `scripts/narration-social.json` (10 lines, speed 1.04) → `make-voice.py … audio-work\voice-social` → `word-times.py audio-work\voice-social audio-work\words-social.json` → `build-timeline-social.py` (music src 1.18–32.39 + outro 185.3–, first drop on the logo at 5.74 s; caption tokens use script spelling) → `mix-audio-social.py` → render `AdsInTxtSocial` → yuv420p/BT.709 → mux `audio-work\final-mix-social.m4a`. QA: `scripts/qa-social.py`. Captions are hidden on the end card; keep important content within y 150–1450 (platform UI covers the bottom and right edge).

## 3. History in one paragraph each
1. Phase 1: tools installed/tested (Remotion, HyperFrames, FFmpeg, Whisper, yt-dlp), site studied (`docs/ADSINTXT_SOURCE_NOTES.md`, `BRAND_GUIDE.md`, `VIDEO_BRIEF.md`).
2. Migrated to this laptop (Windows 11, RTX 5060, 15.7 GB RAM); PyTorch cu128 needed for Blackwell.
3. First cut `explainer.mp4` (src/explainer, captions only).
4. Full production (v1 "final"): local Kokoro voice, music analysis + sync, SFX, logo, kinetic scenes (src/explainer2).
5. **v2 refinement**: removed micro-jitter, new logo, design polish (same story/audio/timings).
6. **v3 concise cut**: shortened narration, re-cut the music on bar lines, simplified scenes, fixed annotation/layout problems (src/explainer3). Details in `PROGRESS.md`.

## 4. Architecture
- **Remotion 4.0.540 is the production engine** (`video-projects/remotion-studio`). Compositions registered in `src/Root.tsx`: `AdsInTxtV3` (current), `AdsInTxtFinal` (v1/v2 visuals, `src/explainer2`), `Explainer` (first cut, `src/explainer`), `SmokeTest`, `MyComposition` (scaffold). Remotion renders **silent video**; audio is mixed with Python+ffmpeg and muxed afterwards (not inside Remotion).
- **HyperFrames 0.9.5** (`video-projects/hyperframes-studio`) is installed and healthy but **unused** for the video (telemetry disabled). FFmpeg 9.0.2, Whisper (small, CUDA), yt-dlp, Node 24.20, Python 3.12 (winget), Git.
- **Single timeline JSON drives both picture and sound**: `src/explainer3/timeline.json` (scenes, narration lines + Whisper word times, named events, beat/downbeat grid in *video time*, music edit list, SFX cues). Scenes read it via `src/explainer3/tl.ts` (`E` events, `SC` scenes, `LINES`, `wt(line,word)`), so changing narration timing means regenerating the JSON, not hand-editing frames.
- `src/explainer3/` : `Final.tsx` (scene order + transition kinds), `kit.tsx` (time hooks, `sprT` entrance curves, `Shell` transitions, `Bg`, `Words`/`lineWords`, `Camera`, `Pop`, `Ring`, `Burst`, `ELEV` shadows), `parts.tsx` (real `Logo`, `BrowserWindow`, `Article2`/`Keyword2`, `AdCard`, `Pointer`, icons, `Tag`), `scenes/{Problem,Why,Idea,Reveal,Who,Demo,How,Start,Gain,Close}.tsx`. Shared theme/anim/icons come from `src/explainer/{theme.ts,anim.ts,ui.tsx}` (imported by v2/v3 — do not delete `src/explainer`). `src/explainer2` is the v1/v2 module (own timeline.json); keep it to reproduce older versions.
- Brand assets used by Remotion live in `video-projects/remotion-studio/public/brand/` (`logo.png` = hi-res logo, `ad-burst.png`, `implementation.png`); originals/source in `brand-assets/`.

## 5. v3 story (current script, `scripts/narration3.json`, 25 lines, ≈104 s speech)
Hook (Crete article) → banner slam on the music drop (6.92 s) + ✕ hunt → unrelated ad ignored → "everybody loses" (Reader/Business/Website) → idea (dark kinetic text, "hotel" glows) → logo reveal → three roles → demo (keyword tag, tap, card) → four steps (read/spot/match/show) + "any topic" examples (sports, auto) → setup (script line in footer, illustrative dashboard, ON toggle) → benefits (three roles get ✓) → end card (logo, tagline, adsintxt.com). Voice says "Ads in Text" (TTS mispronounces "adsintxt"); on-screen text uses the brand/URL spelling.

## 6. Audio workflow (v3)
1. Voice: `tools\tts-venv` (Python 3.12, kokoro-onnx). Model cached at `%USERPROFILE%\.cache\hyperframes\tts` (kokoro-v1.0.onnx 310 MB + voices-v1.0.bin 27 MB). Voice `af_heart`, speed 0.96. `scripts/make-voice.py scripts/narration3.json audio-work/voice3` (one wav per line + durations.json). Narration edits: edit `scripts/narration3.json`, re-run.
2. Word timings: `scripts/word-times.py audio-work/voice3 audio-work/words3.json` (Whisper small, CUDA; needs `. .\scripts\env.ps1` so ffmpeg is on PATH).
3. Music: `background_music.mp3` (user-supplied; licensing is the user's responsibility). Analysis `scripts/analyze-music.py` → `audio-work/music-analysis.json` (≈145 BPM, bar 1.646 s; drops ≈7, 59, 111, 151 s in source; content ends ≈195 s). v3 uses a **bar-aligned edit list** defined in `scripts/build-timeline-v3.py` (`EDL_RAW`): src 0–27.5 | 34.1–39.0 | 45.6–78.4 | 93.3–122.8 | 139.3–167.2 | 185.3–195.2, 0.14 s equal-power crossfades.
4. Timeline: `scripts/build-timeline-v3.py` places lines, snaps scenes to downbeats, pins key lines to drops, defines ~50 SFX cues → `src/explainer3/timeline.json`.
5. SFX: bundled Pixabay-licensed library in `.claude/skills/media-use/audio/assets/sfx/` (no attribution needed). Each effect's first audible hit is auto-aligned to its cue.
6. Mix: `scripts/mix-audio-v3.py` → `audio-work/final-mix-v3.m4a`: voice EQ/compression, side-chain ducking of music (≈−11 dB under speech), loudnorm −16 LUFS, limiter, music fade-in/out.
7. Mux (after Remotion render): ffmpeg `-vf "scale=in_range=pc:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p"` + libx264 crf 15 + bt709 flags (Remotion's JPEG frames come out full-range `yuvj420p`, so this conversion is required), then `-c:v copy` mux with the m4a.

## 7. Branding
`BRAND_GUIDE.md` is authoritative: presentation look (cream `#FFF8F1`, night `#090316`, ink `#1C1538`, orange `#FF6A1F`, violet `#8D78F6`, IBM Plex Sans + IBM Plex Mono via `@remotion/google-fonts`). Real logo: the site only provides a **201×50 px** `logo-intxt-sm.png` (`brand-assets/`). `scripts/make-logo.py` (needs pillow, scikit-image, scipy in `tools\whisper-venv`) rebuilds a crisp 2400×597 RGBA (`brand-assets/logo-intxt-hires.png` → `public/brand/logo.png`). It is a faithful redraw (source noise smoothed), not the vector original; a real vector from the brand owner would be better. Site illustrations saved in `brand-assets/site-illustrations/` (only `implementation.png`/`ad-burst.png` copies are in `public/brand`; v3 does not use them).

## 8. Quality rules established (keep applying)
- **Jitter/trembling** (v1 problem): caused by beat-driven pulses on static elements, under-damped springs with long tails, idle loops (float/sway/blink/shake), slow continuous camera zooms over text, and pixel-snapped text. Fix = duration-based curves that end exactly (`sprT`: SMOOTH, or PUNCH with a single ≈4% overshoot only for hero hits), no pulses/idle loops, no ambient zooms, `text-rendering: geometricPrecision`. Check with `scripts/jitter-check.py a.mp4 b.mp4` (micro-motion share; v3 ≈29% vs v1 64%, still-frame share 57% vs 12%).
- **Concision** (v3): say each idea once; no on-screen text that mirrors narration; no repeated explanations or repeated design patterns; ring/burst effects only for the slam and the logo reveal; one callout style; no chapter labels/pills/decorative extras.
- **Balance/layout**: all items of a group visible from the first frame (muted) and lit as mentioned; annotations placed from real coordinates (ring centred on ✕; KEYWORD tag on the same line right of the word; connectors start after chips); nothing overlaps text; 110 px safe margins; consistent `ELEV` shadows; windows sized to content.
- Entrances: only `sprT`/`ease` (never raw physics springs); never CSS transitions; `useCurrentFrame` via `useT()` (absolute video seconds). Do NOT wrap time-based children in `<Sequence>` (it resets the clock — this caused an empty panel bug).

## 9. Tools, commands (PowerShell, project root; start with `. .\scripts\env.ps1`)
```powershell
.\scripts\healthcheck.ps1                      # all tools; ~1 min (renders tiny Remotion/HyperFrames clips)
cd video-projects\remotion-studio
npx tsc --noEmit                               # typecheck (noUnusedLocals is ON)
npx remotion studio --no-open --port=3000      # preview; open http://localhost:3000/AdsInTxtV3
npx remotion still AdsInTxtV3 ..\..\temp-render\x.png --frame=1800   # single frame (bundle first for speed: npx remotion bundle --out-dir=..\..\temp-render\bundle, then `remotion still <bundle> AdsInTxtV3 …`)
npx remotion render AdsInTxtV3 ..\..\temp-render\final-v4-silent.mp4 --concurrency=4 --codec=h264 --crf=16 --muted   # ≈2.5 min
```
Python envs: `tools\whisper-venv` (Whisper+CUDA torch 2.11.0+cu128, librosa, soundfile, soxr, pillow, scikit-image, scipy, spandrel [unused]); `tools\tts-venv` (kokoro-onnx). **Never `pip install` into whisper-venv without `--no-deps` or checking torch afterwards** — `spandrel` once replaced CUDA torch with a CPU build (restored with `pip install --force-reinstall --no-deps torch torchvision --index-url https://download.pytorch.org/whl/cu128`). Do not load downloaded model weights (.pth) — the safety classifier blocks it and it is unsafe.
QA scripts (use `. .\scripts\env.ps1`): `scripts/qa-v3.py` (intelligibility, music-cut seams, ducking), `scripts/sync-check-v3.py` (hard-wired to `temp-render/final-v3-silent.mp4` + `audio-work/final-mix-v3.m4a`; voice words can mask SFX onsets — trust stems), `scripts/jitter-check.py`, `scripts/duck-check.py`/`mix-audio.py`/`build-timeline.py` (v2 pipeline, reads `src/explainer2` + `audio-work/voice` + `words.json`).

## 10. How to make a change (recipes)
- **Visual tweak only** (same timings): edit `src/explainer3/scenes/*.tsx` or `kit/parts`; `npx tsc --noEmit`; preview in Studio or `remotion still`; render silent; convert+mux with the existing `audio-work/final-mix-v3.m4a`. Save as a **new** filename (`…-v4.mp4`).
- **Wording change**: edit `scripts/narration3.json` → `make-voice.py` → `word-times.py` → `build-timeline-v3.py` (read its WARN lines: overlaps, missing words) → `mix-audio-v3.py` → re-check affected scenes (events like `E.dClick` move) → render/mux.
- **Re-time/re-cut music**: edit `EDL_RAW` and/or `START` anchors in `build-timeline-v3.py`; keep cuts on downbeats; rerun build + mix; run `qa-v3.py`.
- **Logo swap**: put a better source in `brand-assets/`, adjust/replace `public/brand/logo.png`; `Logo` in `parts.tsx` assumes aspect 4.02:1.
- New output names must not overwrite existing exports.

## 11. Known problems / not done
- Final MP4s never watched in real time; no human listening review of voice quality (free local TTS, not a human recording; says "Ads in Text").
- Logo is a smoothed redraw of a 201×50 px source.
- Dashboard, hotel/ferry/sports/car advertisers are illustrative (labelled); real admin UI never accessed. `/tos` privacy never read. Revenue/pricing/click-vs-hover behaviour intentionally not claimed (see `VIDEO_BRIEF.md` §8).
- `exports/adsintxt-final-explainer.srt` does not match v3.
- Remotion company-licence question and music publication rights are the user's responsibility (user said they will handle).
- Windows path length: keep the project in a short path (currently `C:\Users\pavlo\Desktop\Projects\AI Video Editor`, OK).
- Cleanup done 2026-11-03: `temp-render/` now holds only `final-v3-silent.mp4` (kept for `sync-check-v3.py`/`jitter-check.py`); the v1/v2 silent renders, bundle, QA stills and one-off probe files were deleted (all regenerable by re-rendering). `jitter-check.py` comparisons against v1/v2 need those re-rendered, or compare the exports' video streams directly.
- Auto-mode classifier may block: deleting inside `temp-render\*` with PowerShell `Remove-Item` wildcards, and loading downloaded weights.

## 12. What the next session should do first
1. Read this file, `CLAUDE.md`, `PROGRESS.md` (top entries), `BRAND_GUIDE.md` (skim). Do not re-research the website or redo finished work.
2. Run `. .\scripts\env.ps1; cd video-projects\remotion-studio; npx tsc --noEmit` (must be clean) and, if the user wants to look, start Studio and open `/AdsInTxtV3`.
3. Ask the user what they want next (feedback on v3; possible follow-ups: human voiceover or different voice, vector logo, vertical/short social cuts, Greek version, regenerated SRT for v3, music alternatives). Do not start another production phase unprompted; never overwrite existing exports.
