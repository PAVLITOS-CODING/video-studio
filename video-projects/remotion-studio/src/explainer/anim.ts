import { Easing, interpolate } from "remotion";

/** Calm ease-out used for every entrance (BRAND_GUIDE: smooth, no bounce). */
export const OUT = Easing.bezier(0.16, 1, 0.3, 1);

export const ease = (
  frame: number,
  from: number,
  to: number,
  a = 0,
  b = 1,
): number =>
  interpolate(frame, [from, to], [a, b], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: OUT,
  });

export const lin = (
  frame: number,
  from: number,
  to: number,
  a = 0,
  b = 1,
): number =>
  interpolate(frame, [from, to], [a, b], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

/** 1 between `a` and `b`, easing in at `a` and out at `b`. */
export const between = (frame: number, a: number, b: number, d = 14): number =>
  ease(frame, a, a + d) * (1 - ease(frame, b, b + d));
