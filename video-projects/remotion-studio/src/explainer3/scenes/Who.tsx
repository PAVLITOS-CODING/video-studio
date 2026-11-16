import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { IconTile, PersonIcon, ShopIcon, SiteIcon } from "../../explainer/ui";
import { C, FONT_SANS } from "../../explainer/theme";
import { Bg, ELEV, clamp01, mix, sprT, useT } from "../kit";
import { E, SC } from "../tl";

const W = 500;
const GAP = 60;
const LEFT = (1920 - (3 * W + 2 * GAP)) / 2;

/** All three cards are on screen from the start (balanced); each lights up when it is mentioned. */
const Person: React.FC<{ i: number; t0: number; hold: number; title: string; icon: ReactNode }> = ({ i, t0, hold, title, icon }) => {
  const t = useT();
  const p = sprT(t, SC.who.start + 0.15 + i * 0.15, { damping: 13 });
  const seen = ease(t, t0 - 0.1, t0 + 0.4);
  const hl = ease(t, t0, t0 + 0.4) * (1 - ease(t, t0 + hold, t0 + hold + 0.5));
  if (p <= 0.001) return <div style={{ position: "absolute", left: LEFT + i * (W + GAP), top: 340, width: W, height: 380 }} />;
  return (
    <div
      style={{
        position: "absolute",
        left: LEFT + i * (W + GAP),
        top: 340,
        width: W,
        height: 380,
        borderRadius: 36,
        background: C.paper,
        padding: 44,
        boxSizing: "border-box",
        fontFamily: FONT_SANS,
        opacity: clamp01(p * 1.6) * (0.5 + 0.5 * seen),
        scale: mix(0.94, 1, p) * (1 + 0.02 * hl),
        translate: `0px ${(1 - p) * 60 - hl * 10}px`,
        border: `3px solid rgba(255,106,31,${0.8 * hl})`,
        boxShadow: ELEV.md,
      }}
    >
      <IconTile size={150}>{icon}</IconTile>
      <div style={{ fontWeight: 700, fontSize: 54, color: C.ink, marginTop: 34, letterSpacing: -1.5, whiteSpace: "nowrap" }}>{title}</div>
    </div>
  );
};

export const Who: React.FC = () => (
  <AbsoluteFill>
    <Bg mode="light" />
    <Person i={0} t0={E.pReader} hold={0.9} title="Reader" icon={<PersonIcon size={90} />} />
    <Person i={1} t0={E.pOwner} hold={2.1} title="Website owner" icon={<SiteIcon size={90} />} />
    <Person i={2} t0={E.pBusiness} hold={2.4} title="Business" icon={<ShopIcon size={90} />} />
  </AbsoluteFill>
);
