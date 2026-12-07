# Third-party software used by Video Studio

Each keeps its own licence. None of it is modified by this project.

| Part | What it is | Licence |
|---|---|---|
| xFlow timeline editor | The free video editor Concat 0.2.13, downloaded unmodified from its official release by `scripts/install.ps1` (pinned and checked by SHA-256, see `studio/editor-release.json`). Started as a separate program, never linked. Source: https://github.com/jub0t/concat | AGPL-3.0-or-later (name and logo are trademarks of its author) |
| Remotion | Renders the scenes (React to video) | Remotion licence. Free for individuals and very small companies; larger teams need a company licence, check https://www.remotion.pro/license |
| Kokoro (kokoro-onnx) | Narration voices | Apache-2.0 |
| ISNet general-use | Cuts objects out of photos | Apache-2.0 |
| Real-ESRGAN general x4v3 | Upscales small photos | BSD-3-Clause |
| FFmpeg | Audio and video processing | LGPL/GPL, installed from its own package |
| three.js | Draws the 3D logo flight (`logos3d` scene) | MIT |
| @fal-ai/client | Uploads pictures to fal.ai for the AI studio (`studio/node_modules`) | MIT |
| @anthropic-ai/sdk | Calls the Claude API for the AI Director | Apache-2.0 |
| flow-mcp (https://github.com/GTAI-1/flow-mcp) and Google Flow | Optional: makes AI clips and images with your own Google Flow subscription (credits). Installed separately in `~/flow-mcp`, run as its own program; not bundled | flow-mcp's own licence; Google's terms for Flow. Personal use only, see `docs/LEGAL-COMPLIANCE.md` (B9) |
| fal.ai and its hosted models (Seedance, Kling, Veo, Wan, LTX, Seedream, FLUX) | Paid AI generation through your own fal.ai account | fal.ai Terms of Service and each model vendor's terms. Read `docs/LEGAL-COMPLIANCE.md` before any resale |
| Plus Jakarta Sans | The interface font (bundled in `studio/ui/public/fonts`, licence text next to it). Source: https://github.com/tokotype/PlusJakartaSans | SIL Open Font License 1.1 |
