import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_SANS } from "../../explainer/theme";
import { IconTile, PersonIcon, ShopIcon, SiteIcon } from "../../explainer/ui";
import { clamp01, mix, useT } from "../../explainer3/kit";
import { BrowserWindow, CrossIcon } from "../../explainer3/parts";
import { Cam, SBg, snap } from "../kit";
import { ArticleV } from "../parts";
import { AD_POPS, E, LINES } from "../tl";

/** The annoying ads: loud, generic, deliberately "bad advertising". */
const ADS: { x: number; y: number; w: number; h: number; r: number; bg: string; big: string; small: string; fg: string }[] = [
  { x: 120, y: 470, w: 840, h: 330, r: -5, bg: "linear-gradient(135deg,#FFE14D,#FF9F1C)", big: "MEGA SALE!!", small: "Everything must go", fg: "#3A1600" },
  { x: 80, y: 860, w: 700, h: 300, r: 4, bg: "linear-gradient(135deg,#FF4F8B,#B5179E)", big: "CLICK HERE", small: "You won't believe it", fg: "#fff" },
  { x: 300, y: 1130, w: 700, h: 290, r: -3, bg: "linear-gradient(135deg,#2EC4B6,#3A86FF)", big: "WIN A PRIZE", small: "Only today", fg: "#fff" },
];

const BadAd: React.FC<{ i: number; at: number }> = ({ i, at }) => {
  const t = useT();
  const a = ADS[i];
  const p = snap(t, at, 0.38);
  if (p <= 0) return null;
  const ign = ease(t, E.ignore + i * 0.08, E.ignore + 0.5 + i * 0.08);
  const gone = ease(t, E.loses - 0.5, E.loses - 0.1);
  return (
    <div
      style={{
        position: "absolute",
        left: a.x,
        top: a.y,
        width: a.w,
        height: a.h,
        borderRadius: 30,
        background: a.bg,
        rotate: `${a.r}deg`,
        scale: mix(1.7, 1, p) * mix(1, 0.92, ign),
        opacity: clamp01(p * 2) * mix(1, 0.4, ign) * (1 - gone),
        filter: ign > 0.01 ? `grayscale(${ign})` : undefined,
        boxShadow: "0 30px 70px rgba(28,21,56,0.35)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0 56px",
        boxSizing: "border-box",
        fontFamily: FONT_SANS,
        color: a.fg,
      }}
    >
      <div style={{ fontWeight: 700, fontSize: 96, letterSpacing: -3, lineHeight: 1, whiteSpace: "nowrap" }}>{a.big}</div>
      <div style={{ fontWeight: 600, fontSize: 40, marginTop: 14, opacity: 0.85 }}>{a.small}</div>
      {/* the tiny close button nobody can hit */}
      <div style={{ position: "absolute", right: 18, top: 16, width: 30, height: 30, borderRadius: 15, background: "rgba(0,0,0,0.25)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <CrossIcon size={16} />
      </div>
    </div>
  );
};

const Loser: React.FC<{ i: number; label: string; icon: ReactNode }> = ({ i, label, icon }) => {
  const t = useT();
  const p = snap(t, LINES.a2.caps[4].s - 0.25 + i * 0.1, 0.45);
  const x = snap(t, E.loses + i * 0.1, 0.35);
  if (p <= 0) return null;
  return (
    <div style={{ width: 280, textAlign: "center", opacity: clamp01(p * 2), translate: `0px ${(1 - p) * 60}px` }}>
      <div style={{ position: "relative", width: 190, height: 190, margin: "0 auto" }}>
        <IconTile size={190}>{icon}</IconTile>
        <div
          style={{
            position: "absolute",
            right: -18,
            top: -18,
            width: 74,
            height: 74,
            borderRadius: 37,
            background: C.red,
            border: `6px solid ${C.cream}`,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: clamp01(x * 2),
            scale: mix(0.4, 1, x),
          }}
        >
          <CrossIcon size={34} />
        </div>
      </div>
      <div style={{ marginTop: 26, fontFamily: FONT_SANS, fontWeight: 700, fontSize: 48, color: C.ink, letterSpacing: -1 }}>{label}</div>
    </div>
  );
};

export const Hook: React.FC = () => {
  const t = useT();
  const intro = ease(t, 0, 0.7);
  const dimP = ease(t, LINES.a2.caps[4].s - 0.4, LINES.a2.caps[4].s + 0.1);
  // each ad slam gives the frame one short push (lands exactly, no shake)
  const kick = AD_POPS.reduce((acc, at) => {
    const x = (t - at) / 0.3;
    return x > 0 && x < 1 ? acc + 0.025 * Math.sin(Math.PI * x) : acc;
  }, 0);
  return (
    <AbsoluteFill>
      <SBg mode="light" />
      <Cam keys={[{ t: 0, s: 1 }, { t: E.ignore, s: 1.04 }]}>
        <AbsoluteFill style={{ scale: 1 + kick }}>
          <div style={{ position: "absolute", left: 60, top: 180, scale: mix(1.08, 1, intro), filter: dimP > 0.01 ? `blur(${dimP * 10}px)` : undefined }}>
            <BrowserWindow width={960} height={1260}>
              <ArticleV />
            </BrowserWindow>
          </div>
          {AD_POPS.slice(0, ADS.length).map((at, i) => (
            <BadAd key={i} i={i} at={at} />
          ))}
        </AbsoluteFill>
      </Cam>
      <AbsoluteFill style={{ background: C.cream, opacity: dimP * 0.82 }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 260 }}>
        <div style={{ display: "flex", gap: 30 }}>
          <Loser i={0} label="Reader" icon={<PersonIcon size={110} />} />
          <Loser i={1} label="Website" icon={<SiteIcon size={110} />} />
          <Loser i={2} label="Business" icon={<ShopIcon size={110} />} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
