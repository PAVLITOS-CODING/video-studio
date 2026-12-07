import React from "react";
import { AbsoluteFill, Freeze, Loop, Sequence, Series, useCurrentFrame, useVideoConfig } from "remotion";
import { FrameCode } from "./FrameCode";

// FX-TIME-01. Every row prints a frame number as seen from a different timing context.
// Row map (documented in research/remotion/specs/timing.md):
//  0 root frame | 1 Sequence from=10 dur=20 | 2 nested Sequence from=5 dur=10 inside row 1
//  3 Sequence from=-5 dur=20 | 4 Freeze frame=7 inside Sequence from=10 dur=20
//  5 Sequence from=30 (no duration) | 6 Series (10 + 10 frames, offset 2): index*100 + local
//  7 Loop durationInFrames=7 | 8 useVideoConfig().durationInFrames inside Sequence from=10 dur=20
//  9 useVideoConfig().durationInFrames at root | 10 Sequence from=12.5 (fractional) dur=10
//  11 Freeze frame=7 active={false} inside Sequence from=10 dur=20
//  12 Sequence from=12.5 dur=10, prints useCurrentFrame()*2 (reveals fractional local frames)

const Cur: React.FC<{ row: number; add?: number }> = ({ row, add = 0 }) => <FrameCode row={row} value={useCurrentFrame() + add} />;
const Cur2: React.FC<{ row: number }> = ({ row }) => <FrameCode row={row} value={useCurrentFrame() * 2} />;
const Dur: React.FC<{ row: number }> = ({ row }) => <FrameCode row={row} value={useVideoConfig().durationInFrames} />;

export const TimingFixture: React.FC = () => (
  <AbsoluteFill style={{ background: "#808080" }}>
    <Cur row={0} />
    <Sequence from={10} durationInFrames={20} layout="none">
      <Cur row={1} />
      <Sequence from={5} durationInFrames={10} layout="none">
        <Cur row={2} />
      </Sequence>
    </Sequence>
    <Sequence from={-5} durationInFrames={20} layout="none">
      <Cur row={3} />
    </Sequence>
    <Sequence from={10} durationInFrames={20} layout="none">
      <Freeze frame={7}>
        <Cur row={4} />
      </Freeze>
    </Sequence>
    <Sequence from={30} layout="none">
      <Cur row={5} />
    </Sequence>
    <Series>
      <Series.Sequence durationInFrames={10} layout="none">
        <Cur row={6} add={0} />
      </Series.Sequence>
      <Series.Sequence durationInFrames={10} offset={2} layout="none">
        <Cur row={6} add={100} />
      </Series.Sequence>
    </Series>
    <Loop durationInFrames={7} layout="none">
      <Cur row={7} />
    </Loop>
    <Sequence from={10} durationInFrames={20} layout="none">
      <Dur row={8} />
    </Sequence>
    <Dur row={9} />
    <Sequence from={12.5} durationInFrames={10} layout="none">
      <Cur row={10} />
    </Sequence>
    <Sequence from={10} durationInFrames={20} layout="none">
      <Freeze frame={7} active={false}>
        <Cur row={11} />
      </Freeze>
    </Sequence>
    <Sequence from={12.5} durationInFrames={10} layout="none">
      <Cur2 row={12} />
    </Sequence>
  </AbsoluteFill>
);
