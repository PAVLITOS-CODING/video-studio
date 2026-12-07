# Remotion public docs — licence, P1 APIs (M3)

Source: public remotion.dev pages, read 2026-12-07 by a docs-only subagent (no GitHub, no LICENSE.md, no package source).
Paraphrased; detail a page did not show is marked "not documented". The ecosystem table with our decisions is in
`docs/engine/REMOTION_REVERSE_ENGINEERING.md` (area G).

## Licence and terms
- **Current terms (4.0, updated 2023-11-23)**, https://www.remotion.dev/docs/terms-4-0:
  - A generic terms-of-use document.
  - The embedded software is under a "some-rights-reserved" licence (LICENSE.md in the repo, **not read by design**), which wins over the terms where they conflict.
  - No clause on reverse engineering, no non-compete, nothing about API names or benchmarks.
  - It does contain:
    - no reselling or copying of any part of the service without permission;
    - all IP belongs to the owner;
    - the Remotion name may not be used to promote other products or imply endorsement;
    - **a scraping clause**: no automated extraction of content from Remotion's properties without permission.
- **Upcoming v5 terms**, https://www.remotion.dev/docs/terms:
  - Reverse engineering is forbidden only for parts *not* provided as source.
  - Visible source is not open source.
  - You may modify for your own use, but not to sell a derivative.
  - Running a service where end users upload their own Remotion code needs approval.
  - Swiss law.
- **FAQ and pricing**, https://www.remotion.dev/docs/license/faq and /pricing:
  - Remotion is source-available, not OSI.
  - **The free licence covers individuals and companies of ≤ 3 people.**
  - Otherwise a company licence applies: $25/seat/month, or automation at $0.01/render with a $100/month minimum. Automation means code that calls the render API or uses the Player.
  - H.264/HEVC/AAC patent fees are not covered.
  - Client-side render telemetry is always on.

**What this means for us (engineering reading, not legal advice):**
1. We copy no Remotion code, assets, docs text or branding. The engine is written from our own experiments and specs.
2. Our product and SDK do not use the name "Remotion" and do not claim compatibility or endorsement. Our public API gets its own names. Any adapter that keeps our *existing* compositions running is internal migration code, not a product feature.
3. Remotion stays in the app under the free licence (individual / ≤ 3 people) until migration, and **is removed at runtime after migration**. That also removes the automation-pricing question.
4. Doc reading has stayed low-volume and manual. Remotion publishes `llms.txt` and `.md` pages for agents, but no page grants permission explicitly. **For the user to decide:** whether to stop automated doc reads altogether and rely on black-box experiments only.
5. Open: LICENSE.md itself should be read by the user (or a lawyer) before any commercial release.

## P1 API behaviour from docs (compared with our observations)
- **TransitionSeries** (`@remotion/transitions`):
  - Children are `.Sequence` / `.Transition` / `.Overlay`.
  - Total = Σ sequences − Σ transitions; overlays do not change it. **Matches our EXP-TRAN-01.**
  - A transition may not be longer than either neighbour. No two adjacent transitions or overlays.
  - `presentation` defaults to `slide()`.
  - `useTransitionProgress()`: outgoing scene entering = 1, exiting 0→1; incoming scene entering 0→1. **Matches our probe values.**
  - Scene-local frames during a transition are not documented; they are settled by our mounting table in `transitions.md`.
  - Timings:
    - `linearTiming` (easing default not documented);
    - `springTiming` (`durationRestThreshold` 0.005);
    - custom timing = `{getDurationInFrames, getProgress}`.
  - Presentations: fade (only the incoming scene fades by default), slide (push), wipe (8 directions), flip (exiting scene rotates 180°, perspective 1000), clockWipe, iris, cube (4.0.540), none.
  - Custom presentation component props: `presentationDirection`, `presentationProgress`, `presentationDurationInFrames`, `passedProps`.
- **Audio**:
  - `Html5Audio` (old `<Audio>`): volume as a number or per-frame callback, `trimBefore`, `playbackRate`, **`preservePitch` default true** (matches our 880 Hz result), `loop`, `muted`, `toneFrequency` (render only).
  - `@remotion/media` `<Audio>`: `preservePitch` **default false**; falls back to Html5Audio.
  - Mixing algorithm not documented. Our experiment shows simple summing at these levels; clipping behaviour is still open.
  - renderMedia: sample rate 48 000, audio bitrate 320k, ProRes → pcm-16, `enforceAudioTrack`, `separateAudioTo`.
- **Video**:
  - `Html5Video` sets `currentTime = frame/fps` and holds the last frame. **Frame accuracy is "not guaranteed"**, which our EXP-MEDIA-02 confirmed (23/50 wrong under load).
  - `@remotion/media` `<Video>` and `OffthreadVideo` are documented as frame-perfect.
  - OffthreadVideo `transparent` (PNG extraction), `toneMapped` default true.
- **Premount**: preview/Player only, with **no effect while rendering** (matches our probe). Studio default 2 s (4.0.535+). `postmountFor` keeps a component mounted after it ends.
- **Sequence**:
  - `layout` defaults to `absolute-fill`. `durationInFrames` defaults to Infinity.
  - Nested offsets add; nested `playbackRate`s multiply. `loop` needs a finite duration.
- **Transparency**:
  - WebM VP8/VP9 + `yuva420p` + PNG frames, or ProRes 4444/4444-xq + `yuva444p10le` + PNG frames.
  - H.264 cannot carry alpha.
  - Default CRF: h264 18, h265 23, vp8 9, vp9 28, av1 30. ProRes default profile hq.
- **makeCancelSignal**: `{cancelSignal, cancel}`; the render rejects with "renderMedia() got cancelled". Cleanup is not documented; our experiment showed no leftovers.
- **Player** (`@remotion/player`, DX-02):
  - Required: component, durationInFrames, fps, compositionWidth/Height.
  - Options: controls, loop, autoPlay, playbackRate (−10…10, ≠ 0), in/out frames, renderLoading/Poster, errorFallback.
  - Ref methods: play, pause, seekTo, getCurrentFrame, volume, fullscreen.
  - Events: play, pause, ended, seeked, timeupdate, frameupdate, ratechange, error, waiting, resume…
- **Studio** (DX-01):
  - Props editor inferred from defaultProps (zod optional), with save-back to source.
  - Render queue with retry.
  - Timeline/canvas interactivity (move, scale, rotate, keyframes, undo, writes back to code; 4.0.475+).
  - Customisable keyboard shortcuts.
  - `@remotion/studio` control APIs.
- **Shapes** (`@remotion/shapes`, MIT, GFX-03):
  - Each `makeX()` returns `{path, width, height, transformOrigin}`.
  - Shapes: rect, circle, ellipse, triangle, star, polygon, pie, heart, arrow.
  - Components take fill / stroke. Being generic geometry, this is easy to write ourselves.

## Gaps left for black-box tests
- Audio clipping and normalisation.
- `linearTiming` default easing.
- How `springTiming` sets its duration automatically (we measured 23 frames for damping 200 at 30 fps).
- The exact CSS of the absolute-fill wrapper.
- Whether the old `<Video>`/`<Audio>` names are aliases.
