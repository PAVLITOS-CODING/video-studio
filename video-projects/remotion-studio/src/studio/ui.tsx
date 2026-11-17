import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneProps } from "./types";

export const useLayout = () => {
  const { width, height, fps } = useVideoConfig();
  const u = Math.min(width, height) / 1080; // 1 "unit" = 1px on a 1080 short side
  return { u, portrait: height > width, width, height, fps };
};

/**
 * The one motion curve of the whole studio: a critically damped spring (no bounce, starts and ends gently).
 * Everything that appears uses it, so all animation has the same smooth feel. 34 frames = about 1.1 s.
 */
export const useSpring = (delay = 0, durationInFrames = 34) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping: 200 }, durationInFrames });
};

/** Seconds of overlap while one scene dissolves into the next (in frames). Used by StudioVideo. */
export const SCENE_OVERLAP = 18;

/** Something that glides in: it fades, moves a short distance and sharpens, all on the same curve. */
export const Rise: React.FC<{
  delay?: number;
  dy?: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ delay = 0, dy = 36, children, style }) => {
  const { u } = useLayout();
  const p = useSpring(delay);
  return (
    <div style={{ opacity: p, transform: `translateY(${(1 - p) * dy * u}px)`, filter: p < 0.999 ? `blur(${(1 - p) * 8 * u}px)` : undefined, ...style }}>
      {children}
    </div>
  );
};

/** Frame (local to the scene) at which item i of n should appear, spread across the narration. */
export const revealAt = (s: SceneProps, i: number, n: number): number => {
  const span = s.voiceFrames > 0 ? s.voiceFrames : Math.max(30, s.durationFrames - s.leadFrames - 30);
  return Math.round(s.leadFrames + 6 + (span * 0.72 * i) / Math.max(1, n));
};

export const pad = (u: number, portrait: boolean) => (portrait ? 72 : 140) * u;
