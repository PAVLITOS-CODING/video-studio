import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_MONO } from "../../explainer/theme";
import { Bg, Burst, Ring, mix, sprT, useT } from "../kit";
import { Logo } from "../parts";
import { E } from "../tl";

/** Logo reveal: one hit (ring + burst), then a calm hold. */
export const Reveal: React.FC = () => {
  const t = useT();
  const hit = E.logoHit;
  const logoIn = sprT(t, hit - 0.05, { damping: 9 });
  const lbl = ease(t, hit + 0.8, hit + 1.4);
  return (
    <AbsoluteFill>
      <Bg mode="warm" />
      <div style={{ position: "absolute", left: 960, top: 460 }}>
        <Ring t0={hit} size={2000} dur={1.1} color={C.orange} width={14} />
        <Burst t0={hit} count={14} radius={720} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 960 - 450,
          top: 460 - 112,
          scale: mix(0.6, 1, logoIn),
          opacity: Math.min(1, logoIn * 2.5),
          filter: "drop-shadow(0 24px 40px rgba(28,21,56,0.25))",
        }}
      >
        <Logo width={900} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 700,
          textAlign: "center",
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 28,
          letterSpacing: 6,
          color: C.orangeDeep,
          opacity: lbl,
          translate: `0px ${(1 - lbl) * 16}px`,
        }}
      >
        ADVERTISING WITHIN CONTENT
      </div>
    </AbsoluteFill>
  );
};
