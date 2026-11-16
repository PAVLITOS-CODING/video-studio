import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneProps } from "./types";

export const useLayout = () => {
  const { width, height, fps } = useVideoConfig();
  const u = Math.min(width, height) / 1080; // 1 "unit" = 1px on a 1080 short side
  return { u, portrait: height > width, width, height, fps };
};

export const useSpring = (delay = 0, durationInFrames = 26) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping: 200 }, durationInFrames });
};

export const Rise: React.FC<{
  delay?: number;
  dy?: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ delay = 0, dy = 36, children, style }) => {
  const { u } = useLayout();
  const p = useSpring(delay);
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * dy * u}px)`, ...style }}>{children}</div>;
};

/** Frame (local to the scene) at which item i of n should appear, spread across the narration. */
export const revealAt = (s: SceneProps, i: number, n: number): number => {
  const span = s.voiceFrames > 0 ? s.voiceFrames : Math.max(30, s.durationFrames - s.leadFrames - 30);
  return Math.round(s.leadFrames + 6 + (span * 0.72 * i) / Math.max(1, n));
};

export const pad = (u: number, portrait: boolean) => (portrait ? 72 : 140) * u;
