import raw from "./timeline.json";

export type Word = { w: string; s: number; e: number };
export type Line = { t: number; d: number; end: number; text: string; words: Word[] };

export const TL = raw as unknown as {
  fps: number;
  total: number;
  frames: number;
  bpm: number;
  beats: number[];
  downbeats: number[];
  scenes: Record<string, { start: number; end: number }>;
  lines: Record<string, Line>;
  events: Record<string, number | number[]>;
};

/** Scalar event times (seconds). */
export const E = TL.events as unknown as Record<string, number>;
export const AD_POPS = TL.events.adPops as number[];
export const SC = TL.scenes;
export const LINES = TL.lines;
export const BEATS = TL.beats;

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Spoken time (seconds) of the nth word starting with `token` in a narration line. */
export const wt = (id: string, token: string, nth = 0, end = false): number => {
  const ln = LINES[id];
  const hits = ln.words.filter((w) => norm(w.w).startsWith(norm(token)));
  const w = hits[nth];
  if (!w) return ln.t + (end ? ln.d : 0);
  return end ? w.e : w.s;
};

/** 1 on a beat, decaying exponentially until the next one. */
export const beatPulse = (t: number, decay = 7): number => {
  let lo = 0;
  let hi = BEATS.length - 1;
  if (t < BEATS[0]) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (BEATS[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return Math.exp(-(t - BEATS[lo]) * decay);
};

/** Index of the beat at or before t. */
export const beatIndex = (t: number): number => {
  let n = -1;
  for (let i = 0; i < BEATS.length && BEATS[i] <= t; i++) n = i;
  return n;
};
