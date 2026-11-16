import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { IconTile, PersonIcon, ShopIcon, SiteIcon } from "../../explainer/ui";
import { Bg, clamp01, mix, sprT, useT } from "../kit";
import { AdCard, BrowserWindow, CrossIcon, EyeIcon } from "../parts";
import { E, LINES, SC } from "../tl";

const bw = (t: number, a: number, b: number, d = 0.4): number => ease(t, a, a + d) * (1 - ease(t, b, b + d));

/* ---------- beat 1: an unrelated ad gets ignored ---------- */

const Ignored: React.FC = () => {
  const t = useT();
  const a = SC.why.start;
  const b = LINES.w2.t - 0.5;
  const o = bw(t, a - 0.1, b, 0.45);
  if (o <= 0.01) return null;
  const slide = ease(t, a, a + 0.9);
  const link = ease(t, a + 0.9, a + 1.5);
  const ign = ease(t, E.wIgnore - 0.1, E.wIgnore + 0.5);
  const eye = sprT(t, a + 1.2, { damping: 14 });
  // layout: article window | connector | ad card, eye centred under the ad card
  const AD = { left: 1010, top: 360, w: 640 };
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div style={{ position: "absolute", left: 150, top: 255, translate: `${(1 - slide) * -240}px 0px`, opacity: slide }}>
        <BrowserWindow width={760} height={540}>
          <div style={{ padding: "30px 36px", fontFamily: FONT_SANS }}>
            <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 18, letterSpacing: 2, color: C.orange }}>TRAVEL · GREECE</div>
            <div style={{ fontWeight: 700, fontSize: 38, color: C.ink, margin: "12px 0 26px", lineHeight: 1.15 }}>
              How to Plan Your Holiday in Crete
            </div>
            {[100, 94, 98, 72, 96, 88].map((w, i) => (
              <div key={i} style={{ height: 15, width: `${w}%`, borderRadius: 8, background: C.hair, marginBottom: 18 }} />
            ))}
          </div>
        </BrowserWindow>
      </div>
      <div
        style={{
          position: "absolute",
          left: AD.left,
          top: AD.top,
          opacity: (1 - ign * 0.7) * slide,
          filter: ign > 0.02 ? `grayscale(${ign})` : undefined,
          translate: `${(1 - slide) * 240}px 0px`,
        }}
      >
        <AdCard
          p={1}
          anchor="none"
          width={AD.w}
          title="Lawn Mower Sale"
          sub="Nothing to do with your holiday"
          icon={<div style={{ color: "#fff", fontWeight: 700, fontSize: 30 }}>%</div>}
        />
      </div>
      {/* connector between article and ad: dashed line with a red ✕ in its exact middle */}
      <svg
        width="100"
        height="40"
        viewBox="0 0 100 40"
        style={{ position: "absolute", left: 910, top: AD.top + 75 - 20, opacity: link }}
      >
        <path d="M4 20 H34 M66 20 H96" stroke={C.muted} strokeWidth="5" strokeLinecap="round" strokeDasharray="2 11" />
        <path d="M43 9 L57 31 M57 9 L43 31" stroke={C.red} strokeWidth="5" strokeLinecap="round" />
      </svg>
      <div
        style={{
          position: "absolute",
          left: AD.left + (AD.w - 110) / 2,
          top: AD.top + 170 + 40,
          opacity: clamp01(eye * 2),
          scale: mix(0.9, 1, eye),
        }}
      >
        <div style={{ width: 110, height: 110, borderRadius: 32, background: C.ink, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <EyeIcon closed={ease(t, E.wIgnore - 0.15, E.wIgnore + 0.25)} size={70} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- beat 2: everybody loses ---------- */

/** All three are shown from the start (balanced); the red ✕ lands when each is named. */
const Loser: React.FC<{ i: number; t0: number; label: string; icon: ReactNode }> = ({ i, t0, label, icon }) => {
  const t = useT();
  const p = sprT(t, LINES.w2.t - 0.3 + i * 0.12, { damping: 14 });
  const x = sprT(t, t0 + 0.1, { damping: 12 });
  return (
    <div style={{ width: 300, textAlign: "center", opacity: clamp01(p * 1.6) * (0.45 + 0.55 * x), translate: `0px ${(1 - p) * 40}px` }}>
      <div style={{ position: "relative", width: 150, height: 150, margin: "0 auto" }}>
        <IconTile size={150}>{icon}</IconTile>
        <div
          style={{
            position: "absolute",
            right: -16,
            top: -16,
            width: 56,
            height: 56,
            borderRadius: 28,
            background: C.red,
            border: `4px solid ${C.cream}`,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: x,
            scale: mix(0.7, 1, x),
          }}
        >
          <CrossIcon size={26} />
        </div>
      </div>
      <div style={{ marginTop: 28, fontFamily: FONT_SANS, fontWeight: 700, fontSize: 46, color: C.ink, letterSpacing: -1 }}>{label}</div>
    </div>
  );
};

const Everybody: React.FC = () => {
  const t = useT();
  const o = ease(t, LINES.w2.t - 0.3, LINES.w2.t + 0.3) * (1 - ease(t, SC.why.end - 0.1, SC.why.end + 0.3));
  if (o <= 0.01) return null;
  return (
    <AbsoluteFill style={{ opacity: o, alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", gap: 130 }}>
        <Loser i={0} t0={E.wReader} label="Reader" icon={<PersonIcon size={84} />} />
        <Loser i={1} t0={E.wBusiness} label="Business" icon={<ShopIcon size={84} />} />
        <Loser i={2} t0={E.wWebsite} label="Website" icon={<SiteIcon size={84} />} />
      </div>
    </AbsoluteFill>
  );
};

export const Why: React.FC = () => (
  <AbsoluteFill>
    <Bg mode="light" />
    <Ignored />
    <Everybody />
  </AbsoluteFill>
);
