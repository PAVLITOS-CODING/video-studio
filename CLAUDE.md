# Video Studio

Local video studio. A person describes a video; Claude writes one JSON script; plain code does the rest (voice, animation, music, render). Everything runs on this PC.

## If asked to make a video
Do NOT write React/TSX. Write a script and run the pipeline:
1. Read `studio/AUTHORING.md` (the full schema, scene types, writing rules). Nothing else is needed.
2. Make `jobs/<yyyy-mm-dd-name>/video.json` (put pictures in `jobs/<id>/assets/`).
3. `node studio/cli.mjs validate jobs/<id>` and fix exactly what it reports.
4. `node studio/cli.mjs preview jobs/<id>` for storyboard stills (`jobs/<id>/work/preview/*.png`), then `node studio/cli.mjs build jobs/<id>` for the mp4 in `jobs/<id>/output/`.
A photo of a sign/logo whose letters should come alive: use an `animate` scene (see AUTHORING.md), or directly `node studio/cli.mjs animate <photo> "what the letters should do" [--seconds 10] [--format 9:16]`. Code: `studio/lib/animate.mjs`, `studio/py/sign_cut.py`, `letters_alive.py`, `letter_characters.py`.
Cut-outs use the free ONNX models ISNet (objects) and Real-ESRGAN (upscales photos under 1400 px), downloaded once into `tools/models/vision/` by `studio/py/vision_models.py` (checksummed; OpenCV fallback if offline). Optional finishing through Concat: `"finish"` in video.json or `node studio/cli.mjs finish` (`studio/lib/finish.mjs`).
Most people use the web UI instead: `Start Studio.bat` (or `node studio/ui/server.mjs --open`), which does the same steps.

## If asked to improve the studio
- Look/animation: `video-projects/remotion-studio/src/studio/` (`blocks.tsx` one component per scene type, `theme.ts`, `StudioVideo.tsx`). New scene type = add it in `studio/lib/validate.mjs`, `src/studio/types.ts`, `src/studio/blocks.tsx`, and document it in `studio/AUTHORING.md`.
- Pipeline: `studio/lib/` (`validate`, `timeline`, `pipeline`, `brain`, `env`), `studio/py/` (Kokoro voice), UI in `studio/ui/`.
- Check changes with `npx tsc --noEmit` in `video-projects/remotion-studio`, then `node studio/cli.mjs preview studio/examples/demo` style runs (copy `studio/examples/demo` to `jobs/demo` first).

## Rules
- Everything runs locally; no paid APIs. The only AI is the user's own Claude login (`claude -p`).
- `jobs/`, videos, venvs, node_modules are not in git. Never commit media.
- Never invent product facts, numbers, quotes or customers in a script; label examples "(example)".
- Never overwrite a finished export; new versions get new names.
- HyperFrames telemetry stays disabled.

## Setup on a new PC
`Install.bat` (once). Details in `README.md`.

## Legacy projects (only if explicitly asked)
AdsInTxt explainer (`src/explainer*`, `scripts/*-v3.py`, `exports/`) and Plantaki onboarding (`plantaki-seller-onboarding/`, see its README). Old notes: `docs/archive/` (`LEGACY_CLAUDE.md` has the old commands, `SESSION_HANDOFF.md` the AdsInTxt details).
