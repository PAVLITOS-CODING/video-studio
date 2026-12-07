# Deep research prompt (ChatGPT)

Copy everything below the line into ChatGPT Deep Research.

---

I am building a local AI video studio and I need a thorough, source-backed research report. Please verify every claim against current official sources (licenses, docs, pricing pages, terms of service) and give the date you checked each one. Today is December 2026. Write the final report in Greek, but keep model names, license names and technical terms in English.

## My situation (fixed constraints)

- Location: Greece (European Union). Any license, terms of service or service that excludes the EU, or restricts use of outputs in the EU, is unusable for me.
- Hardware: Intel Core i5-10400 (6 cores), 16 GB RAM, Intel UHD Graphics 630 (integrated). No NVIDIA GPU. Windows 11.
- Budget: The only thing I pay for is my Claude Max subscription. It includes about $100 per month of Anthropic API credits. I do NOT want to pay any other platform or subscription (no fal.ai, Replicate, RunPod, Higgsfield, Hugging Face PRO, Colab Pro, etc.). Free tiers are acceptable only if their terms allow my use.
- Goal: Make high-quality marketing and product videos (ads, social media 9:16 / 16:9, product showcases, brand promos), as close as possible to the quality of Higgsfield (which aggregates Seedance, Kling, Veo, MiniMax H3, etc.). Mostly no humans or personas: products, objects, logos, text, motion graphics.
- Long term: The app may become a commercial SaaS. Prefer options whose licenses allow commercial use and offering the service to other people.

## What I already have (works today, runs locally)

- Node.js pipeline: a person describes a video, Claude writes a JSON script, code does the rest.
- Remotion 4 (React to video) for motion graphics: titles, charts, checklists, notifications, kinetic text, countdowns, 3D logos.
- Kokoro TTS (local voice), FFmpeg, OpenCV, ISNet (background removal, ONNX), Real-ESRGAN (upscaling, ONNX).
- Claude via `claude -p` writes the scripts.

## What I already evaluated and rejected (do not re-recommend unless something changed)

- HunyuanVideo / HunyuanVideo 1.5: Tencent license excludes the EU, UK and South Korea.
- MiniMax-H3 (open weights): license excludes the EU, UK, South Korea and USA; needs 4 data-center GPUs.
- Open-Sora 2.0: bundles components with non-commercial licenses (hunyuan_vae, FLUX.1-dev); needs 50+ GB VRAM.
- FLUX.1-dev / FLUX.2 dev / FLUX.2 klein 9B: non-commercial licenses.
- Shortlist that is legally OK but needs an NVIDIA GPU: Wan 2.2 (Apache-2.0), LTX-2.5 (LTX-2 Community License, free under $10M annual revenue).

## Research questions

### 1. Free GPU compute I can legally use
For every free GPU option (examples: Google Colab free, Kaggle Notebooks, Hugging Face ZeroGPU Spaces, Lightning AI free tier, Modal free credits, Paperspace/DigitalOcean free, Saturn Cloud, SageMaker Studio Lab, Google Cloud / AWS / Azure / Oracle free trials and startup programs, NVIDIA programs, academic programs, and any others you find):
- GPU type and VRAM, free quota per day/week/month, session time limits, queue times.
- Is it available to users in Greece/EU?
- Do the terms of service allow: (a) generating images/videos with open models, (b) calling it automatically from my own app/script, (c) commercial use of the outputs, (d) using it as a backend for a service offered to others?
- Can it realistically run Wan 2.2 (5B TI2V and 14B) or LTX-2.5 (including quantized/GGUF/fp8 versions), and how many seconds of 720p video per day would the free quota give?
- Does it require a credit card or a paid upgrade at any point?
Present this as a table, then rank the options.

### 2. Open video generation models (December 2026)
List every open-weights video model worth considering (Wan 2.1/2.2 and later open releases, LTX-2.x, CogVideoX, Mochi, SkyReels, Step-Video, MAGI-1, Kandinsky 5, and any newer ones). For each:
- Exact license name and link; commercial use allowed? Any revenue cap, territory exclusion (especially EU), restrictions on outputs, attribution requirements?
- Capabilities: text-to-video, image-to-video, first/last frame, video-to-video, audio, camera control, max resolution and duration.
- Minimum VRAM with official settings, and with community quantization (GGUF, fp8, NF4) plus CPU offload. Typical generation time for 5 s at 720p on RTX 3090, 4090 and 5090.
- Independent quality rankings (e.g. Artificial Analysis video arena, VBench) compared with Seedance, Kling, Veo and MiniMax.
Flag clearly which models are usable from the EU for commercial SaaS.

### 3. What can run on my current PC (no NVIDIA, 16 GB RAM)
Research everything that can produce good-looking product/marketing video on CPU or Intel integrated graphics (OpenVINO, ONNX Runtime with DirectML, etc.):
- Any small image-to-video or video model that runs on CPU/Intel GPU in reasonable time (minutes, not days)?
- Image generation on CPU/Intel iGPU (e.g. SD-Turbo, SDXL-Turbo, Z-Image Turbo, Qwen-Image, SANA, PixArt with OpenVINO): speed per image on an i5-10400 class CPU, and license for commercial use.
- 2.5D and 3D techniques from a single product photo: depth estimation (Depth Anything V2 and others), parallax/camera moves, single-image 3D reconstruction or Gaussian splatting, relighting, shadows and reflections, which run on CPU. Licenses.
- Frame interpolation (RIFE, FILM) and video upscaling (Real-ESRGAN, SeedVR2) on CPU: speed and license.
- Best practices for making photo-based product videos look premium (techniques used by motion designers).

### 4. What Claude (Anthropic API) can and cannot do for video
- Confirm the current terms of the API credits included with Claude Max (amount, which products they cover, rollover, whether I can use them in my own desktop app, whether I can use them to serve other users of a SaaS).
- Claude's current capabilities relevant to video: vision (checking rendered frames), code generation for Remotion / Three.js / WebGL shaders / SVG / Lottie, Agent SDK. Does any Claude model generate images, audio or video natively?
- Approximate cost in API credits per video if Claude writes the script, writes custom animation code and checks 10 to 20 rendered frames for quality. How many videos per month fit in $100?
- Open-source projects that already use an LLM to generate motion graphics or videos as code (e.g. Remotion + LLM, Manim + LLM, HyperFrames, Motion Canvas): what works best?

### 5. Cheapest hardware upgrade to run Wan 2.2 / LTX-2.5 locally
- Which NVIDIA GPUs are the minimum and the sweet spot (used RTX 3090 24 GB, RTX 4090, RTX 5090, RTX 5060 Ti 16 GB, RTX 5070 Ti, etc.)? Real generation times and quality limits for each.
- Current prices in Greece / EU (new and used), with links.
- Will it work with my i5-10400 system? Power supply wattage needed, PCIe compatibility, and whether I must upgrade RAM (32 or 64 GB) for offloading.
- Total cost of the cheapest setup that gives near-Higgsfield quality for 5 to 10 second clips, and the electricity cost per clip in Greece.

### 6. Higgsfield-like features with open tools
For each Higgsfield-style feature (camera control presets, product/character consistency across shots, motion transfer, video-to-video restyle, start/end frame, upscaling to 1080p/4K, lip-sync, effects presets), list the best open-source way to do it (ComfyUI workflows, LoRAs, VACE, Phantom, IP-Adapter equivalents, etc.), its license (EU commercial OK?), and its hardware needs.

## Output format

1. Executive summary in 10 bullets: what is realistically possible for me right now at zero extra cost, and what needs a GPU purchase.
2. The tables requested above, each with a "Source + date checked" column.
3. A ranked recommendation for three scenarios: (A) zero extra cost, current PC; (B) zero cost using free cloud quotas; (C) one-time GPU purchase.
4. A list of red flags: anything whose license or terms are unclear, changed recently, or that sources disagree on. Mark every unverified number as "unverified".
5. All links in one list at the end.

Do not recommend paid APIs or subscriptions as the solution. You may mention them only as a price comparison.
