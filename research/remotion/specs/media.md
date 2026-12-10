# Media specs (MEDIA-01, MEDIA-02, MEDIA-05, CORE-07)

Evidence: experiment **EXP-MEDIA-01** = fixture `FxMedia` (`fixtures/Media.tsx`), 1280×800, 30 fps, 50 frames.
Source videos are made by `probes/make-media.mjs` (no downloads): `counter30.mp4` (30 fps, 90 frames) and
`counter25.mp4` (25 fps, 75 frames); every source frame shows its own index as a barcode. The tile barcodes are decoded
from Remotion's PNG output (`manifest.json → fixtures.FxMedia.decoded`). Doc references: `remotion-docs.md`.

## MEDIA-02 `<OffthreadVideo>` frame selection (observed, all 50 frames decoded without error)
| Tile | Props | Source frame shown at composition frame f |
|---|---|---|
| T0 | plain, 30 fps source in 30 fps comp | **f** (exact, every frame) |
| T1 | `trimBefore={10}` | **f + 10** |
| T2 | `playbackRate={2}` | **2f**, and after the source ends (index 89 at f = 45) it **holds the last frame** (f = 45…49 → 89) |
| T3 | 25 fps source | **floor(f × 25 / 30)** (0,0,1,2,3,4,5,5,6,…; e.g. f = 7 → 5, f = 13 → 10) |
| T4 | inside `<Sequence from={15}>` | not mounted before 15, then **f − 15** |

Rule: see EXP-MEDIA-02 below (confirmed with playbackRate ≠ 1 and a 25 fps source).

## MEDIA-01 `<Img>`
- T5 renders `test-card.png` with `objectFit: cover` in a 400×225 box; reference PNGs stored. Load-wait behaviour
  (render waits for the image) is implied by every frame showing the image from frame 0; failure/retry behaviour → EXP-MEDIA-02
  (missing file, slow server).

## CORE-07 `staticFile(name)`
- Files from the bundle's `publicDir` are reachable by `staticFile("counter30.mp4")`. URL encoding of special characters
  (spaces, `#`, Greek letters) → EXP-MEDIA-02.

## MEDIA-05 Google Fonts (`@remotion/google-fonts/Inter`, `loadFont("normal", { weights, subsets: ["latin","greek"] })`)
- `FxVisual` renders Greek and Latin in Inter 400/800 with ligatures (fi, ffl) and ½ — visually confirmed on frame 30.
- The font files are fetched over the network at render time (doc notes). Our engine requirement: same families,
  weights and subsets **from local files** (Inter, Noto Sans/Serif are OFL-1.1), so renders work offline.

## Acceptance criteria
- AC-MEDIA-1: decoding `FxMedia` rendered by our engine gives the **identical** tile table (5 tiles × 50 frames).
- AC-MEDIA-2: T5 tile SSIM ≥ 0.99 vs reference (scaling filter differences allowed within threshold).
- AC-MEDIA-3: a font test renders Inter/Noto with Greek text with no fallback glyphs (checked by comparing against a
  reference render; SSIM threshold to be calibrated).

## EXP-MEDIA-02 (M3): rule check, Html5Video, special characters
Fixture `FxMedia2` (`fixtures/AudioAlpha.tsx`), decoded in `manifest-m3.json → experiments.media2`.

| Tile | Props | Observed source frame at comp frame f |
|---|---|---|
| 0 | `Html5Video` (browser `<video>`), 30 fps all-intra source | run 1 (idle PC): **f** on all 50 frames. Run 2 (PC busy with a dev server + browser automation): **wrong on 23 / 50 frames, up to 7 frames off** (0,1,0,0,2,5,6,3,…) → **not frame-accurate**, as the docs warn |
| 1 | OffthreadVideo `trimBefore=10 playbackRate=2` | **10 + 2f**, holds 89 after the end |
| 2 | OffthreadVideo 25 fps source, `trimBefore=10` | 8, 9, 10, 10, 11, 12 … = **floor((10 + f) × 25 / 30)** |
| 3 | OffthreadVideo `playbackRate=0.5` | floor(f / 2) |
| 4 | `<Img src={staticFile("test card #1 Ελλάδα.png")}>` | image loads (spaces, `#` and Greek letters are encoded correctly) |

OffthreadVideo tiles 1–3 matched their rule on **50/50 frames in both runs** (load-independent).

**Corrected rule (supersedes the M2 guess):** `trimBefore` is counted in **composition frames** (tile 2 proves it: 10
composition frames = 1/3 s = source frame 8.33 at 25 fps). Shown source frame =
`floor(((trimBefore + localFrame × playbackRate) / compFps) × srcFps)`, clamped to the last source frame.
(The docs describe `trimBefore` as frames to skip at the start; the unit only shows with a source whose fps differs.)

## MEDIA-04 `<Audio>` (EXP-AUDIO-01)
Fixture `FxAudio`: three pure tones (440 / 660 / 880 Hz, made by `make-media.mjs`); output rendered as `codec: "wav"`
and as h264+AAC; per-frame tone energy measured with a Goertzel filter (`experiments.audio.windows`).

| Track | Setup | Observed |
|---|---|---|
| 440 Hz | from 0, `volume={f => interpolate(f,[0,30],[0,1],clamp)}` | energy rises linearly from 0 (f0) to full (f30) and stays: **per-frame volume callback is applied per frame** |
| 660 Hz | `<Sequence from={30}>`, `volume={0.5}`, `trimBefore={15}` | silent before f30, then ~0.52 × the 440 level: **starts at the Sequence, scaled by volume** |
| 880 Hz | `<Sequence durationInFrames={60}>`, `playbackRate={2}`, `volume={0.6}` | energy stays at **880 Hz** (none at 1760 Hz) → **pitch preserved** at 2× speed; stops exactly at f60 |
- Mixing: the three tracks are summed (all three bands present at once on f30…59).
- Output facts: `codec: "wav"` → PCM s16le, **48 kHz, stereo**, exactly 3.000 s (144 000 samples for 90 frames);
  h264 → AAC-LC 48 kHz stereo.
- Not separated yet: whether the 880 track ended because of the Sequence or because the 4 s file ran out at 2× (both at
  f60) → re-test with a longer file.

AC-AUDIO-1: our engine's mix gives the same per-frame band energies within ±3 % and the same start/stop frames.

**Engine decision this forces:** video frames are decoded by the engine (FFmpeg, frame-exact, like OffthreadVideo);
a browser `<video>` element is never trusted for final renders. Only the live preview may use it.

## Still open
`trimAfter` / `durationInFrames` on media, audio from OffthreadVideo itself, `loop` on Audio, `transparent` OffthreadVideo
input, VFR sources, seeking deep into long files (accuracy + time), corrupt files, remote URLs, `@remotion/media` `<Video>`.

## EXP-MEDIA-03 — colour of untagged video (M6, 2026-12-10)

Black-box comparison through the Comparison Lab (`jobs/lab-types`, `clip` scene): a 1280×720 `yuv420p` H.264 clip with
**no colour tags** (made with FFmpeg `testsrc2`, BT.601 matrix at encode time). The old renderer shows its colour bars
slightly desaturated (pure red appears as about (255, 20, 0)). This matches decoding with the **BT.709** matrix in TV range.
Decoding with BT.601 gives pure colours and fails the lab (clip SSIM 0.968, PSNR 27.0 dB). With BT.709 it passes
(SSIM 0.989, PSNR 41.1 dB).

Rule used by our engine (`engine/node/video.mjs`): a source's own `color_space`/`color_range` tags are honoured, and an
untagged source is read as BT.709 TV range. Not yet measured: untagged SD (≤ 576 lines) sources. Some players use BT.601
for those; this is open, and our app's clips are phone/HD footage.
