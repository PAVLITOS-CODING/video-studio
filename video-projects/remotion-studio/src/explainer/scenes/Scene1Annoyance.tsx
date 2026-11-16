import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { ease } from "../anim";
import { C, FONT_MONO, FONT_SANS } from "../theme";
import {
  Article,
  Backdrop,
  BrowserWindow,
  CaptionLine,
  Captions,
  Cursor,
  Rise,
} from "../ui";

export const SCENE1_FRAMES = 360;

const lines: CaptionLine[] = [
  { text: "You're reading something you like.", from: 15, to: 105 },
  { text: "Then an ad jumps in front of it.", from: 115, to: 225 },
  { text: "And now you have to find the tiny ✕.", from: 235, to: 345 },
];

// Cursor positions are relative to the browser content area.
const X_TARGET = 1032;
const Y_TARGET = 136;

const Banner: React.FC = () => {
  const frame = useCurrentFrame();
  const top = ease(frame, 70, 100, -340, 110);
  const ringP = ((frame - 250) % 40) / 40;
  const showRing = frame >= 250;
  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `rgba(28,21,56,${ease(frame, 70, 100, 0, 0.2)})`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 300,
          top,
          width: 760,
          height: 300,
          borderRadius: 24,
          background: "linear-gradient(135deg,#6C4DF0,#E0457B)",
          boxShadow: "0 30px 70px rgba(28,21,56,0.4)",
          fontFamily: FONT_SANS,
          color: "#fff",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 104, letterSpacing: -3 }}>
          50% DISCOUNT
        </div>
        <div
          style={{
            fontFamily: FONT_MONO,
            fontWeight: 600,
            fontSize: 22,
            letterSpacing: 2,
            marginTop: 8,
            opacity: 0.85,
          }}
        >
          IRRELEVANT ADVERTISEMENT
        </div>
        <div
          style={{
            position: "absolute",
            right: 14,
            top: 12,
            width: 28,
            height: 28,
            borderRadius: 14,
            background: "rgba(255,255,255,0.28)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 17,
            fontWeight: 700,
            lineHeight: 1,
          }}
        >
          ✕
        </div>
      </div>
      {showRing ? (
        <div
          style={{
            position: "absolute",
            left: X_TARGET - 36 - 30 * ringP,
            top: Y_TARGET - 36 - 30 * ringP,
            width: 72 + 60 * ringP,
            height: 72 + 60 * ringP,
            borderRadius: "50%",
            border: `4px solid ${C.orange}`,
            opacity: ease(frame, 250, 262) * (1 - ringP),
          }}
        />
      ) : null}
    </>
  );
};

const HuntingCursor: React.FC = () => {
  const frame = useCurrentFrame();
  const keys = [100, 150, 190, 230, 270];
  const opts = {
    extrapolateLeft: "clamp" as const,
    extrapolateRight: "clamp" as const,
    easing: Easing.inOut(Easing.quad),
  };
  const x = interpolate(frame, keys, [1250, 760, 480, 900, X_TARGET], opts);
  const y = interpolate(frame, keys, [520, 330, 430, 250, Y_TARGET], opts);
  const jitter = frame > 275 ? Math.sin(frame / 2.2) * 3 : 0;
  return (
    <Cursor x={x + jitter} y={y} opacity={ease(frame, 95, 110)} />
  );
};

export const Scene1Annoyance: React.FC = () => (
  <AbsoluteFill>
    <Backdrop />
    <Rise
      start={0}
      dur={30}
      style={{ position: "absolute", left: 280, top: 120 }}
    >
      <BrowserWindow width={1360} height={620}>
        <Article fontSize={40} />
        <Banner />
        <HuntingCursor />
      </BrowserWindow>
    </Rise>
    <Captions lines={lines} />
  </AbsoluteFill>
);
