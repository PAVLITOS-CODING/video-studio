import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ease } from "../anim";
import { C, FONT_MONO, FONT_SANS } from "../theme";
import { Backdrop, CaptionLine, Captions, Wordmark } from "../ui";

export const SCENE3_FRAMES = 240;

const lines: CaptionLine[] = [
  { text: "Meet AdsInTxt.", from: 110, to: 170 },
  {
    text: "It puts the ad inside the text — right where it helps.",
    from: 175,
    to: 235,
  },
];

export const Scene3Idea: React.FC = () => {
  const frame = useCurrentFrame();
  const q = ease(frame, 8, 36) * (1 - ease(frame, 92, 112));
  const mark = ease(frame, 112, 150);
  return (
    <AbsoluteFill>
      <Backdrop dark />
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          opacity: q,
          translate: `0px ${(1 - ease(frame, 8, 36)) * 40 - ease(frame, 92, 112) * 30}px`,
        }}
      >
        <div
          style={{
            fontFamily: FONT_SANS,
            fontWeight: 700,
            fontSize: 108,
            lineHeight: 1.12,
            letterSpacing: -3,
            color: C.cream,
            textAlign: "center",
            maxWidth: 1400,
          }}
        >
          What if an ad could be{" "}
          <span style={{ color: C.orange }}>helpful</span> instead?
        </div>
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          paddingBottom: 120,
          opacity: mark,
          scale: 0.92 + 0.08 * mark,
        }}
      >
        <div
          style={{
            fontFamily: FONT_MONO,
            fontWeight: 600,
            fontSize: 28,
            letterSpacing: 5,
            color: C.orangeLight,
            marginBottom: 34,
          }}
        >
          ADVERTISING WITHIN CONTENT
        </div>
        <Wordmark size={230} dark />
      </AbsoluteFill>
      <Captions lines={lines} dark />
    </AbsoluteFill>
  );
};
