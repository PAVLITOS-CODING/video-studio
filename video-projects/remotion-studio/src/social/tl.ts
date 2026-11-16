import raw from "./timeline.json";

export type Word = { w: string; s: number; e: number };
export type Cap = { w: string; s: number };
export type Line = { t: number; d: number; end: number; text: string; words: Word[]; caps: Cap[] };

export const TL = raw as unknown as {
  fps: number;
  total: number;
  frames: number;
  beats: number[];
  downbeats: number[];
  scenes: Record<string, { start: number; end: number }>;
  lines: Record<string, Line>;
  events: Record<string, number | number[]>;
};

/** Scalar event times (seconds, video time). */
export const E = TL.events as unknown as Record<string, number>;
export const AD_POPS = TL.events.adPops as number[];
export const SC = TL.scenes;
export const LINES = TL.lines;
export const BEATS = TL.beats;
