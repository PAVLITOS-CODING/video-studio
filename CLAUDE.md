# Video Studio

Local video studio. A person describes a video; Claude writes one JSON script; plain code does the rest (voice, animation, music, render). Everything runs on this PC.

## If asked to make a video
Do NOT write React/TSX. Write a script and run the pipeline:
1. Read `studio/AUTHORING.md` (the full schema, scene types, writing rules). Nothing else is needed.
2. Make `jobs/<yyyy-mm-dd-name>/video.json` (put pictures in `jobs/<id>/assets/`).
3. `node studio/cli.mjs validate jobs/<id>` and fix exactly what it reports.
4. `node studio/cli.mjs preview jobs/<id>` for storyboard stills (`jobs/<id>/work/preview/*.png`), then `node studio/cli.mjs build jobs/<id>` for the mp4 in `jobs/<id>/output/`.
A photo of a sign/logo whose letters should come alive: use an `animate` scene (see AUTHORING.md), or directly `node studio/cli.mjs animate <photo> "what the letters should do" [--seconds 10] [--format 9:16]`. Code: `studio/lib/animate.mjs`, `studio/py/sign_cut.py`, `letters_alive.py`, `letter_characters.py`.
Cut-outs use the free ONNX models ISNet (objects) and Real-ESRGAN (upscales photos under 1400 px), downloaded once into `tools/models/vision/` by `studio/py/vision_models.py` (checksummed; OpenCV fallback if offline). Optional finishing through xFlow: `"finish"` in video.json or `node studio/cli.mjs finish` (`studio/lib/finish.mjs`).
Most people use the web UI instead: `Start Studio.bat` (or `node studio/ui/server.mjs --open`), which does the same steps.

## If asked for motion design
If asked for motion design, UI animation, morphing-UI videos, or videos like these reference .mp4 files: read studio/MOTION.md and use `node studio/cli.mjs motion` / `motion-batch`. Do not write React/TSX and do not use video.json for this.
Code: `studio/lib/motion/` (plan, htmlcheck, render, reference, batch, pipeline), runtime `studio/motion/runtime.js`, beat grid `studio/py/beats.py`, sounds/song `studio/py/motion_audio.py`, UI `studio/ui/public/motion.js`. Chromium for rendering lives in `tools/motion/` (`node studio/cli.mjs motion-setup`). Tests: `node --test "studio/test/*.test.mjs"`.

## AI Studio (paid cinematic clips)
Engine in `studio/gen/` (map: `docs/AI-STUDIO.md`), pages in `studio/ui/public/gen.js`. Providers: Google Flow via the local flow-mcp (`providers/flow.mjs`, credits of the user's own subscription, personal use only), fal.ai (money), mock. Rules: no paid generation (money or Flow credits) without an approved quote; never resend a submit whose answer was lost; never show mock output as real; keys only via `studio/gen/core/secrets.mjs` (never in the browser, repo or installer); the AI Director uses the Claude API key, never `claude -p`. Check with `node --test "studio/gen/test/*.test.mjs"`. Legal blockers: `docs/LEGAL-COMPLIANCE.md`.

## Online studio (studio.xflow.gr)
Same web UI on a Linux server for the user + colleagues: `STUDIO_SERVER=1` turns on Cloudflare Access sign-in, per-person videos, a render queue and the Claude API instead of `claude -p`. Guide and setup: `docs/SERVER.md`, `deploy/`. Code: `studio/ui/access.mjs`, `studio/lib/claudeapi.mjs`, `studio/lib/animateonly.mjs`. Story videos stay off online until the own engine replaces Remotion. Tests: `node --test studio/test/online.test.mjs`.

## If asked to improve the studio
- Look/animation: `video-projects/remotion-studio/src/studio/` (`blocks.tsx` one component per scene type, `theme.ts`, `StudioVideo.tsx`). New scene type = add it in `studio/lib/validate.mjs`, `src/studio/types.ts`, `src/studio/blocks.tsx`, and document it in `studio/AUTHORING.md`.
- Pipeline: `studio/lib/` (`validate`, `timeline`, `pipeline`, `brain`, `env`), `studio/py/` (Kokoro voice), UI in `studio/ui/`.
- Check changes with `npx tsc --noEmit` in `video-projects/remotion-studio`, then `node studio/cli.mjs preview studio/examples/demo` style runs (copy `studio/examples/demo` to `jobs/demo` first).

## Rules
- Story videos run locally (the only AI there is `claude -p`). The AI Studio uses paid APIs (fal.ai, Claude API) only with the user's own keys and per-run approval.
- `jobs/`, videos, venvs, node_modules are not in git. Never commit media.
- Never invent product facts, numbers, quotes or customers in a script; label examples "(example)".
- Never overwrite a finished export; new versions get new names.
- HyperFrames telemetry stays disabled.

## Setup on a new PC
`Install.bat` (once). Details in `README.md`.

## Legacy projects (only if explicitly asked)
AdsInTxt explainer (`src/explainer*`, `scripts/*-v3.py`, `exports/`). Old notes: `docs/archive/` (`LEGACY_CLAUDE.md` has the old commands, `SESSION_HANDOFF.md` the AdsInTxt details).
