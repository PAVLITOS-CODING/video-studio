import { AbsoluteFill } from "remotion";
import { C, FONT_MONO, FONT_SANS } from "../theme";
import { Backdrop, Rise, Wordmark } from "../ui";

export const SCENE9_FRAMES = 210;

export const Scene9Close: React.FC = () => (
  <AbsoluteFill>
    <Backdrop dark />
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        fontFamily: FONT_SANS,
      }}
    >
      <Rise start={5} dur={30}>
        <Wordmark size={240} dark />
      </Rise>
      <Rise
        start={35}
        style={{
          marginTop: 56,
          fontWeight: 600,
          fontSize: 74,
          letterSpacing: -2,
          color: C.cream,
        }}
      >
        Advertising becomes part of the article.
      </Rise>
      <Rise
        start={75}
        style={{
          marginTop: 22,
          fontWeight: 400,
          fontSize: 46,
          color: "#C4B0FF",
        }}
      >
        See it in action on a real article.
      </Rise>
      <Rise
        start={110}
        style={{
          marginTop: 56,
          padding: "16px 44px",
          borderRadius: 50,
          background: C.orange,
          color: "#fff",
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 44,
          letterSpacing: 1,
        }}
      >
        adsintxt.com
      </Rise>
    </AbsoluteFill>
  </AbsoluteFill>
);
