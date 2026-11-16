import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { Bg, Burst, Ring, Words, lineWords, mix, sprT, useT } from "../kit";
import { Logo } from "../parts";
import { E, LINES, TL } from "../tl";

export const Close: React.FC = () => {
  const t = useT();
  const hit = E.closeLogo;
  const logo = sprT(t, hit - 0.05, { damping: 10, stiffness: 160, mass: 0.8 });
  const move = ease(t, hit + 1.6, hit + 2.6);
  const url = sprT(t, E.closeUrl, { damping: 12, stiffness: 150 });
  const fadeOut = ease(t, TL.total - 1.8, TL.total - 0.1);
  return (
    <AbsoluteFill>
      <Bg mode="dark" />
      <div style={{ position: "absolute", left: 960, top: 400 }}>
        <Ring t0={hit} size={2200} dur={1.2} color={C.orange} width={16} />
        <Ring t0={hit + 0.12} size={1500} dur={1.0} color={C.violet} width={8} />
        <Burst t0={hit} count={20} radius={820} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 960 - 520,
          top: mix(400 - 130, 150, move),
          scale: mix(0.6, 1, logo) * mix(1, 0.92, move),
          opacity: Math.min(1, logo * 2.5),
          filter: "drop-shadow(0 0 60px rgba(255,106,31,0.35))",
          transformOrigin: "50% 50%",
        }}
      >
        <Logo width={1040} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 470, display: "flex", justifyContent: "center" }}>
        <Words words={lineWords("c1", ["part", "article"])} size={84} color={C.cream} width={1500} style={{ opacity: ease(t, hit + 1.4, hit + 2.0) }} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 690,
          textAlign: "center",
          fontFamily: FONT_SANS,
          fontWeight: 400,
          fontSize: 54,
          color: "#C4B0FF",
          opacity: ease(t, LINES.c2.t, LINES.c2.t + 0.6),
          translate: `0px ${(1 - ease(t, LINES.c2.t, LINES.c2.t + 0.6)) * 24}px`,
        }}
      >
        See it in action on a real article.
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 820, display: "flex", justifyContent: "center", scale: mix(0.9, 1, url), opacity: Math.min(1, url * 1.6) }}>
        <div style={{ padding: "18px 56px", borderRadius: 60, background: C.orange, color: "#fff", fontFamily: FONT_MONO, fontWeight: 600, fontSize: 52, letterSpacing: 1, boxShadow: "0 0 60px rgba(255,106,31,0.45)" }}>
          adsintxt.com
        </div>
      </div>
      <AbsoluteFill style={{ background: "#000", opacity: fadeOut, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};
