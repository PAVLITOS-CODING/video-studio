import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { IconTile, PersonIcon, ShopIcon, SiteIcon } from "../../explainer/ui";
import { C, FONT_SANS } from "../../explainer/theme";
import { Bg, clamp01, mix, sprT, useT } from "../kit";
import { CheckIcon } from "../parts";
import { E, SC } from "../tl";

/** All three roles are on screen from the start; the green check lands as each benefit is spoken. */
const Gainer: React.FC<{ i: number; x: number; t0: number; label: string; icon: ReactNode }> = ({ i, x, t0, label, icon }) => {
  const t = useT();
  const p = sprT(t, SC.gain.start + 0.3 + i * 0.12, { damping: 14 });
  const ok = sprT(t, t0 + 0.3, { damping: 12 });
  return (
    <div style={{ position: "absolute", left: x - 180, top: 360, width: 360, textAlign: "center", opacity: clamp01(p * 1.6) * (0.45 + 0.55 * ok), translate: `0px ${(1 - p) * 50}px` }}>
      <div style={{ position: "relative", width: 170, height: 170, margin: "0 auto" }}>
        <IconTile size={170}>{icon}</IconTile>
        <div
          style={{
            position: "absolute",
            right: -18,
            top: -18,
            width: 64,
            height: 64,
            borderRadius: 32,
            background: C.green,
            border: `5px solid ${C.cream}`,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: ok,
            scale: mix(0.7, 1, ok),
          }}
        >
          <CheckIcon size={30} />
        </div>
      </div>
      <div style={{ marginTop: 30, fontFamily: FONT_SANS, fontWeight: 700, fontSize: 48, color: C.ink, letterSpacing: -1 }}>{label}</div>
    </div>
  );
};

/** One calm beat: each role gets a green check as its benefit is spoken. */
export const Gain: React.FC = () => (
  <AbsoluteFill>
    <Bg mode="light" />
    <Gainer i={0} x={480} t0={E.gReader} label="Reader" icon={<PersonIcon size={96} />} />
    <Gainer i={1} x={960} t0={E.gOwner} label="Website owner" icon={<SiteIcon size={96} />} />
    <Gainer i={2} x={1440} t0={E.gBiz} label="Business" icon={<ShopIcon size={96} />} />
  </AbsoluteFill>
);
