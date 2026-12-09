// plan.json: the motion video's state list on the beat grid (see studio/MOTION.md, "Plan").
// validatePlan() returns exact, fixable messages (they are sent back to Claude as they are).
// placePlan() turns beats into seconds using the measured song (work/beats.json): the timeline the page and the mix use.

export const MOTION_FORMATS = { "1:1": [1440, 1440], "16:9": [1920, 1080], "9:16": [1080, 1920] };
export const ACTIONS = {
  hover: "none", press: "none", click: "click", release: "tick", drag: "drag", drop: "tick", scrub: "tick", flip: "toggle",
  type: "type", key: "key", enter: "key", morph: "swish", swap: "none", open: "swish", close: "swish", spin: "none",
  draw: "none", play: "click", pause: "click", toast: "pop", success: "success", zoom: "none",
};
export const SOUNDS = ["click", "tick", "key", "type", "toggle", "pop", "swish", "whoosh", "success", "drag", "none"];
const PLAN_KEYS = ["title", "format", "bars", "beatsPerBar", "bpm", "palette", "states", "notes", "loop", "abstracted"];
const STATE_KEYS = ["id", "component", "beat", "beats", "content", "camera", "actions", "notes"];
const ACTION_KEYS = ["at", "do", "sound", "name", "notes"];
const HEX = /^#[0-9a-fA-F]{6}$/;
const near = (a, b) => Math.abs(a - b) < 1e-6;
const isMult = (x, step) => near(Math.round(x / step) * step, x);

/** Checks a plan. Returns { errors, warnings, plan } where plan has defaults filled in (sounds, loop, beatsPerBar). */
export function validatePlan(raw, { minStates = 3, maxStates = 24 } = {}) {
  const errors = [];
  const warnings = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { errors: ["plan.json must be one JSON object."], warnings, plan: null };
  for (const k of Object.keys(raw)) if (!PLAN_KEYS.includes(k)) errors.push(`Unknown top-level key "${k}". Allowed: ${PLAN_KEYS.join(", ")}.`);
  const plan = structuredClone(raw);
  plan.format ??= "1:1";
  plan.beatsPerBar ??= 4;
  plan.loop ??= true;
  if (!MOTION_FORMATS[plan.format]) errors.push(`"format" is "${plan.format}"; use one of ${Object.keys(MOTION_FORMATS).join(", ")}.`);
  if (!Number.isInteger(plan.beatsPerBar) || plan.beatsPerBar < 2 || plan.beatsPerBar > 8) errors.push(`"beatsPerBar" must be a whole number from 2 to 8 (usually 4).`);
  if (!Number.isInteger(plan.bars) || plan.bars < 1 || plan.bars > 32) errors.push(`"bars" must be a whole number from 1 to 32 (the default example is 7).`);
  if (typeof plan.title !== "string" || !plan.title.trim()) errors.push(`"title" is missing (a short name for the video).`);

  const pal = plan.palette;
  if (!pal || typeof pal !== "object") errors.push(`"palette" is missing: { "canvas", "ink", "paper", "muted", "accent" } as #rrggbb (accent may be null).`);
  else {
    for (const k of ["canvas", "ink", "paper", "muted"]) if (!HEX.test(pal[k] ?? "")) errors.push(`palette.${k} must be a #rrggbb colour, got ${JSON.stringify(pal[k])}.`);
    if (pal.accent != null && !HEX.test(pal.accent)) errors.push(`palette.accent must be #rrggbb or null, got ${JSON.stringify(pal.accent)}.`);
    for (const k of Object.keys(pal)) if (!["canvas", "ink", "paper", "muted", "accent"].includes(k)) errors.push(`palette.${k} is not allowed (one accent colour at most: canvas, ink, paper, muted, accent).`);
  }

  const states = Array.isArray(plan.states) ? plan.states : [];
  if (!Array.isArray(plan.states)) errors.push(`"states" must be an array of states.`);
  else if (states.length < minStates || states.length > maxStates) errors.push(`There are ${states.length} states; use ${minStates} to ${maxStates} (8 to 12 is the target).`);
  else if (states.length < 8 || states.length > 12) warnings.push(`${states.length} states; the guide aims for 8 to 12.`);

  const total = (plan.bars ?? 0) * (plan.beatsPerBar ?? 4);
  const ids = new Set();
  let expect = 0;
  const hits = new Set();
  states.forEach((s, i) => {
    const w = `states[${i}]${s?.id ? ` ("${s.id}")` : ""}`;
    if (!s || typeof s !== "object") return errors.push(`${w} must be an object.`);
    for (const k of Object.keys(s)) if (!STATE_KEYS.includes(k)) errors.push(`${w}: unknown key "${k}". Allowed: ${STATE_KEYS.join(", ")}.`);
    if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(s.id ?? "")) errors.push(`${w}: "id" must be short lowercase letters, digits and dashes.`);
    else if (ids.has(s.id)) errors.push(`${w}: id "${s.id}" is used twice; ids must be unique (e.g. "button-end" for the last state).`);
    ids.add(s.id);
    if (typeof s.component !== "string" || !s.component.trim()) errors.push(`${w}: "component" is missing (button, loader, toggle, tabs, chart, ...).`);
    if (typeof s.content !== "string" || !s.content.trim()) errors.push(`${w}: "content" is missing (the copy or icon it shows).`);
    if (typeof s.beat !== "number" || !near(s.beat, expect)) errors.push(`${w}: "beat" must be ${expect} (the previous state ends there; states follow each other with no gaps).`);
    if (typeof s.beats !== "number" || s.beats < 1 || !isMult(s.beats, 0.5)) errors.push(`${w}: "beats" must be at least 1, in steps of 0.5.`);
    if (s.camera != null && !(typeof s.camera === "number" && s.camera >= 0.5 && s.camera <= 4)) errors.push(`${w}: "camera" must be a zoom from 0.5 to 4.`);
    const start = typeof s.beat === "number" ? s.beat : expect;
    expect = start + (typeof s.beats === "number" ? s.beats : 1);
    if (!Array.isArray(s.actions) || !s.actions.length) return errors.push(`${w}: "actions" must list at least one action (the cursor drives every change).`);
    const names = new Set();
    s.actions.forEach((a, j) => {
      const aw = `${w}.actions[${j}]`;
      if (!a || typeof a !== "object") return errors.push(`${aw} must be an object.`);
      for (const k of Object.keys(a)) if (!ACTION_KEYS.includes(k)) errors.push(`${aw}: unknown key "${k}". Allowed: ${ACTION_KEYS.join(", ")}.`);
      if (!(a.do in ACTIONS)) errors.push(`${aw}: "do" is ${JSON.stringify(a.do)}; use one of ${Object.keys(ACTIONS).join(", ")}.`);
      if (typeof a.at !== "number" || a.at < 0 || a.at >= (s.beats ?? 1) || !isMult(a.at, 0.25)) errors.push(`${aw}: "at" must be from 0 to less than ${s.beats} (the state's beats), in steps of 0.25.`);
      if (a.sound != null && !SOUNDS.includes(a.sound)) errors.push(`${aw}: "sound" is ${JSON.stringify(a.sound)}; use one of ${SOUNDS.join(", ")}.`);
      const ref = a.name ?? a.do;
      if (a.name != null && !/^[a-z0-9][a-z0-9-]{0,30}$/.test(a.name)) errors.push(`${aw}: "name" must be short lowercase letters, digits and dashes.`);
      if (names.has(ref)) errors.push(`${aw}: two actions in "${s.id}" are called "${ref}"; give one a "name".`);
      names.add(ref);
      a.sound ??= ACTIONS[a.do] ?? "none";
      if (typeof a.at === "number") {
        const g = start + a.at;
        if (isMult(g, 1)) hits.add(Math.round(g));
      }
    });
    s.actions.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  });

  if (states.length && Number.isInteger(plan.bars)) {
    if (!near(expect, total)) errors.push(`The states add up to ${expect} beats but ${plan.bars} bars x ${plan.beatsPerBar} = ${total} beats. Make the last state end on beat ${total}.`);
    const empty = [];
    for (let b = 0; b < total; b++) if (!hits.has(b)) empty.push(b);
    if (empty.length) errors.push(`Nothing happens on beat${empty.length > 1 ? "s" : ""} ${empty.join(", ")}: every beat needs an action that lands exactly on it (state.beat + action.at).`);
    const first = states[0];
    const last = states[states.length - 1];
    if (plan.loop && first && last && states.length > 1 && (first.component !== last.component || first.content !== last.content))
      errors.push(`The video loops, so the last state must be the first state again: component "${first.component}" with content "${first.content}" (got "${last.component}" / "${last.content}").`);
  }
  return { errors, warnings, plan: errors.length ? null : plan };
}

/**
 * Places a valid plan on the song's beat grid. beats = work/beats.json ({bpm, beats, downbeat, beat_period}).
 * Returns the timeline (seconds from the start of the video) that the page reads as window.MOTION and the mix uses.
 */
export function placePlan(plan, beats, { fps = 60 } = {}) {
  const [width, height] = MOTION_FORMATS[plan.format];
  const total = plan.bars * plan.beatsPerBar;
  const period = 60 / beats.bpm;
  const start = beats.downbeat ?? beats.beats?.[0] ?? 0;
  // the measured beats after the start, if the song is long enough and steady; otherwise a constant grid
  const idx = (beats.beats ?? []).findIndex((t) => Math.abs(t - start) < period * 0.25);
  let rel = Array.from({ length: total + 1 }, (_, i) => i * period);
  if (idx >= 0 && idx + total < beats.beats.length) {
    const m = beats.beats.slice(idx, idx + total + 1).map((t) => t - beats.beats[idx]);
    if (m.every((t, i) => Math.abs(t - i * period) < period * 0.08)) rel = m;
  }
  rel = rel.map((t) => Math.round(t * 1e5) / 1e5);
  const at = (b) => {
    const i = Math.floor(b);
    return i >= total ? rel[total] : rel[i] + (rel[i + 1] - rel[i]) * (b - i);
  };
  const duration = rel[total];
  const states = plan.states.map((s) => ({ ...s, t0: at(s.beat), t1: at(s.beat + s.beats) }));
  const actions = [];
  for (const s of plan.states)
    for (const a of s.actions) actions.push({ ref: `${s.id}.${a.name ?? a.do}`, state: s.id, do: a.do, name: a.name ?? null, beat: s.beat + a.at, t: at(s.beat + a.at), sound: a.sound ?? ACTIONS[a.do] ?? "none" });
  return {
    title: plan.title,
    format: plan.format,
    width,
    height,
    fps,
    bpm: beats.bpm,
    period,
    beatsPerBar: plan.beatsPerBar,
    bars: plan.bars,
    musicStart: start,
    duration,
    frames: Math.round(duration * fps),
    beats: rel,
    loop: plan.loop !== false,
    palette: plan.palette,
    states,
    actions,
  };
}

/** One frame time per beat (for the beat stills), slightly after the beat so the change is visible. */
export function beatFrameTimes(timeline, after = 0.12) {
  return timeline.beats.slice(0, -1).map((t, i) => ({ beat: i, t: Math.min(timeline.duration - 1 / timeline.fps, t + Math.min(after, timeline.period * 0.4)) }));
}
