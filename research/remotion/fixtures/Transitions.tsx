import React from "react";
import { AbsoluteFill } from "remotion";
import { TransitionSeries, linearTiming, springTiming, useTransitionProgress } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import { flip } from "@remotion/transitions/flip";
import { clockWipe } from "@remotion/transitions/clock-wipe";
import { Probe, ProbeRoot } from "./Probe";

// FX-TRAN-01 (EXP-TRAN-01). Five scenes joined by transitions; probes record which scenes are mounted at each
// composition frame, their local frame, and useTransitionProgress() inside the scene. Pixel frames are kept as
// visual references for each presentation.
//   A 30f --fade linear 10--> B 30f --slide(from-left) linear 10--> C 30f --wipe(from-top-left) spring(damping 200)--> D 30f
//   --flip linear 12--> E 30f --clockWipe linear 15--> F 20f
const FX = "FxTransitions";
const COLORS = ["#e63946", "#2a9d8f", "#457b9d", "#e9c46a", "#9b5de5", "#f15bb5"];

const Scene: React.FC<{ name: string; i: number }> = ({ name, i }) => {
  const p = useTransitionProgress();
  return (
    <AbsoluteFill style={{ background: COLORS[i], alignItems: "center", justifyContent: "center" }}>
      <Probe fx={FX} label={`scene${name}`} extra={`${p.entering.toFixed(4)},${p.exiting.toFixed(4)},${p.isInTransitionSeries}`} />
      <div style={{ fontSize: 120, fontWeight: 800, color: "white", fontFamily: "Arial" }}>{name}</div>
      <div style={{ position: "absolute", left: 20, top: 20, width: 80, height: 80, background: "white" }} />
    </AbsoluteFill>
  );
};

export const SPRING_TIMING = springTiming({ config: { damping: 200 } });
export const TRANSITIONS_TOTAL =
  30 * 5 + 20 - 10 - 10 - SPRING_TIMING.getDurationInFrames({ fps: 30 }) - 12 - 15;

export const TransitionsFixture: React.FC = () => (
  <ProbeRoot bg="#000000">
    <Probe fx={FX} label="root" />
    <TransitionSeries>
      <TransitionSeries.Sequence durationInFrames={30}><Scene name="A" i={0} /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 10 })} />
      <TransitionSeries.Sequence durationInFrames={30}><Scene name="B" i={1} /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={slide({ direction: "from-left" })} timing={linearTiming({ durationInFrames: 10 })} />
      <TransitionSeries.Sequence durationInFrames={30}><Scene name="C" i={2} /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={wipe({ direction: "from-top-left" })} timing={SPRING_TIMING} />
      <TransitionSeries.Sequence durationInFrames={30}><Scene name="D" i={3} /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={flip()} timing={linearTiming({ durationInFrames: 12 })} />
      <TransitionSeries.Sequence durationInFrames={30}><Scene name="E" i={4} /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={clockWipe({ width: 640, height: 360 })} timing={linearTiming({ durationInFrames: 15 })} />
      <TransitionSeries.Sequence durationInFrames={20}><Scene name="F" i={5} /></TransitionSeries.Sequence>
    </TransitionSeries>
  </ProbeRoot>
);
