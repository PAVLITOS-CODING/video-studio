import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_SANS } from "../../explainer/theme";
import { IconTile, PersonIcon, ShopIcon } from "../../explainer/ui";
import { clamp01, mix, useT } from "../../explainer3/kit";
import { CheckIcon } from "../../explainer3/parts";
import { SBg, snap } from "../kit";
import { E, SC } from "../tl";

/** Both benefits are on screen from the start (muted); each lights up with a check as it is spoken. */
const Benefit: React.FC<{ i: number; at: number; title: string; sub: string; icon: ReactNode; top: number }> = ({ i, at, title, sub, icon, top }) => {
  const t = useT();
  const p = snap(t, SC.gain.start - 0.3 + i * 0.12, 0.55);
  const on = ease(t, at - 0.1, at + 0.35);
  const ok = snap(t, at + 0.1, 0.4);
  const fromLeft = i % 2 === 0;
  return (
    <div
      style={{
        position: "absolute",
        left: 70,
        top,
        width: 940,
        height: 400,
        borderRadius: 40,
        background: C.paper,
        boxShadow: "0 2px 6px rgba(28,21,56,0.06), 0 30px 70px rgba(28,21,56,0.14)",
        border: `4px solid rgba(15,157,107,${on})`,
        boxSizing: "border-box",
        padding: "0 56px",
        display: "flex",
        alignItems: "center",
        gap: 44,
        fontFamily: FONT_SANS,
        opacity: clamp01(p * 2) * (0.5 + 0.5 * on),
        translate: `${(1 - p) * (fromLeft ? -400 : 400)}px 0px`,
      }}
    >
      <div style={{ position: "relative" }}>
        <IconTile size={200}>{icon}</IconTile>
        <div
          style={{
            position: "absolute",
            right: -20,
            top: -20,
            width: 84,
            height: 84,
            borderRadius: 42,
            background: C.green,
            border: `6px solid ${C.paper}`,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: clamp01(ok * 2),
            scale: mix(0.3, 1, ok),
          }}
        >
          <CheckIcon size={40} />
        </div>
      </div>
      <div>
        <div style={{ fontWeight: 700, fontSize: 72, color: C.ink, letterSpacing: -2, lineHeight: 1 }}>{title}</div>
        <div style={{ fontWeight: 500, fontSize: 42, color: C.soft, marginTop: 16, lineHeight: 1.2 }}>{sub}</div>
      </div>
    </div>
  );
};

export const Gain: React.FC = () => (
  <AbsoluteFill>
    <SBg mode="light" />
    <Benefit i={0} at={E.readers} top={330} title="Readers" sub="stay in the story" icon={<PersonIcon size={120} />} />
    <Benefit i={1} at={E.biz} top={800} title="Businesses" sub="reach interested people" icon={<ShopIcon size={120} />} />
  </AbsoluteFill>
);
