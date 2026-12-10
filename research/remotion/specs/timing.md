# Timing specs (TIME-*, CORE-03 frame part)

Evidence: experiment **EXP-TIME-01** = fixture `FxTiming` (`research/remotion/fixtures/Timing.tsx`), 640×480, 30 fps,
45 frames, rendered with Remotion 4.0.540 by `probes/render-reference.mjs`; per-frame values decoded from pixels in
`reference/4.0.540/manifest.json → fixtures.FxTiming.decoded`. Doc references: `remotion-docs.md` (study notes from
remotion.dev). Behaviour below is what was **observed**; our engine must reproduce it exactly (integer frames: exact
match; fractional: within 1e-9).

Notation: `f` = composition frame; "mounted" = children rendered at all.

## CORE-03a `useCurrentFrame()` at the root
- Returns `f`, an integer 0 … durationInFrames−1 during rendering. *(row 0: 0…44)*

## TIME-01 `<Sequence>`
| Case | Mounted when | Child's `useCurrentFrame()` | Evidence |
|---|---|---|---|
| `from=10 durationInFrames=20` | 10 ≤ f < 30 | f − 10 (0…19) | row 1 |
| nested `from=5 dur=10` inside the above | 15 ≤ f < 25 (offsets add: 10+5) | f − 15 (0…9) | row 2 |
| `from=-5 dur=20` (negative start) | 0 ≤ f < 15 (ends at from+dur = 15) | f + 5 (starts at 5, not 0) | row 3 |
| `from=30`, no duration | 30 ≤ f < end | f − 30 | row 5 |
| `from=12.5` (fractional) `dur=10` | 13 ≤ f ≤ 22, i.e. 0 ≤ f − 12.5 < 10 | **f − 12.5, fractional** (0.5, 1.5, …, 9.5) | rows 10, 12 (row 12 prints 2×frame: 1,3,5…19) |

Rules derived:
1. Mounted iff `0 ≤ f − from_abs < durationInFrames` where `from_abs` is the sum of ancestor `from`s; default duration = infinite.
2. Local frame = `f − from_abs` with no rounding.
3. A child Sequence's window is clipped by its parent's (row 2 never shows outside 10…29).
4. `useVideoConfig().durationInFrames` **inside a Sequence returns the Sequence's duration** (20), not the composition's
   (45 at the root). *(rows 8, 9)* — important compatibility detail.

## TIME-02 `<Freeze>`
- `frame=7` inside a Sequence: children see 7 for every frame the Sequence is mounted (10…29), and are not mounted outside it. *(row 4)*
- `active={false}`: transparent pass-through, children see the normal local frame. *(row 11)*

## TIME-03 `<Series>` (P1, observed anyway)
- Children play back to back: first `Series.Sequence` 0…9; second with `offset=2` starts at 10+2 = 12 and lasts its
  10 frames (12…21); local frames restart at 0. *(row 6 shows index×100 + local)*

## TIME-04 `<Loop>` (P1, observed anyway)
- `durationInFrames=7`: local frame = f mod 7 for the whole composition. *(row 7)*

## Acceptance criteria (for our engine)
- AC-TIME-1: decoding `FxTiming` rendered by our engine gives a table **identical** to `reference/4.0.540` for all 13 rows × 45 frames.
- AC-TIME-2: unit tests reproduce rules 1–4 for random `from`/`durationInFrames` combinations, including negative and fractional `from`.
- AC-TIME-3: same for `useVideoConfig()` inside nested Sequences (duration = innermost Sequence's duration; open question
  for nested-with-infinite-duration: to probe in EXP-TIME-02).

## EXP-TIME-02 (M3): Loop, Series overlap, Sequence trim/rate/size/freeze, premount
Evidence: fixture `FxTiming2` (`fixtures/Timing2.tsx`, 320×240, 30 fps, 45 frames). Instead of barcodes it uses the
`Probe` side channel (`fixtures/Probe.tsx`): each mounted probe logs absolute frame, local frame, `useVideoConfig()`
duration/width/height; collected through `renderFrames({ onBrowserLog })` into
`reference/4.0.540/manifest-m3.json → experiments.timing2.probes`.

| Label | Setup | Observed |
|---|---|---|
| loop7x2 | `Loop durationInFrames=7 times=2` | mounted 0…13 only; local = f mod 7; `durationInFrames` inside = 7 |
| loopIter | `Loop.useLoop()` in `Loop durationInFrames=7` | iteration = floor(f / 7) (0…6 over 45 frames) |
| serA / serB | Series A 10 f, B 10 f `offset=-3` | A 0…9; **B 7…16** (starts 3 frames early, overlaps A on 7…9), local restarts at 0 |
| seqTrim | `Sequence from=10 dur=10 trimBefore=5` | mounted 10…19 (duration counts from mount), local = f − 10 + 5 (5…14) |
| seqRate2 | `Sequence from=10 dur=20 playbackRate=2` | mounted 10…19 (occupies 20 / 2 frames), local = (f − 10) × 2 |
| seqSize | `Sequence width=200 height=100` | `useVideoConfig()` inside reports 200×100; duration 45 (comp) |
| premount | `Sequence from=30 premountFor=10` | mounted 30…44 only: **premounting has no effect during rendering** (matches docs) |
| nestInf | `Sequence from=5 dur=20` › `Sequence from=2` (no duration) | mounted 7…24 (clipped by parent); `durationInFrames` inside = **18** = parent's remaining frames (20 − 2) |
| freezeAbs | `Freeze frame=3` inside `Sequence from=20 dur=10` | local 3 on 20…29; mounted only in the Sequence window |
| seqFreezeProp | `Sequence from=10 dur=10 freeze=4` | local 4 on 10…19 |

Additional rules derived:
5. Child local frame = (f − from_abs) × playbackRate + trimBefore; occupied length = durationInFrames / playbackRate.
6. `useVideoConfig().durationInFrames` = the innermost *finite* window, clipped by ancestors (nestInf: 18).
7. `useVideoConfig()` width/height come from the nearest Sequence that sets them.
8. Series offset shifts the item and every later item; negative offsets overlap.
9. (M6, from the same data) inside a Sequence with `trimBefore`, `durationInFrames` = window + trimBefore (seqTrim: 10 + 5 = 15),
   so the local frame always stays below it.
10. (M6, from the same data) inside a Loop, `durationInFrames` = the pass length, cut by what is left of the parent in the
   last pass (loopIter on frames 42–44 of 45: 3).

AC-TIME-4: our engine reproduces every probe table in `experiments.timing2` exactly.

## Still open
Sequence `layout` default box geometry (pixel check), `loop` prop on Sequence, nested playbackRate multiplication,
Loop with `playbackRate`, `hidden`, crop props (not used by our app; P2).
