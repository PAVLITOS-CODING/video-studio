# Video Studio

Make a finished video (script, voice, animation, music, captions) by describing it in plain words. Runs on your own PC; the only AI is your own Claude account.

```
You describe the video  ->  Claude writes the script (video.json)  ->  the studio makes it  ->  .mp4 + subtitles
```

## For the person making videos

1. Double-click **Video Studio** on the Desktop (or `Start Studio.bat`). A page opens in your browser.
2. Click **Make a new video**, answer the questions (what it is about, kind, length, look, your logo and screenshots).
3. Check the storyboard. Fix any narration words directly, or type what you want changed. 
4. Click **Make the video** (1 to 3 minutes). Download it.

**Want to animate a photo?** On the home page click **Animate a photo**, choose the photo and write what you want in your own words and language ("make the letters of the logo come alive", "add falling snow and make the lamps swing"). Claude plans the motion; letters and objects are cut out of your photo and moved (cartoon characters with eyes, arms and legs, bouncing, swinging, floating...), with optional camera moves and effects (sparkles, snow, rain, confetti, hearts, bubbles). Nothing new is invented, and the real photo returns at the end. It runs on the CPU, no graphics card needed (about 3 to 6 minutes). The same thing from the command line: `node studio/cli.mjs animate photo.jpg "what should happen"`.

Your videos are saved on this PC in the `jobs` folder. Nothing is uploaded anywhere except your request to Claude.

## Motion design: UI animation loops

In **Make a new video** pick **Motion design** (instead of Story video). One shape morphs through UI states (button, loader, check, player, slider, toggle, tabs, chart, toast...) on the beat of a song, with a cursor, sounds on the beats and a seamless loop, at 60 fps. Optional: the states you want, one accent colour, your own song (otherwise a royalty-free one is made on this PC), the format. You approve the plan (states on the beat grid) and one still per beat before the video is rendered.

**Videos like these:** drop any number of reference .mp4 files into the same box. Each one is measured on this PC (format, pacing, cuts, palette, motion, tempo; cached) and Claude reads its contact sheet; you get a new, original video per reference (or one mix) that moves like it. Nothing of the references is reused (frames, sound, text, logos, layout); recognizable brands are abstracted and listed on the batch page. Command line: `node studio/cli.mjs motion new "what it shows"` and `node studio/cli.mjs motion-batch <folder>`. Details: [studio/MOTION.md](studio/MOTION.md).

## AI Studio: cinematic clips from a product photo

The side bar's first section is the **AI Studio**. Upload a product photo, describe the shot, choose a model (or let it choose by Economy / Balanced / Max quality) and a camera move or effect. You see the price before anything runs; nothing is paid without your click (or an auto-approve limit you set). Clips are made with **your own Google Flow subscription** (credits, no extra money; needs the separate flow-mcp program, personal use only) or by paid models through **your own fal.ai account**; the optional **AI Director** uses **your own Claude API key** (not the Claude subscription). Add both in **Settings & Integrations**; they are stored encrypted on this PC. Without Flow or a fal key everything runs as a free test with placeholder clips marked "MOCK · not AI". Costs (estimated and confirmed) are in **Usage & Costs**. Details: [docs/AI-STUDIO.md](docs/AI-STUDIO.md). Before selling clips or offering the studio to others: [docs/LEGAL-COMPLIANCE.md](docs/LEGAL-COMPLIANCE.md).

## Setting up a new Windows PC (once)

You need a Claude account (Pro is enough). The repo is public, so no GitHub account is needed.

```powershell
winget install --id Git.Git -e
git clone https://github.com/PAVLITOS-CODING/video-studio.git C:\Studio
```

Then double-click `C:\Studio\Install.bat`. It installs Node.js, Python, FFmpeg and Claude Code, downloads the voice model (~340 MB), creates the Desktop shortcut, and asks you to sign in to Claude. No graphics card is needed. Use a short folder like `C:\Studio` (Windows has a path-length limit).

Every time `Start Studio.bat` runs it fetches the latest improvements (`git pull`) automatically and installs any new tools they need, so all PCs get new looks and scene types without any work. Run `node studio/cli.mjs doctor` to see what a PC is missing.

## How the motion stays smooth

All text and cards use one motion curve (a gentle spring with no bounce) and glide in while sharpening. Scenes dissolve into each other (the next one starts while the previous fades) and drift very slowly while they are on screen, so nothing is frozen or cut abruptly. Letter animations are rendered with motion blur. Output is 30 frames per second.

## How it keeps Claude usage low

Claude only writes a ~3,000-token JSON script from `studio/AUTHORING.md` (one short guide), in an empty folder, so it does not load this repo's notes. A validator returns exact errors if the script is wrong. Voice, animation, mixing and rendering are normal code that costs no tokens. Re-making a video re-speaks only the lines you changed.

## For developers (and for Claude Code in this folder)

| Path | What |
|---|---|
| `studio/gen/` | the AI studio engine: catalog, prices, budgets, job queue, fal.ai + mock providers, AI Director, post-production, HTTP API; tests in `studio/gen/test` (`node --test "studio/gen/test/*.test.mjs"`) |
| `studio/AUTHORING.md` | The script format and writing rules (given to Claude) |
| `studio/cli.mjs` | `doctor`, `validate`, `preview`, `build`, `animate <photo> "what the letters do"` |
| `studio/lib/` | validator, timeline, pipeline, Claude call, `animate.mjs` (letter animations) |
| `studio/ui/` | the local web app (`node studio/ui/server.mjs --open`) |
| `studio/py/` | Kokoro voice, and the letter animation engine (`sign_cut.py`, `letters_alive.py`, `letter_characters.py`: OpenCV, all in `tools/tts-venv`) |
| `video-projects/remotion-studio/src/studio/` | the animated scene components |
| `studio/examples/demo/video.json` | a script that uses every scene type |
| `studio/MOTION.md`, `studio/lib/motion/`, `studio/motion/` | motion design: the guide given to Claude, plan validator, HTML checks, Playwright renderer, reference analysis, batch queue, the seek(t) runtime and the Geist font; tests in `studio/test` (`node --test "studio/test/*.test.mjs"`) |
| `studio/examples/motion-demo/` | the motion-design demo brief and a script that makes three tiny reference videos with FFmpeg |

Try it without the UI: copy `studio/examples/demo` to `jobs/demo`, then `node studio/cli.mjs build jobs/demo`.

Not in git: `jobs/`, `studio-data/` (AI creations, costs, encrypted keys, motion references and batches), all videos, `tools/motion/browsers`, `node_modules`, `tools/*-venv`, `tools/models`. Finished videos are rebuilt from scripts or attached to GitHub Releases.

The older AdsInTxt project still lives here (`video-projects/remotion-studio/src/explainer*`); its notes are in `docs/archive/`. `scripts/setup-laptop.ps1` is the old full developer setup (Whisper etc.); regular PCs only need `Install.bat`.

## License

The studio code is released under the [MIT License](LICENSE). The tools and models it uses keep their own licences, listed in [THIRD_PARTY.md](THIRD_PARTY.md) (for example Remotion needs a company licence for larger teams). The default background music is not part of the repository; add your own `background_music.mp3` in the project root, or the studio makes videos without music.
