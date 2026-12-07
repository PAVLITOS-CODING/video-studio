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

Rule derived: source time = (local frame / comp fps) × playbackRate + trimBefore / comp fps; shown source frame =
floor(source time × source fps), clamped to the last frame. (The floor-vs-round choice is decided by T3; the
`trimBefore` unit = composition frames is decided by T1 at playbackRate 1 only → EXP-MEDIA-02 must test
`trimBefore` with playbackRate ≠ 1 and with a 25 fps source.)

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

## Not yet probed (EXP-MEDIA-02)
`trimAfter`, `volume`/audio, `transparent` videos (alpha), VFR sources, seeking far into long files (accuracy +
time), corrupt files, `<Video>` / `<Html5Video>` vs OffthreadVideo, `<Audio>`, remote URLs, image load errors.
