import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import {
  IconTile,
  PersonIcon,
  ShopIcon,
  SiteIcon,
} from "../../explainer/ui";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { Bg, Chapter, ELEV, Ring, clamp01, mix, sprT, useT } from "../kit";
import { E, LINES, SC } from "../tl";

const Person: React.FC<{
  t0: number;
  x: number;
  title: string;
  role: string;
  tag?: string;
  icon: ReactNode;
  extra?: ReactNode;
}> = ({ t0, x, title, role, tag, icon, extra }) => {
  const t = useT();
  const p = sprT(t, t0 - 0.1, { damping: 12, stiffness: 150 });
  const hl = ease(t, t0, t0 + 0.4) * (1 - ease(t, t0 + 2.6, t0 + 3.2));
  if (p <= 0.001) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: 250,
        width: 500,
        height: 560,
        borderRadius: 36,
        background: C.paper,
        padding: 44,
        boxSizing: "border-box",
        fontFamily: FONT_SANS,
        opacity: clamp01(p * 1.6),
        scale: mix(0.9, 1, p) * (1 + 0.025 * hl),
        translate: `0px ${(1 - p) * 70 - hl * 12}px`,
        border: `3px solid rgba(255,106,31,${0.8 * hl})`,
        boxShadow: ELEV.md,
      }}
    >
      <IconTile size={150}>{icon}</IconTile>
      <div style={{ fontWeight: 700, fontSize: 60, color: C.ink, marginTop: 32, letterSpacing: -1.5 }}>
        {title}
      </div>
      <div style={{ fontSize: 36, color: C.soft, marginTop: 10, lineHeight: 1.3 }}>{role}</div>
      {tag ? (
        <div
          style={{
            position: "absolute",
            left: 44,
            bottom: 38,
            fontFamily: FONT_MONO,
            fontWeight: 600,
            fontSize: 19,
            letterSpacing: 2,
            color: C.orangeDeep,
          }}
        >
          {tag}
        </div>
      ) : null}
      {extra}
    </div>
  );
};

export const Who: React.FC = () => {
  const t = useT();
  const numP = sprT(t, LINES.p1.t, { damping: 9, stiffness: 150 });
  const numOut = ease(t, E.pReader - 0.5, E.pReader - 0.05);
  return (
    <AbsoluteFill>
      <Bg mode="light" />
      <Chapter text="WHO'S INVOLVED" t0={E.pReader - 0.2} t1={SC.who.end - 1} />
      {/* big "3" */}
      {numOut < 1 ? (
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            opacity: 1 - numOut,
            scale: mix(0.7, 1, numP) * (1 + numOut * 0.3),
            filter: numOut > 0.02 ? `blur(${numOut * 12}px)` : undefined,
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: 40 }}>
            <div
              style={{
                fontFamily: FONT_SANS,
                fontWeight: 700,
                fontSize: 520,
                color: C.orange,
                letterSpacing: -20,
                lineHeight: 1,
              }}
            >
              3
            </div>
            <div style={{ fontFamily: FONT_SANS, fontWeight: 700, fontSize: 120, color: C.ink, letterSpacing: -3 }}>
              people
            </div>
          </div>
          <div style={{ position: "absolute", left: 960, top: 540 }}>
            <Ring t0={LINES.p1.t} size={1300} dur={1.0} color={C.orange} width={10} />
          </div>
        </AbsoluteFill>
      ) : null}

      <Person
        t0={E.pReader}
        x={170}
        title="Reader"
        role="Just wants to read"
        icon={<PersonIcon size={90} />}
      />
      <Person
        t0={E.pOwner}
        x={710}
        title="Website owner"
        role="Publishes the article"
        tag="ALSO CALLED THE PUBLISHER"
        icon={<SiteIcon size={90} />}
      />
      <Person
        t0={E.pBusiness}
        x={1250}
        title="Business"
        role="Wants to be found"
        tag="ALSO CALLED THE ADVERTISER"
        icon={<ShopIcon size={90} />}
      />
    </AbsoluteFill>
  );
};
