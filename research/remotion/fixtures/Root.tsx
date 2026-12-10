import React from "react";
import { AbsoluteFill, Composition, useCurrentFrame, useVideoConfig } from "remotion";
import { TimingFixture } from "./Timing";
import { VisualFixture } from "./Visual";
import { MediaFixture } from "./Media";
import { ThreeFixture } from "./Three";
import { FrameCode } from "./FrameCode";
import { Timing2Fixture } from "./Timing2";
import { TransitionsFixture, TRANSITIONS_TOTAL } from "./Transitions";
import { AlphaFixture, AudioFixture, Media2Fixture } from "./AudioAlpha";
import { DelayTimeout, FailDelay, FailImg, FailThrow } from "./Fail";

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
    {/* M3 fixtures */}
    <Composition id="FxTiming2" component={Timing2Fixture} durationInFrames={45} fps={30} width={320} height={240} />
    <Composition id="FxTransitions" component={TransitionsFixture} durationInFrames={TRANSITIONS_TOTAL} fps={30} width={640} height={360} />
    <Composition id="FxAudio" component={AudioFixture} durationInFrames={90} fps={30} width={320} height={180} />
    <Composition id="FxAlpha" component={AlphaFixture} durationInFrames={10} fps={30} width={320} height={180} />
    <Composition id="FxMedia2" component={Media2Fixture} durationInFrames={50} fps={30} width={1280} height={800} />
    <Composition id="FailDelay" component={FailDelay} durationInFrames={10} fps={30} width={160} height={90} />
    <Composition id="FailThrow" component={FailThrow} durationInFrames={10} fps={30} width={160} height={90} />
    <Composition id="FailImg" component={FailImg} durationInFrames={10} fps={30} width={160} height={90} />
    <Composition id="DelayTimeout" component={DelayTimeout} durationInFrames={10} fps={30} width={160} height={90} defaultProps={{ where: "state" as const, timeout: 3000 }} />
  </>
);
