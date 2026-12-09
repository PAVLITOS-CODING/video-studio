---
name: motion-design
description: Make motion-design / UI-animation videos in this Video Studio (one shape morphing through UI states on a song's beat grid, Dribbble-style loops), including "make videos like these reference .mp4 files" in bulk. Use when asked for motion design, UI animation, morphing UI, product micro-interactions, or videos similar to reference clips. Not for story videos (video.json) and not React/TSX.
---

# Motion design in Video Studio

Read `studio/MOTION.md` first. It is the whole contract: the template, the plan schema, the page contract (`window.seek(t)`), the runtime API and the originality rule.

## Make one video
```
node studio/cli.mjs motion new "what the loop shows" [--states "button,loader,check,..."] [--accent #ff5a36] [--format 1:1|16:9|9:16] [--song my.mp3] [--bars 8] [--mood bright|calm|dark] [--reference clip.mp4]
```
It stops twice for approval:
1. `work/plan.json` (states on the beat grid). Approve: `node studio/cli.mjs motion jobs/<id> --approve`, or change it: `--change "add a slider after the player"`.
2. `work/beatcheck/*.png` (one still per beat, loop checked). Approve again to render, or `--change "..."` to rewrite the page.
`--yes` runs straight through. The finished mp4 lands in `jobs/<id>/output/` with a new name each version (never overwritten). `--again` renders a new version.

## Many reference videos
```
node studio/cli.mjs motion-batch <folder-of-mp4> [--mix] [--parallel 1|2] [--yes]
node studio/cli.mjs motion-batch --resume <batch-id> [--approve-all]
```
Each reference is measured once (cached in `studio-data/references/<sha1>/`), Claude reads its contact sheet into a style brief, and a new original video is made in its own `jobs/<id>/`. `studio-data/batches/<id>/summary.html` shows reference vs result and what was abstracted.

## Rules
- Inputs come from the brief and the reference analysis, not from questions to the person.
- Never reuse a reference's frames, audio, logos, brand names, text or exact layout. Abstract recognizable brands and list them.
- Music is the person's own file or the royalty-free song made on this PC, never the reference's audio.
- Never invent product facts, numbers or customers; label example data "(example)".
- Do not write React/TSX or video.json for motion design. Do not hand-edit `motion.html` to skip the checks: fix through `--change`.
- Setup check: `node studio/cli.mjs doctor` (Playwright + Chromium, numpy, ffmpeg). Missing browser: `node studio/cli.mjs motion-setup`.
- Tests: `node --test "studio/test/*.test.mjs"`.
