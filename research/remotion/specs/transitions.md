# Transition specs (TRAN-01, TRAN-02)

Evidence: experiment **EXP-TRAN-01** = fixture `FxTransitions` (`fixtures/Transitions.tsx`), 640×360, 30 fps. Probes in
every scene log absolute frame, local frame and `useTransitionProgress()` (entering, exiting, isInTransitionSeries);
`reference/4.0.540/manifest-m3.json → experiments.transitions`. Reference PNG frames of each presentation are kept
(git-ignored) for visual comparison. Doc notes: `remotion-docs-p1.md`.

Setup: A 30 —fade linear 10→ B 30 —slide(from-left) linear 10→ C 30 —wipe(from-top-left) spring(damping 200)→ D 30
—flip linear 12→ E 30 —clockWipe linear 15→ F 20.

## Duration
- Composition duration computed as Σ scenes − Σ transition durations = 170 − 10 − 10 − **23** − 12 − 15 = **100**.
- `springTiming({ config: { damping: 200 } }).getDurationInFrames({ fps: 30 })` = 23 — equal to
  `measureSpring({ fps: 30, config: { damping: 200 } })` from the math golden file (default threshold).

## Mounting and local frames (observed)
| Scene | Mounted (absolute) | Local frames |
|---|---|---|
| A | 0…29 | 0…29 |
| B | 20…49 | 0…29 |
| C | 40…69 | 0…29 |
| D | 47…76 | 0…29 |
| E | 65…94 | 0…29 |
| F | 80…99 | 0…19 |
- Each scene starts `transition duration` frames before the previous scene ends; both are mounted during the overlap;
  a scene's local frame starts at 0 when it mounts (i.e. at the start of its entering transition).

## Progress values (`useTransitionProgress`)
- Linear timing of length L: on overlap frame k (0…L−1) the entering scene reports `entering = k / L` and the exiting
  scene reports `exiting = k / L` (A→B: 0, 0.1 … 0.9). Outside a transition: entering = 1, exiting = 0.
- Spring timing: progress follows the spring curve stretched to its measured duration (C→D: 0, 0.0446, 0.1443, 0.2642,
  0.3849, 0.4963 … 0.9978…).
- `isInTransitionSeries` = true inside TransitionSeries scenes.

## Presentations (visual)
- fade, slide(from-left), wipe(from-top-left), flip, clockWipe(width, height): reference frames at every overlap frame.
  Our engine must match these frames with SSIM ≥ calibrated threshold; exact presentation geometry (e.g. flip perspective,
  clock-wipe path) is re-derived from these images and the docs, not from code.

## Acceptance criteria
- AC-TRAN-1: identical duration, mounting table, local frames and progress values (≤ 1e-4) for this fixture.
- AC-TRAN-2: per-frame SSIM of each presentation vs reference ≥ threshold (Comparison Lab).
- AC-TRAN-3: the legacy explainer compositions (`src/explainer*`) render through our engine with no code change other than
  the import mapping.

## Not yet probed
`TransitionSeries.Overlay` (if present in 4.0.540), transitions at the very start/end, presentation options other than
those above (slide directions, wipe directions, iris, cube, none), newer exports seen in the package
(`blurSlide`, `crossZoom`, `dreamyZoom`, `filmBurn`, `linearBlur`, `pushCut`, `makeHtmlInCanvasPresentation`) — not used by
our app (P2).
