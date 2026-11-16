import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { ShopIcon, SiteIcon } from "../../explainer/ui";
import { Bg, Chapter, ELEV, Pop, Ring, clamp01, mix, sprT, useT } from "../kit";
import { AdCard, BrowserWindow, CrossIcon, EyeIcon, FaceIcon, Tag, TrendDown } from "../parts";
import { E, SC } from "../tl";

const between = (t: number, a: number, b: number, d = 0.35): number =>
  ease(t, a, a + d) * (1 - ease(t, b, b + d));

/* ---------- phase A: annoying ads ---------- */

const MiniBanner: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  c: [string, string];
  rot: number;
  t0: number;
}> = ({ x, y, w, h, text, c, rot, t0 }) => {
  const t = useT();
  const p = sprT(t, t0, { damping: 10, stiffness: 180 });
  if (p <= 0.001) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        height: h,
        borderRadius: 22,
        background: `linear-gradient(135deg, ${c[0]}, ${c[1]})`,
        color: "#fff",
        fontFamily: FONT_SANS,
        fontWeight: 700,
        fontSize: h * 0.36,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 22px 50px rgba(28,21,56,0.3)",
        rotate: `${rot}deg`,
        scale: mix(0.3, 1, p),
        opacity: clamp01(p * 2),
      }}
    >
      {text}
    </div>
  );
};

const PhaseA: React.FC = () => {
  const t = useT();
  const t0 = SC.why.start;
  const o = between(t, t0 - 0.2, 23.55);
  if (o <= 0.01) return null;
  const word = sprT(t, E.annoying, { damping: 12, stiffness: 160 });
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <MiniBanner x={200} y={250} w={520} h={210} text="50% OFF" c={["#6C4DF0", "#E0457B"]} rot={-5} t0={t0 + 0.1} />
      <MiniBanner x={420} y={470} w={460} h={190} text="BUY NOW!" c={["#FFB020", "#FF5A5F"]} rot={4} t0={t0 + 0.35} />
      <MiniBanner x={140} y={560} w={380} h={160} text="FREE!" c={["#00C2A8", "#2E7DFF"]} rot={-3} t0={t0 + 0.6} />
      <div
        style={{
          position: "absolute",
          left: 1000,
          top: 340,
          fontFamily: FONT_SANS,
          fontWeight: 700,
          fontSize: 168,
          letterSpacing: -5,
          color: C.red,
          scale: mix(0.9, 1, word),
          opacity: clamp01(word * 2),
          transformOrigin: "0% 50%",
        }}
      >
        Annoying
        <svg width="760" height="40" viewBox="0 0 760 40" style={{ display: "block", marginTop: -8 }}>
          <path
            d="M6 24 Q 40 2 74 24 T 142 24 T 210 24 T 278 24 T 346 24 T 414 24 T 482 24 T 550 24 T 618 24 T 686 24 T 754 24"
            stroke={C.red}
            strokeWidth="9"
            fill="none"
            strokeLinecap="round"
            strokeDasharray="1100"
            strokeDashoffset={1100 * (1 - ease(t, E.annoying + 0.2, E.annoying + 0.9))}
          />
        </svg>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- phase B: irrelevant ad gets ignored ---------- */

const PhaseB: React.FC = () => {
  const t = useT();
  const a = 23.45;
  const b = 28.35;
  const o = between(t, a, b, 0.4);
  if (o <= 0.01) return null;
  const ign = ease(t, E.ignore - 0.1, E.ignore + 0.5);
  const slide = ease(t, a, a + 0.8);
  const link = ease(t, a + 1.2, a + 1.8);
  return (
    <AbsoluteFill style={{ opacity: o, translate: `0px ${-ease(t, b, b + 0.4) * 60}px` }}>
      <div style={{ position: "absolute", left: 150, top: 220, translate: `${(1 - slide) * -300}px 0px` }}>
        <BrowserWindow width={760} height={560}>
          <div style={{ padding: "30px 36px", fontFamily: FONT_SANS }}>
            <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 18, letterSpacing: 2, color: C.orange }}>
              TRAVEL · GREECE
            </div>
            <div style={{ fontWeight: 700, fontSize: 46, color: C.ink, margin: "10px 0 20px", lineHeight: 1.15 }}>
              How to Plan Your Holiday in Crete
            </div>
            {[100, 94, 98, 72, 96, 88, 64].map((w, i) => (
              <div key={i} style={{ height: 15, width: `${w}%`, borderRadius: 8, background: C.hair, marginBottom: 16 }} />
            ))}
          </div>
        </BrowserWindow>
      </div>
      <div
        style={{
          position: "absolute",
          left: 1010,
          top: 330,
          opacity: 1 - ign * 0.75,
          filter: ign > 0.05 ? `grayscale(${ign}) blur(${ign * 2}px)` : undefined,
          translate: `${(1 - slide) * 400 + ign * 120}px 0px`,
          scale: 1 - ign * 0.12,
        }}
      >
        <AdCard
          p={1}
          anchor="none"
          width={640}
          title="Lawn Mower Sale"
          sub="Nothing to do with your holiday"
          icon={<div style={{ color: "#fff", fontWeight: 700, fontSize: 30 }}>%</div>}
        />
      </div>
      <div
        style={{
          position: "absolute",
          left: 910,
          top: 430,
          width: 100,
          opacity: link,
          textAlign: "center",
        }}
      >
        <svg width="100" height="40" viewBox="0 0 100 40">
          <path d="M4 20 H34 M66 20 H96" stroke={C.muted} strokeWidth="5" strokeLinecap="round" strokeDasharray="2 12" />
          <path d="M42 8 L58 32 M58 8 L42 32" stroke={C.red} strokeWidth="5" strokeLinecap="round" />
        </svg>
      </div>
      <div style={{ position: "absolute", left: 1220, top: 170 }}>
        <Pop t0={a + 0.9} from={0.4}>
          <div
            style={{
              width: 130,
              height: 130,
              borderRadius: 36,
              background: C.ink,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <EyeIcon closed={ease(t, E.ignore - 0.15, E.ignore + 0.25)} size={84} />
          </div>
        </Pop>
      </div>
      {ign > 0.2 ? (
        <div
          style={{
            position: "absolute",
            left: 1160,
            top: 560,
            rotate: "-8deg",
            scale: mix(1.6, 1, ign),
            opacity: ign,
          }}
        >
          <Tag text="IGNORED" bg={C.red} size={44} />
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

/* ---------- phase C: everybody loses ---------- */

const MoodCard: React.FC<{
  t0: number;
  title: string;
  tag: string;
  icon: ReactNode;
  badAt: number;
  visual?: ReactNode;
}> = ({ t0, title, tag, icon, badAt, visual }) => {
  const t = useT();
  const p = sprT(t, t0, { damping: 13, stiffness: 140 });
  const bad = ease(t, badAt, badAt + 0.6);
  const lose = ease(t, E.wEverybody, E.wEverybody + 0.4);
  if (p <= 0.001) return <div style={{ width: 480, height: 520 }} />;
  return (
    <div
      style={{
        width: 480,
        height: 520,
        borderRadius: 32,
        background: C.paper,
        padding: 40,
        boxSizing: "border-box",
        boxShadow: ELEV.md,
        fontFamily: FONT_SANS,
        opacity: clamp01(p * 1.6),
        scale: mix(0.9, 1, p),
        translate: `0px ${(1 - p) * 60 + lose * 12}px`,
        border: `3px solid rgba(217,83,79,${0.7 * bad})`,
        position: "relative",
      }}
    >
      <div
        style={{
          width: 140,
          height: 140,
          borderRadius: 38,
          background: `linear-gradient(135deg, ${mix(0, 1, bad) > 0.5 ? "#F0716D" : C.orangeLight}, ${mix(0, 1, bad) > 0.5 ? C.red : C.orange})`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 14px 30px rgba(217,83,79,0.25)",
        }}
      >
        {icon}
      </div>
      <div style={{ fontWeight: 700, fontSize: 56, color: C.ink, marginTop: 28, letterSpacing: -1.5 }}>{title}</div>
      <div style={{ marginTop: 18, opacity: bad, translate: `0px ${(1 - bad) * 14}px` }}>
        <Tag text={tag} bg={C.redBg} color={C.red} size={24} />
      </div>
      <div style={{ position: "absolute", left: 40, bottom: 34, opacity: bad }}>{visual}</div>
      {lose > 0.01 ? (
        <div
          style={{
            position: "absolute",
            right: 22,
            top: 22,
            width: 74,
            height: 74,
            borderRadius: 37,
            background: C.red,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            scale: mix(2, 1, lose),
            opacity: lose,
          }}
        >
          <CrossIcon size={40} />
        </div>
      ) : null}
    </div>
  );
};

const PhaseC: React.FC = () => {
  const t = useT();
  const o = ease(t, 28.2, 28.8) * (1 - ease(t, SC.why.end - 0.1, SC.why.end + 0.4));
  if (o <= 0.01) return null;
  const gray = ease(t, E.wEverybody + 0.3, E.wEverybody + 1.2);
  return (
    <AbsoluteFill
      style={{
        opacity: o,
        filter: gray > 0.02 ? `grayscale(${gray * 0.8}) brightness(${1 - gray * 0.12})` : undefined,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div style={{ display: "flex", gap: 60 }}>
        <MoodCard
          t0={E.wReader - 0.1}
          title="Reader"
          tag="FRUSTRATED"
          badAt={E.wReader + 0.2}
          icon={<FaceIcon mood={ease(t, E.wReader + 0.2, E.wReader + 0.7)} size={92} />}
        />
        <MoodCard
          t0={E.wBusiness - 0.1}
          title="Business"
          tag="AD WASTED"
          badAt={E.wBusiness + 0.3}
          icon={<ShopIcon size={84} />}
          visual={
            <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 20, letterSpacing: 2, color: C.red }}>
              NOBODY CLICKS
            </div>
          }
        />
        <MoodCard
          t0={E.wWebsite - 0.1}
          title="Website"
          tag="LOSES VALUE"
          badAt={E.wWebsite + 0.3}
          icon={<SiteIcon size={84} />}
          visual={<TrendDown p={ease(t, E.wWebsite + 0.3, E.wWebsite + 1.2)} size={86} color={C.red} />}
        />
      </div>
      <Ring t0={E.wEverybody} size={1400} dur={1.0} color={C.red} width={8} style={{ left: "50%", top: "50%" }} />
    </AbsoluteFill>
  );
};

export const Why: React.FC = () => (
  <AbsoluteFill>
    <Bg mode="light" />
    <Chapter text="WHY IT MATTERS" t0={SC.why.start + 0.5} t1={SC.why.end - 1.2} />
    <PhaseA />
    <PhaseB />
    <PhaseC />
  </AbsoluteFill>
);
