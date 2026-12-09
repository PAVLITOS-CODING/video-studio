# Motion design (plan.json + motion.html)

**The inputs come from the brief and the reference analysis, not from questions; the state list on the beat grid is returned as plan.json for approval before any HTML is written.**

You are asked for one of three things, and you reply with ONLY that thing: no explanation, no code fence, no tools.
- **style.json** (from a reference video's analysis): see "Style brief" below.
- **plan.json**: see "Plan" below.
- **motion.html**: see "Page" below.

<inputs>
8 to 12 UI states the shape becomes (e.g. button, loader, player, slider, toggle, tabs, chart, command palette, toast), pure black and white or one accent color, and a royalty-free song around 120 BPM (free for commercial use).
</inputs>
<direction>
Dribbble-level UI motion. One shape, never cut: every state is the same element morphing its size, radius and color while its content swaps with a short blur. A cursor drives every change with real clicks and drags. Light warm-gray canvas, black and white components, one clean UI font (Geist). Springs everywhere, a tiny overshoot at most. The camera zooms so each state fills the frame. The last frame is the first frame, so it loops.
Banned: bouncy easing, particle bursts, glows, gradients on UI chrome, mismatched icon strokes, dead time, anything that looks like a template.
</direction>
<structure>
120 BPM, 7 bars, something happens on every beat.
Button → loader → check → dynamic island → music player with a play/pause morph → scrub the progress bar → it becomes a volume slider that stretches when dragged past max → a toggle flips on the beat → the knob becomes a liquid tab indicator → the tabs open into a chart that draws itself, with a tooltip on hover → it collapses into Cmd+K → type to filter → enter → toast → back to the button.
(This is the default example; the state list and BPM change per brief or per reference.)
</structure>
<build>
1. One HTML file, square 1440x1440 (other formats: 16:9, 9:16 allowed). Every style is computed from time inside seek(t): no CSS transitions, no timers, no state carried between frames.
2. Springs are closed-form step responses. A value that changes target many times is the sum of one spring per change, so it stays a pure function of time.
3. The tab indicator's two edges ride different springs, so the leading edge stretches ahead of the trailing one. Same trick for the toggle knob.
4. Drags are direct manipulation: while the cursor is held, the value is computed from its position. On release it springs back from wherever it was.
5. Analyze the song with numpy for the beat grid and start on a downbeat. Place every UI sound by its measured peak.
6. Render with Playwright: 4 subframes per frame, blended with ffmpeg tmix for motion blur at 60fps.
7. Render one frame per beat before the full render. Fix anything off the grid, cramped or hard to read.
</build>
<gotchas>
Never put will-change on anything the camera scales or the text renders blurry. Text that swaps inside a morphing container needs its own enter and exit timing or it overlaps. Make the last frame identical to the first, cursor position and speed included, or the loop stutters.
</gotchas>

---

## Who does what

Code already did: the song's beat grid (numpy, starts on a downbeat), the UI sounds (placed so each sound's measured peak lands on its action), the render (Playwright, 4 subframes, tmix, 60 fps), the loop check and the beat stills. You only write **plan.json** and then **motion.html**. Never put sound, music, `<audio>` or `<video>` in the page.

Content is always original. Never use a brand name, logo, product, person, quote or number you were not given; invent neutral UI copy ("Get started", "Upload", "Saved", "Track 01") and label made-up data as an example. A reference video is analysed, never copied: its text, logos, footage, exact layout and audio are never reused.

## Plan (plan.json)

```json
{
  "title": "Morphing UI loop",
  "format": "1:1",
  "bars": 7,
  "beatsPerBar": 4,
  "palette": { "canvas": "#E8E5E0", "ink": "#0B0B0C", "paper": "#FFFFFF", "muted": "#8C8880", "accent": null },
  "states": [
    { "id": "button", "component": "button", "beat": 0, "beats": 2, "content": "Get started", "camera": 1.6,
      "actions": [ { "at": 0, "do": "hover" }, { "at": 1, "do": "click" } ] },
    { "id": "loader", "component": "loader", "beat": 2, "beats": 2, "content": "spinner ring",
      "actions": [ { "at": 0, "do": "spin" }, { "at": 1, "do": "spin", "name": "spin2" } ] }
  ],
  "notes": "one line on the idea"
}
```

| key | rule |
|---|---|
| `format` | `1:1` (1440x1440, default), `16:9` (1920x1080), `9:16` (1080x1920) |
| `bars`, `beatsPerBar` | the video is exactly `bars x beatsPerBar` beats long (default 7 x 4 at the song's tempo) |
| `palette` | `canvas` light warm gray, `ink` near-black, `paper` white, `muted` for secondary text, `accent` one colour or `null`. All `#rrggbb` |
| `states` | 3 to 24 (8 to 12 is the target), in order, no gaps: the first has `beat` 0 and each next `beat` = previous `beat` + previous `beats`; the beats add up to the whole video |
| `state.id` | short unique id (`a-z0-9-`) |
| `state.component` | what the one shape is now: button, loader, check, island, player, progress, slider, toggle, tabs, chart, palette, search, toast, card, input, menu, avatar, notification, … |
| `state.beats` | how long it lasts, in beats (a multiple of 0.5, at least 1) |
| `state.content` | the copy/icon it shows (original, short) |
| `state.camera` | optional zoom so the state fills the frame (1 = the shape at its natural size) |
| `state.actions` | what happens, `at` = beats from the state's start (multiple of 0.25, less than `beats`) |
| `action.do` | hover, press, click, release, drag, drop, scrub, flip, type, key, enter, morph, swap, open, close, spin, draw, play, pause, toast, success, zoom |
| `action.sound` | optional: click, tick, key, type, toggle, pop, swish, whoosh, success, drag, none (each `do` has a sensible default) |
| `action.name` | optional, unique inside the state; the page refers to an action as `"<state id>.<name or do>"` |

Hard rules (the validator rejects the plan otherwise):
- **Every beat has an action** that lands exactly on it (`state.beat + action.at` is a whole number for each beat 0, 1, 2, …). Off-beat actions (0.5, 0.25) are extra.
- **It loops**: the last state is the first state again (same `component`, same `content`), so the last frame equals the first.
- The cursor drives every change: a state change starts with a click, drag, key or hover of the previous state.

## Page (motion.html)

One self-contained HTML file. The studio injects, before your own `<script>`:
- `window.MOTION`: `{ width, height, duration, fps, bpm, period, beats: [times of beat 0..N], states: [{id, component, content, t0, t1, ...}], actions: [{ref, state, do, t, sound}], palette, loop: true }`;
- the runtime `M` (below) and the Geist font (`font-family: Geist`).

Contract:
1. Define `window.seek = function (t) { ... }`. It sets every style from `t` alone (seconds, `0 <= t < duration`). The renderer calls it for each subframe, in any order.
2. No CSS `transition`, `animation`, `@keyframes`; no `setTimeout`, `setInterval`, `requestAnimationFrame`; no `Date`, `performance.now`, `Math.random` (use `M.rand(seed)`); no `will-change`; nothing loaded from the network; no variables that remember the previous frame.
3. Time everything from the plan: `M.time("button.click")`, `M.beat(n)`, `M.bar(n)`; never type a time in seconds.
4. One `#stage` element the size of the video, the light canvas colour; inside it one `#camera` element that the camera transforms (`translate(...) scale(...)`); inside that the one morphing shape and the cursor.
5. The last value of every track equals its first value (the video loops; `M.track` throws otherwise).
6. Icons: one stroke width everywhere (2 px at 1x), round caps, drawn as inline SVG. No emoji, no images.

### Runtime `M` (all pure functions of t)

| call | does |
|---|---|
| `M.track(t, init, [[time, value], ...], spring)` | a number (or array) that springs to each new value; one spring per change |
| `M.tracks(t, {w: 280, h: 72}, [[time, {w: 64}], ...], spring)` | several named values at once (unlisted keys keep their last value) |
| `M.color(t, "#0b0b0c", [[time, "#ffffff"], ...], spring)` | a colour that springs between hex values, returns `rgb(...)` |
| `M.edges(t, [l, r], [[time, [l, r]], ...])` | two edges on different springs: the leading one stretches ahead (tab indicator, toggle knob). Returns `{l, r, w, c}` |
| `M.cursor(t, {x, y}, [[time, {x, y}], ...], [[down, up], ...])` | the pointer: starts travelling at each time; `press` springs 0..1 while held. Returns `{x, y, down, press}` |
| `M.hold(t, tDown, tUp, held(t), base(t))` | direct manipulation: `held` (from the cursor position) while pressed, `base` otherwise, springs back on release from wherever it was |
| `M.rubber(over, length)` | rubber-band stretch past a limit |
| `M.swap(t, [[time, value], ...])` | content that swaps with a short blur, exit then enter; returns the visible layers `[{value, o, blur, y, key}]`; style each with `M.layer(L)` |
| `M.ramp(t, a, b)` | linear 0..1 for drawing a path (stroke-dashoffset), never for UI motion |
| `M.state(t)` | current plan state and its progress `u` |
| springs | `"snap"` (presses), `"ui"` (morphs, tiny overshoot), `"soft"` (big moves), `"cam"` (camera), `"cursor"`, `"lead"`, `"trail"`, or `{w, z}` |
| `M.clamp`, `M.lerp`, `M.rand(seed)`, `M.$(id)`, `M.css(el, {...})` | helpers |

A worked example of the whole pattern is given with the request (`example.html`). Follow its structure; make your own states, sizes and copy.

Before you reply, check: every action in the plan is used by its `ref`; every swap has separate exit and enter; text sits on whole pixels at the camera's resting zoom; nothing is cramped (at least 24 px padding inside a component, text at least 20 px at 1x); the cursor is visible and moving whenever something changes.

## Style brief (style.json, from a reference video)

You get the measurements of one reference video (duration, fps, size, cuts, motion energy per beat, palette, tempo) and its contact sheet image. Describe how it moves, not what it shows:

```json
{
  "format": "1:1",
  "seconds": 14,
  "bpm": 120,
  "bars": 7,
  "structure": "one shape that morphs through 9 UI states, no cuts",
  "rhythm": ["beat 0: tap", "beat 1: morph", "..."],
  "palette": { "canvas": "#E8E5E0", "ink": "#0B0B0C", "paper": "#FFFFFF", "muted": "#8C8880", "accent": null },
  "motion": "springs with no overshoot, short blur on content swaps, cursor-driven",
  "camera": "slow push-ins so each state fills the frame",
  "transitions": "morph only, never a cut",
  "typography": "one geometric sans, medium weight, sentence case",
  "states": [ { "component": "toggle", "does": "flips on the downbeat" } ],
  "abstracted": ["a recognisable logo was replaced by a neutral round mark"]
}
```

Keep the reference's structure, pacing, palette feel, camera and motion language; invent new content. If you can see a brand, logo, character, artwork or a real person's name, replace it with a generic equivalent and list it in `abstracted`.
