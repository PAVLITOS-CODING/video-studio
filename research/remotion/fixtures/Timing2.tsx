import React from "react";
import { Freeze, Loop, Sequence, Series } from "remotion";
import { Probe, ProbeRoot } from "./Probe";

// FX-TIME-02 (EXP-TIME-02). Probe labels → what they test:
//  loop7x2            Loop durationInFrames=7 times=2 (mounted range, local frame)
//  loopIter           Loop.useLoop() iteration inside Loop durationInFrames=7
//  serA / serB        Series: A 10 frames, B 10 frames with offset -3 (overlap)
//  seqTrim            Sequence from=10 durationInFrames=10 trimBefore=5
//  seqRate2           Sequence from=10 durationInFrames=20 playbackRate=2
//  seqSize            Sequence from=0 width=200 height=100 (useVideoConfig width/height)
//  premount           Sequence from=30 premountFor=10 (premount during rendering?)
//  nestInf            Sequence from=5 dur=20 > Sequence from=2 (no duration): durationInFrames seen inside
//  freezeAbs          Freeze frame=3 inside Sequence from=20 dur=10 (frame ignores surrounding Sequences?)
//  seqFreezeProp      Sequence from=10 dur=10 freeze=4 (prop form)
const FX = "FxTiming2";

const LoopIter: React.FC = () => {
  const info = Loop.useLoop();
  return <Probe fx={FX} label="loopIter" extra={info ? info.iteration : "null"} />;
};

export const Timing2Fixture: React.FC = () => (
  <ProbeRoot>
    <Probe fx={FX} label="root" />
    <Loop durationInFrames={7} times={2} layout="none">
      <Probe fx={FX} label="loop7x2" />
    </Loop>
    <Loop durationInFrames={7} layout="none">
      <LoopIter />
    </Loop>
    <Series>
      <Series.Sequence durationInFrames={10} layout="none">
        <Probe fx={FX} label="serA" />
      </Series.Sequence>
      <Series.Sequence durationInFrames={10} offset={-3} layout="none">
        <Probe fx={FX} label="serB" />
      </Series.Sequence>
    </Series>
    <Sequence from={10} durationInFrames={10} trimBefore={5} layout="none">
      <Probe fx={FX} label="seqTrim" />
    </Sequence>
    <Sequence from={10} durationInFrames={20} playbackRate={2} layout="none">
      <Probe fx={FX} label="seqRate2" />
    </Sequence>
    <Sequence width={200} height={100} layout="none">
      <Probe fx={FX} label="seqSize" />
    </Sequence>
    <Sequence from={30} premountFor={10} layout="none">
      <Probe fx={FX} label="premount" />
    </Sequence>
    <Sequence from={5} durationInFrames={20} layout="none">
      <Sequence from={2} layout="none">
        <Probe fx={FX} label="nestInf" />
      </Sequence>
    </Sequence>
    <Sequence from={20} durationInFrames={10} layout="none">
      <Freeze frame={3}>
        <Probe fx={FX} label="freezeAbs" />
      </Freeze>
    </Sequence>
    <Sequence from={10} durationInFrames={10} freeze={4} layout="none">
      <Probe fx={FX} label="seqFreezeProp" />
    </Sequence>
  </ProbeRoot>
);
