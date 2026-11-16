import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ease } from "../anim";
import { C, FONT_MONO, FONT_SANS } from "../theme";
import {
  Backdrop,
  BrowserWindow,
  CaptionLine,
  Captions,
  Rise,
} from "../ui";

export const SCENE2_FRAMES = 300;

const lines: CaptionLine[] = [
  { text: "Ads that cover the page are annoying.", from: 15, to: 105 },
  {
    text: "Ads that have nothing to do with the story get ignored.",
    from: 115,
    to: 205,
  },
  { text: "Readers disengage — and the ad is wasted.", from: 215, to: 290 },
];

const Skeleton: React.FC = () => (
  <div style={{ padding: "26px 34px", fontFamily: FONT_SANS }}>
    <div style={{ fontWeight: 700, fontSize: 32, color: C.ink, marginBottom: 18 }}>
      How to Plan Your Holiday in Crete
    </div>
    {[100, 92, 96, 70, 98, 84, 60].map((w, i) => (
      <div
        key={i}
        style={{
          height: 14,
          width: `${w}%`,
          borderRadius: 7,
          background: C.hair,
          marginBottom: 14,
        }}
      />
    ))}
  </div>
);

const Tag: React.FC<{ title: string; sub: string; start: number }> = ({
  title,
  sub,
  start,
}) => (
  <Rise start={start} style={{ marginTop: 30, fontFamily: FONT_SANS }}>
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <div
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          background: C.redBg,
          color: C.red,
          fontWeight: 700,
          fontSize: 28,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        ✕
      </div>
      <div>
        <div style={{ fontWeight: 700, fontSize: 40, color: C.ink }}>{title}</div>
        <div style={{ fontWeight: 400, fontSize: 28, color: C.soft }}>{sub}</div>
      </div>
    </div>
  </Rise>
);

const CoverAd: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        left: 70,
        top: 70,
        width: 620,
        height: 220,
        borderRadius: 20,
        background: "linear-gradient(135deg,#6C4DF0,#E0457B)",
        color: "#fff",
        fontFamily: FONT_SANS,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 20px 50px rgba(28,21,56,0.35)",
        translate: `0px ${ease(frame, 40, 70, -260, 0)}px`,
      }}
    >
      <div style={{ fontWeight: 700, fontSize: 76, letterSpacing: -2 }}>
        50% DISCOUNT
      </div>
      <div
        style={{
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 17,
          letterSpacing: 2,
          opacity: 0.85,
        }}
      >
        IRRELEVANT ADVERTISEMENT
      </div>
      <div
        style={{
          position: "absolute",
          right: 12,
          top: 10,
          width: 22,
          height: 22,
          borderRadius: 11,
          background: "rgba(255,255,255,0.28)",
          fontSize: 13,
          fontWeight: 700,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        ✕
      </div>
    </div>
  );
};

const UnrelatedAd: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        right: 34,
        top: 90,
        width: 340,
        padding: "18px 22px",
        borderRadius: 18,
        background: C.cream3,
        border: `2px dashed ${C.muted}`,
        fontFamily: FONT_SANS,
        opacity: ease(frame, 150, 175),
        translate: `${ease(frame, 150, 185, 60, 0)}px 0px`,
      }}
    >
      <div
        style={{
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 15,
          letterSpacing: 1.5,
          color: C.muted,
        }}
      >
        AD
      </div>
      <div style={{ fontWeight: 700, fontSize: 30, color: C.ink, marginTop: 4 }}>
        Unrelated Product
      </div>
      <div style={{ fontSize: 21, color: C.soft, marginTop: 4 }}>
        No connection to the article
      </div>
    </div>
  );
};

export const Scene2WhyItMatters: React.FC = () => {
  const frame = useCurrentFrame();
  // Both cards fade a little at the end: the reader has moved on.
  const fade = ease(frame, 215, 260, 1, 0.55);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Rise start={0} style={{ position: "absolute", left: 160, top: 70 }}>
        <div
          style={{
            fontFamily: FONT_MONO,
            fontWeight: 600,
            fontSize: 24,
            letterSpacing: 3,
            color: C.orange,
          }}
        >
          THE CURRENT CHALLENGE
        </div>
        <div
          style={{
            fontFamily: FONT_SANS,
            fontWeight: 700,
            fontSize: 62,
            letterSpacing: -1.5,
            color: C.ink,
            marginTop: 10,
          }}
        >
          When advertising lacks relevance, readers disengage.
        </div>
      </Rise>

      <div
        style={{
          position: "absolute",
          left: 160,
          top: 270,
          opacity: fade,
        }}
      >
        <Rise start={10}>
          <BrowserWindow width={760} height={380}>
            <Skeleton />
            <CoverAd />
          </BrowserWindow>
        </Rise>
        <Tag
          start={70}
          title="Intrusive Placement"
          sub="The ad hides the article"
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: 1000,
          top: 270,
          opacity: fade,
        }}
      >
        <Rise start={20}>
          <BrowserWindow width={760} height={380}>
            <Skeleton />
            <UnrelatedAd />
          </BrowserWindow>
        </Rise>
        <Tag
          start={170}
          title="Poor Timing"
          sub="A holiday reader sees an unrelated product"
        />
      </div>

      <Captions lines={lines} />
    </AbsoluteFill>
  );
};
