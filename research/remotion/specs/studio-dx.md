# Studio / developer-experience behaviour inventory (DX-01, DX-02, DX-03)

**What this is:** a list of *functions* the Remotion Studio (4.0.540) offers, observed as a user on our own project
(`video-projects/remotion-studio`, `npm run dev -- --port 3123`). Its purpose is to decide what our visual editor (M9)
must be able to do.

**What it is not:** a description of the look. Layout, colours, icons, wording and branding are deliberately not
recorded and **must not be copied**. Our editor gets its own design.

**Evidence** (git-ignored, under `tools/craft-anything/evidence/`):
- `studio-m3-capture/` comes from Craft Anything `web_site_capture` in clean-room, visitor-view mode.
- `studio-m3-states/` comes from `web_page_states_capture`: 8 menus opened one at a time.
- The menu and dialog texts below were read from the accessibility tree in the built-in browser.
- Date: 2026-12-07.

## Functions found

| Area | Functions |
|---|---|
| Composition list | All registered compositions, with folders. Per item: open, render, more actions. Search / quick switcher (Ctrl+K). Separate tab for assets in `public/`. |
| Per-composition actions | Open in a new window. Open the composition or component source in the editor (and "Open in…" another editor). Copy context for agents. Copy file location. Copy ID. Rename. Duplicate. Delete (these **edit the source file**). |
| File menu | New composition (N). New folder. Open the project in the editor or file explorer. Open the repo. |
| View menu | Preview size. Zoom and pan gestures. Pixel grid (P). Rulers. Guides. Snapping (M). Left/right sidebars. Transparency as a checkerboard (T). Quick switcher. In mark (I), out mark (O), clear marks (X). Go to frame (G). Fullscreen. |
| Preview overlay options | Outlines (O). Rulers and guides (R). Pixel grid (P). |
| Tools menu | Ask AI (Ctrl+I). Colour picker (C). Install a package. |
| Help menu | Keyboard shortcuts (?). Docs. Issue tracker and community links. |
| App menu | About. Changelog. Settings. Acknowledgements. **Restart studio server**. |
| Inspector (right panel) | Source locations of the composition and component, which open in the editor. **Editable metadata**: width, height, fps, duration. Actions: add solid, add text, add asset, add composition, "generate with agent", element browser. |
| Jobs panel | Queue of server-side renders started from the Studio. |
| Transport bar | Zoom (fit / %). Playback rate. Loop. Mute. In/out points. First frame, step back, play, step forward. Checkerboard. Snapping. View options. Fullscreen. Render button with a type selector. |
| Timeline | Current time and frame field, which can be clicked to type a frame. Frame-tick toggle. Zoom slider (px per frame). Sequence tracks. |
| Render dialog ("render on the server") | Types: still, video, audio, image sequence. **General**: codec, frame range, output name, log level. **Input props**: an editable form *if the composition has a schema*. **Picture**: image format PNG/JPEG, JPEG quality 80, scale. **Audio**: muted, audio codec AAC, enforce audio track, separate audio file, custom bitrate, sample rate 48 kHz. **Encoding**: CRF 18 or bitrate, bufsize/maxrate, pixel format, colour space, x264 preset, GOP size, hardware acceleration (off), no parallel encoding. **Environment**: env variables. **Other**: concurrency (6× here), delayRender timeout 30 000 ms, media/OffthreadVideo cache and threads, web-security / cert flags, headless and Chrome mode, OpenGL backend, effect backend, dark mode, user agent, "create a reproduction", beep when finished. |
| Render in browser | Separate client-side export option. |
| Live reload | Edits to source files reload the preview. Known from the docs; checked in earlier sessions by editing files during `npm run dev`. |
| Update check | An "Update available" button shows, so **the Studio contacts the network** (npm registry). Our editor must work fully offline and make no hidden network calls. |

## Gaps (not observed yet)
- How the timeline nests and draws sequences. Needs a composition with nested Sequences.
- How a schema-driven props form behaves (zod). None of our compositions has a schema.
- Render-queue behaviour: progress, cancel, open the output.
- What the "Delete / Rename / Duplicate" edits do to source files. Deliberately not triggered: they change our code.

## What our editor (M9) needs, by priority

| Priority | Requirement |
|---|---|
| P0 | Composition list. Frame-exact scrubbing and preview. Play, step, go to frame. In/out range. Loop. Playback rate. Zoom to fit. Checkerboard for transparency. |
| P0 | Render dialog for **our** options: codec, range, scale, quality, concurrency, timeout, transparency. Job queue with progress, cancel and output link. |
| P0 | **Script-first editing.** Our users edit `video.json` and scenes, not React. Inspector fields edit scene props and timing. Undo. |
| P1 | Timeline with scene and sequence tracks, drag to retime. Rulers, guides, snapping, safe areas. |
| P1 | "Copy context for agents" equivalent: export the current scene, frame and props as a prompt for Claude. This fits our Claude-first SDK. |
| P2 | Asset browser. Colour picker. Keyboard-shortcut sheet. |
| Out | Package installer. Social links. Update check. Source-file rename/delete of React components (we have no user-facing React). |
