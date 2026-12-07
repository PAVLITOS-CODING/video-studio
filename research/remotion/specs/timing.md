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

## Not yet probed (EXP-TIME-02, next)
`premountFor` / default premount (`Config.setDefaultPremountInSeconds(2)` is set in our app), `Sequence` `layout` default
(absolute fill) vs `layout="none"` box, `name`/`showInTimeline` (Studio only), Loop `times`, Series negative offset,
`useVideoConfig()` inside Loop/Series.
