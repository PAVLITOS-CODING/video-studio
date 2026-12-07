import React, { createContext, useContext } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

// Side channel for timing experiments: every mounted <Probe> writes one console line per render,
//   PROBE|<fixture>|<label>|<absolute frame>|<local frame>|<durationInFrames>|<width>|<height>|<extra>
// The harness collects them through the renderer's onBrowserLog callback and de-duplicates.
export const AbsFrame = createContext(-1);

export const Probe: React.FC<{ fx: string; label: string; extra?: string | number | null }> = ({ fx, label, extra }) => {
  const local = useCurrentFrame();
  const abs = useContext(AbsFrame);
  const c = useVideoConfig();
  console.log(`PROBE|${fx}|${label}|${abs}|${local}|${c.durationInFrames}|${c.width}|${c.height}|${extra ?? ""}`);
  return null;
};

/** Wraps a fixture so probes know the absolute (composition) frame. */
export const ProbeRoot: React.FC<{ children: React.ReactNode; bg?: string }> = ({ children, bg = "#808080" }) => (
  <AbsFrame.Provider value={useCurrentFrame()}>
    <AbsoluteFill style={{ background: bg }}>{children}</AbsoluteFill>
  </AbsFrame.Provider>
);
