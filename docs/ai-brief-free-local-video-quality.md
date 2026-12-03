# Brief for another AI: how do we get *incredible* video results, free, on a PC with no NVIDIA GPU?

You are being asked to act as a senior engineer / researcher. Read this whole brief, then answer the questions at the end.
Please reply **in Greek**, but keep repo names, commands, model names and links in their original form.
Cite a link for every factual claim, and say clearly when you could not verify something. Do not invent repositories, model names or benchmarks.

---

## 1. The goal

I run a small "video studio" on my own PC. I describe a video, or give a **photo plus a free-text prompt in any language**, and I want a polished, eye-catching video back.
The target is **results that look professional / "incredible"** (think: what modern AI video tools and good motion-design produce), **but running for free on my own machine**. I do not want a per-video bill.

What "incredible" means to me, concretely:

1. **Photo → short cinematic clip** with real depth and life: believable camera moves (parallax, dolly), moving water / clouds / smoke / light, gentle life in the subject, no obvious "slideshow" feel.
2. **Brand and sign animations**: letters or a logo coming alive, flying in, glinting, becoming characters. (This part already works, see section 3.)
3. **Text-to-video quality scenes** when possible (prompt → new footage), even if short.
4. **Finishing**: smooth 60 fps look, motion blur, colour grading, film grain, upscaling, sound design (music + sound effects), kinetic typography, nice transitions.
5. **Fast enough to iterate**: a short clip in minutes, not hours. Low-resolution previews first, then a final render.

## 2. Hard constraints

- **Hardware (this is the real limit):** Windows 11 Pro. CPU Intel Core i5-10400 (6 cores / 12 threads, 2.9 GHz). **16 GB RAM.** GPU: only the integrated **Intel UHD Graphics 630** (about 1 GB shared memory). **No NVIDIA / no CUDA.** About 197 GB free disk.
- **Free and local preferred.** No paid API as the main path. A legitimate free tier / free credits is acceptable if it is *officially* usable from code (an API, not a scraped web UI).
- **Legal / terms:** no scraping of consumer web apps with my session cookies, no captcha-solving, no terms-of-service tricks. I only want approaches that are allowed.
- **Only AI I can call freely in the pipeline:** my own Claude Code login (`claude -p`), which can read images (vision) and write JSON. Treat it as a smart "director", not a video generator.
- Everything must be scriptable from a command line (headless), so a Node.js program can spawn it and read an mp4/frames from a folder.

## 3. What already exists (my app, "Video Studio")

Stack: Node.js 24 CLI + web UI, **Remotion** (React → video, uses headless Chrome) for scenes/text/transitions, **Python 3.12 venv** with Kokoro TTS (ONNX Runtime) and **OpenCV + NumPy**, **FFmpeg**. Repo: https://github.com/PAVLITOS-CODING/video-studio

Pipeline: person writes a brief → Claude writes one JSON script → plain code does voice, animation, music, render → mp4 + subtitles. Scene types: title, bullets, image, stat, steps, compare, quote, cta, and **animate**.

The **animate** scene (photo + prompt → clip), all CPU, no GPU, no generative video model:

1. Claude (vision) looks at the photo and the request and writes a **motion plan** (JSON): which lettering/objects move and how, a camera move, overlay effects. It also states honestly what cannot be done.
2. `sign_cut.py` cuts letters out of the photo (colour segmentation + per-letter boxes) and any other object with **GrabCut**, then **paints over the gaps** (normalized-convolution wall fill, Telea inpainting + grain).
3. `letters_alive.py` animates the cut-outs with a hand-written motion system (springs, hops, squash and stretch, 3D tilt via homographies), draws **procedural cartoon characters** on them (eyes, rubber-hose arms/legs, blink, walk/hop/dance cycles), adds **camera moves** (push-in, pull-out, pan) and **particle overlays** (sparkles, snow, rain, confetti, hearts, bubbles), then **motion blur** by sub-frame averaging. At the end it crossfades to the untouched photo.
4. Remotion places the clip in the video. Render is 30 fps. A 10 s clip takes about 3 to 6 minutes on this PC.

Smooth motion in the rest of the studio: one shared critically-damped spring curve, blur-in, scene dissolves with overlap, slow drift.

What is **honestly limited** today:
- It only moves, bends and decorates pixels that are already in the photo. It **cannot invent new pixels**: no new objects, no changed pose/expression, no true 3D rotation, no moving water/fire unless it is faked with overlays.
- Cut-outs are 2D flat sprites (no real thickness); backgrounds behind moved objects are smooth fills, not real content.
- Colour-based letter segmentation is tuned for signs on plain walls; other photos rely on GrabCut inside boxes that Claude proposes.
- 30 fps output; no depth-based parallax yet; no frame interpolation; no upscaling.

## 4. What we already researched (so you do not repeat it)

- **Local generative video models** (Stable Video Diffusion, LTX-Video / LTX-2.x, Wan 2.1/2.2, FramePack, Mochi, CogVideoX, AnimateDiff): all are built for CUDA GPUs. FramePack needs an NVIDIA RTX card; Wan 2.2 5B asks for ~24 GB VRAM; LTX-2.x is very large. On CPU they take tens of minutes to many hours per short clip, or run out of 16 GB RAM. A reported Wan2.2 5B run took about 36 min for 17 frames even on a discrete 16 GB AMD GPU. Conclusion so far: **not practical here**.
- **Google Flow:** no official API. The only "API" is an unofficial third-party wrapper that needs a dedicated account and captcha-solving; I will not use that.
- **Gemini Omni Flash** (`gemini-omni-1.1-flash`): real Google model, available through the Gemini API and aggregators, **no free API tier**, priced per second (sources conflict, roughly $0.07 to $1.50 per second).
- **Aggregators (fal.ai, Replicate…):** one key, many video models (Kling, Wan, Veo, Seedance, Omni Flash), pay per second. Not free.
- **open-higgsfield** (https://github.com/wide-trace/open-higgsfield): a Next.js UI over a **paid** API (`Authorization: Key …`, queue submit + status polling), with a 38-model catalog; it is not a free trick, and it has no license.

## 5. Ideas I want you to evaluate (and extend)

These are the directions I think might give a big quality jump on weak hardware. Tell me which are real, which are not, and what I am missing.

A. **Depth-based 2.5D parallax** from a single photo: monocular depth (Depth Anything V2 Small, Apache-2.0, ~25M params, ONNX/OpenVINO) → layered displacement → camera moves with real parallax. Cheap, deterministic, looks 3D.
B. **Cinemagraph-style animation of regions** (water, clouds, smoke, hair, flags, fire) using optical-flow / flow-field warping of masked regions (looping), driven by masks from segmentation. Is there a good CPU-friendly open-source method?
C. **Better cut-outs and clean backgrounds:** Segment Anything (SAM 2 / MobileSAM / EfficientSAM) on CPU for object masks; **LaMa** (ONNX) or similar for inpainting the background behind moved objects; matting for hair/edges.
D. **Frame interpolation to 60 fps and smoothness:** RIFE (ncnn-vulkan runs on Intel integrated GPUs) or FILM; temporal smoothing; proper motion blur.
E. **Upscaling / restoration:** Real-ESRGAN / SwinIR / similar via ncnn-vulkan or OpenVINO, to render low-res then upscale.
F. **Cheap generative building blocks that DO fit CPU or Intel iGPU:** few-step image models (SD-Turbo, LCM, SDXL-Turbo, FLUX-schnell quantized) through **OpenVINO** or `stable-diffusion.cpp`; tiny / distilled / quantized video models (GGUF), AnimateDiff-Lightning, etc. What is the **realistic** time per frame / per clip on an i5-10400 with 16 GB?
G. **Legitimate free compute:** Google Colab free GPU, Kaggle GPU quota, Hugging Face ZeroGPU Spaces (callable from code with `gradio_client`), Cloudflare Workers AI free allocation, Google AI Studio free tiers, other providers with an *official* free tier. Which of them allow **programmatic** use under their terms, with what limits, and which video/image models do they offer?
H. **Hybrid pipelines:** generate a few key images (free/cheap), then animate locally with A + B + D; or use an LLM "director" to plan shots, then assemble with the local engine.
I. **Finishing that makes cheap footage look expensive:** colour grading / LUTs, film grain, vignette, lens bloom and flares, camera shake, speed ramps, kinetic typography, SFX design (whooshes/impacts) and music. Which of these can be done automatically with FFmpeg / Remotion / OpenCV?
J. **Ideas from open-higgsfield worth copying** (concepts only): a model/effect **catalog with declared settings** so the UI is generated and validated; **several variations per request** (pick the best); a **history/gallery**; **first/last-frame and reference inputs**; **extend a clip** by chaining; a **queue with polling and deadlines**. Tell me how to apply them to a local CPU engine, where "variations" cost minutes each.

## 6. Questions for you

1. Rank the options in section 5 by **(visual impact) ÷ (effort and compute)** for my hardware. Be blunt about what will look bad.
2. For the top 3 to 5, give: repo or model link, **license (code and weights)**, **Windows install steps** (pip/exe), the exact command to run on `input.png` → output, **realistic runtime on a 6-core i5-10400 + UHD 630 + 16 GB** (measured if you can find it; clearly labelled estimate otherwise), RAM needed, and known Windows problems.
3. Is there **any** way to get real *generated* motion (new content, not just warped pixels) at an acceptable speed on this hardware? If the honest answer is "no", say so, and tell me the cheapest hardware upgrade or the best **officially free** cloud route.
4. Which free-compute routes in G are genuinely usable from code, within terms, for video or image-to-video? Give limits and how to authenticate.
5. Propose a **target architecture** that plugs into my existing Node CLI: a small set of Python tools called as child processes (JSON in, mp4/frames out), a cache keyed by inputs, and a low-res preview mode. Include the order in which you would build things so each step visibly improves the result.
6. What should I measure to **judge quality** automatically (so a "variations" feature can choose the best of N without me watching all of them)?

Format of the answer: (1) a ranked shortlist, (2) a comparison table, (3) a recommended build order with expected visual gain at each step, (4) an honest "limits" section. Prefer primary sources (official repos and model cards) over blog posts.
