import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_MONO } from "../../explainer/theme";
import { Bg, Words, lineWords, mix, sprT, useT } from "../kit";
import { Logo } from "../parts";
import { E, TL } from "../tl";

export const Close: React.FC = () => {
  const t = useT();
  const hit = E.closeLogo;
  const logo = sprT(t, hit - 0.05, { damping: 13 });
  const url = sprT(t, E.closeUrl, { damping: 13 });
  const fadeOut = ease(t, TL.total - 1.5, TL.total - 0.05);
  return (
    <AbsoluteFill>
      <Bg mode="dark" />
      <div
        style={{
          position: "absolute",
          left: 960 - 500,
          top: 190,
          scale: mix(0.9, 1, logo),
          opacity: Math.min(1, logo * 2),
          filter: "drop-shadow(0 0 60px rgba(255,106,31,0.35))",
        }}
      >
        <Logo width={1000} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 520, display: "flex", justifyContent: "center" }}>
        <Words words={lineWords("c1", ["part", "article"])} size={78} color={C.cream} width={1500} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 800, display: "flex", justifyContent: "center", scale: mix(0.92, 1, url), opacity: Math.min(1, url * 1.6) }}>
        <div style={{ padding: "18px 56px", borderRadius: 60, background: C.orange, color: "#fff", fontFamily: FONT_MONO, fontWeight: 600, fontSize: 52, letterSpacing: 1, boxShadow: "0 0 60px rgba(255,106,31,0.4)" }}>
          adsintxt.com
        </div>
      </div>
      <AbsoluteFill style={{ background: "#000", opacity: fadeOut, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};
