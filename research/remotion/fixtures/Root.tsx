import React from "react";
import { AbsoluteFill, Composition, useCurrentFrame, useVideoConfig } from "remotion";
import { TimingFixture } from "./Timing";
import { VisualFixture } from "./Visual";
import { MediaFixture } from "./Media";
import { ThreeFixture } from "./Three";
import { FrameCode } from "./FrameCode";

// Fixture registry for the black-box study. The same files are meant to run on our own engine later
// (through its compatibility layer), so they use only the public API.

type MetaProps = { seconds: number; w: number; h: number };
const MetaFixture: React.FC<MetaProps> = () => {
  const { width, height, durationInFrames, fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: "#808080" }}>
      <FrameCode row={0} value={useCurrentFrame()} />
      <FrameCode row={1} value={width} />
      <FrameCode row={2} value={height} />
      <FrameCode row={3} value={durationInFrames} />
      <FrameCode row={4} value={fps} />
    </AbsoluteFill>
  );
};

export const FixtureRoot: React.FC = () => (
  <>
    <Composition id="FxTiming" component={TimingFixture} durationInFrames={45} fps={30} width={640} height={480} />
    <Composition id="FxVisual" component={VisualFixture} durationInFrames={60} fps={30} width={1280} height={720} />
    <Composition id="FxMedia" component={MediaFixture} durationInFrames={50} fps={30} width={1280} height={800} />
    <Composition id="FxThree" component={ThreeFixture} durationInFrames={30} fps={30} width={960} height={540} />
    <Composition
      id="FxMeta"
      component={MetaFixture}
      durationInFrames={10}
      fps={30}
      width={320}
      height={240}
      defaultProps={{ seconds: 2, w: 640, h: 360 } as MetaProps}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.round(props.seconds * 24), width: props.w, height: props.h, fps: 24 })}
    />
  </>
);
