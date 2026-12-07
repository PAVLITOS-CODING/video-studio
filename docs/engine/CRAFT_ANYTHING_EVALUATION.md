# Craft Anything evaluation

Status: **installed, verified and smoke-tested on this PC** (2026-12-07). Verdict: **keep as a
development tool** for two specific jobs (below). It is never a runtime dependency of the studio.

## Hands-on results (2026-12-07)

| Step | Result |
|---|---|
| Download | `gh release download v0.6.1` → `tools/craft-anything/download/` (git-ignored): portable zip 69,934,191 B, `SHA256SUMS.txt`, `.asc` |
| SHA-256 | **match** `bd370fba…de54` (GitHub API digest = `SHA256SUMS.txt` = local file) |
| GPG signature of `SHA256SUMS.txt` | **not verified**: signing key `568DC1F68F8FAECC797F3C7B006DAF6BB0EF334E` (EdDSA) is not published in the repo; we did not fetch keys from a keyserver |
| Authenticode | **Valid** on `craft-anything-cli.exe` and `craft-anything.exe`, signer `CN=Learning Machines Inc` (Atlanta, US), Microsoft timestamp |
| Install | Portable, extracted to `tools/craft-anything/app/craft-anything-0.6.1-windows-x64-portable/` (141 MB). No system installer, no PATH change |
| `--version` | `craft-anything-cli 0.6.1` |
| `doctor` | `healthy: true`. Chrome found (used for web tools), Java and GDB found, MCP self-test OK (30 tools in default listing). Optional engines (Ghidra, Frida, rizin…) absent; not needed here. No AI backend configured (not needed for inspection) |
| `commands` | 340 lines; tools grouped by toolset. Relevant: `web-site-open`, `web-site-capture`, `web-page-states-capture`, `web-walkthrough-record/check`, `web-pixels-compare`, `web-snapshots-compare`, `core-evidence-*` |
| Brief's commands | `doctor`, `commands`, `mcp` exist as documented. Also `setup`, `capabilities`, `triage`, `report`, `chat`, `rebuild`, `ai`, `uninstall` |
| MCP registration | `claude mcp add craft-anything --scope local` → `craft-anything-cli mcp --clean-room --project tools/craft-anything/evidence/remotion-study.cany`. Local scope = private to you, this project only, not in git. Status ✔ Connected. Its tools appear in **new** Claude Code sessions (not in the session that added it) |
| Smoke 1: `web-pixels-compare` on our preview stills | identical frames → `identical: true`, perceptual (SSIM of luma) 1.0; scene 1 vs 2 → 36 % pixels differ, layout 0.74, perceptual 0.68. Returns evidence records with SHA-256 of both inputs |
| Smoke 2: clean-room capture of Remotion Studio (localhost:3123) | via one MCP session: `web_site_open` 6.5 s, `web_site_capture` 1.4 s → screenshot, `capture.json` (207 outline items, a11y tree, visible text, design tokens). README states page HTML/CSS/scripts were not read. `web_page_states_capture` needs an `output_directory` (our call omitted it; to redo) |

Findings from use:
- **Each CLI command starts and closes its own browser**, so multi-step web work must go through one MCP
  session (or the app). We drive it with `scripts/craft-anything-session.mjs` (stdio MCP client: `node scripts/craft-anything-session.mjs <cli.exe> <project.cany> <calls.json> <out.json>`).
- The capture includes Remotion Studio's **design tokens** (colours, fonts, radii). Per the brief we must not
  copy Remotion's look: for Phase 5 we use only the **behaviour inventory** (which controls, menus, states,
  shortcuts exist), and our own design system for the look.
- `web_pixels_compare` works on PNG pairs only (no video, timing or audio). It is a good second opinion and
  evidence log for still frames; the Comparison Lab (frame sequences, SSIM/PSNR per frame, ffprobe, audio) is
  still ours to build.

## Verdict

| Use | Decision |
|---|---|
| Remotion Studio behaviour inventory (Phase 5), clean room | **Use** (`web_site_open` → `web_page_states_capture` → `web_walkthrough_record`) |
| Still-frame comparison with evidence records | **Use** as second opinion next to our own SSIM/PSNR |
| Rebuilding Remotion with `rebuild` | **Don't**: targets websites/apps/games, not a library |
| Deep mode on Remotion code | **Don't** (licence + clean room) |
| REA (already connected globally) | Overlaps; not used for this project to avoid two evidence stores |

Rollback: `claude mcp remove craft-anything -s local` and delete `tools/craft-anything/`.

---

The sections below are the desk evaluation written before installation.

## Facts (checked 2026-12-07 with `gh api`)

| Item | Value | Source |
|---|---|---|
| Repository | github.com/storytold/craft-anything (ArtCraft team) | GitHub |
| Licence | MIT OR Apache-2.0. ArtCraft name/logos excluded (trademark, `docs/brand/LICENSE-brand.txt`) | README, `LICENSE-*` |
| Language | Rust (pure Rust engine, egui desktop app, CLI, MCP server) | README |
| Maturity | "early alpha" (the project's own label) | README Status |
| Latest stable | **v0.6.1**, published 2026-11-12, `prerelease=false` | Releases API |
| Nightlies | daily `0.6.1-nightly.*` prereleases (latest 2026-12-05) | Releases API |
| Windows x64 assets (v0.6.1) | `craft-anything-0.6.1-windows-x64-portable.zip` 69,934,191 B, sha256 `bd370fbaa2b44dbc13581db5ffd2bf66924ed40e433c7902212aa17ca781de54`; `craft-anything-0.6.1-windows-x64.msi` 58,265,600 B, sha256 `e0d4daf96d657f98efda7348b20d399b183f2411cde00aea0116a685e6af2cdd`; `SHA256SUMS.txt` + `.asc` signature | Releases API |
| Signing | README says Windows installers and executables are code-signed (to verify with `Get-AuthenticodeSignature` after download) | README |
| Installed here? (before install) | **No.** `craft-anything-cli` is not on PATH, no install under `%LOCALAPPDATA%\Programs`, no MCP entry in `claude mcp list` | checked |
| Related tool already installed | **REA** (`rea-agents`, run through npx) is connected as an MCP server in Claude Code with 300+ reverse-engineering tools (web capture, screenshot comparison, JS analysis, reconstruction ledgers) | `claude mcp list` |

## What it offers (from its docs)

- **Study → Build → Check → Ready** loop. The builder is the person's own unmodified `claude -p`
  (so builds spend Claude Max usage), driven with `--mcp-config`, `--strict-mcp-config` and a
  `--permission-prompt-tool` that approves edits inside the project `app/` folder.
- **320 tools**, each a CLI subcommand and an MCP tool: `craft-anything-cli commands`,
  `craft-anything-cli mcp`, `craft-anything-cli doctor`, `craft-anything-cli rebuild <target> "<request>"`,
  `craft-anything-cli setup`. The commands in our brief (`doctor`, `commands`, `mcp`) match the README of
  v0.6.1; still to be confirmed against the installed binary.
- **Clean room** (default): reads nothing inside the target; works from screenshots, visible text,
  measured layout, colours, fonts. **Deep**: reads code and files.
  Its own docs say Clean room is a policy, **not an OS sandbox**; an agent with "commands: allow"
  runs with the user's permissions.
- **Check** compares a rebuilt *website* with the original at three screen widths, or runs an app's/game's
  self-test. Evidence records carry confidence, coverage and limitations.

## Fit for this project (assessment, to be confirmed hands-on)

| Our need | Fit | Why |
|---|---|---|
| Study Remotion's rendering behaviour (frames, timing, media) | **Low** | Its checks compare web pages, not video frames or timing. Our own Comparison Lab (frame diff, SSIM/PSNR, ffprobe, audio) is required regardless. |
| Study Remotion Studio's UI (Phase 5) | **Medium-High** | Remotion Studio is a local web app (`npx remotion studio`). Clean-room website study (screens, layout, menus) is exactly its strength. We must use it for *behaviour inventory*, not to copy Remotion's look (brief §11). |
| Feature inventory / specs | **Medium** | Evidence ledger is useful for recording sources. The inventory itself comes from Remotion's public docs + our black-box renders. |
| Independent implementation | **Low-Medium** | `rebuild` targets websites/apps/games. A video framework is a library; "recreate this" is not a meaningful request. We build with Claude Code directly. |
| Comparing our engine vs Remotion | **Low-Medium** | Screenshot comparison helps for Studio UI parity; frame parity uses our own lab. |
| Deep mode on Remotion code | **Not used for the engine** | Remotion's licence forbids selling a derivative of its code. To keep future commercial use open, the implementation must not be derived from its source. Deep mode stays off for anything that feeds the engine. |

Overlap: REA (already connected) covers screenshot capture/comparison and evidence bundles too.
The hands-on step decides which of the two we actually keep; we don't need both.

## Install plan (approved and carried out 2026-12-07, results above)

1. Download `craft-anything-0.6.1-windows-x64-portable.zip` (69.9 MB) and `SHA256SUMS.txt` from the
   v0.6.1 GitHub release into an empty folder `tools/craft-anything/` (not in git).
   Portable keeps its settings beside the app and needs no system installer.
2. Verify the SHA-256 against the value above and `SHA256SUMS.txt`; verify the Authenticode signature
   of `craft-anything-cli.exe`. Stop if either fails.
3. `craft-anything-cli --version`, `doctor`, `commands` → record output here.
4. Register it in Claude Code **only for this project** (`.mcp.json` or `claude mcp add --scope project`)
   in Clean room mode, after seeing which tools it exposes.
5. Smoke tests: (a) clean-room study of a running Remotion Studio on localhost (behaviour inventory only),
   (b) screenshot comparison of two of our own still renders.
6. Verdict: keep as a dev tool, or drop in favour of REA / our own lab. Never a runtime dependency.

## Risks and limits

- Early alpha; several features are "built, not yet run live" by its own STATUS.md.
- Builds run `claude -p` under the user's subscription (usage counts against Claude Max).
- Clean room is not isolation. Our separation is enforced by folder layout and by policy
  (see `REMOTION_REVERSE_ENGINEERING.md` → Clean-room protocol).
- Its licence policy avoids H.264/AAC encoders; irrelevant to us (we only run FFmpeg as a separate program).
