import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { PersonIcon, ShopIcon, SiteIcon } from "../../explainer/ui";
import { C, FONT_SANS } from "../../explainer/theme";
import { Bg, Burst, Chapter, ELEV, Ring, clamp01, mix, sprT, useT } from "../kit";
import { AdCard, Article2, BrowserWindow, CheckIcon, Tag } from "../parts";
import { E, LINES, wt } from "../tl";

const CARD_W = 540;
const XS = [110, 690, 1270];

const Col: React.FC<{
  i: number;
  t0: number;
  icon: ReactNode;
  title: string;
  sub: string;
  children: ReactNode;
}> = ({ i, t0, icon, title, sub, children }) => {
  const t = useT();
  const p = sprT(t, t0 - 0.2, { damping: 14, stiffness: 120 });
  const out = ease(t, LINES.g4.t - 0.2, LINES.g4.t + 0.5);
  if (p <= 0.001 || out >= 1) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: XS[i],
        top: 190,
        width: CARD_W,
        height: 700,
        borderRadius: 36,
        background: C.paper,
        padding: 40,
        boxSizing: "border-box",
        fontFamily: FONT_SANS,
        boxShadow: ELEV.md,
        opacity: clamp01(p * 1.6) * (1 - out),
        scale: mix(0.92, 1, p) * (1 - out * 0.06),
        translate: `0px ${(1 - p) * 70 + out * 30}px`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
        <div style={{ width: 96, height: 96, borderRadius: 26, background: `linear-gradient(135deg, ${C.orangeLight}, ${C.orange})`, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 12px 26px rgba(255,106,31,0.3)" }}>
          {icon}
        </div>
        <div style={{ fontWeight: 700, fontSize: 48, color: C.ink, letterSpacing: -1 }}>{title}</div>
      </div>
      <div style={{ fontSize: 36, color: C.soft, marginTop: 22, lineHeight: 1.3 }}>{sub}</div>
      <div style={{ position: "relative", marginTop: 34, height: 360 }}>{children}</div>
    </div>
  );
};

const Reader: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = useT();
  // smooth, non-looping scroll (the old modulo wrapped and could "jump")
  const scroll = Math.max(0, t - t0) * 26;
  const ok = sprT(t, t0 + 1.0, { damping: 12, stiffness: 150 });
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <BrowserWindow width={460} height={340}>
        <div style={{ padding: "24px 28px", translate: `0px ${-scroll}px` }}>
          {Array.from({ length: 30 }, (_, k) => (
            <div key={k} style={{ height: 14, width: `${[96, 88, 100, 70, 92][k % 5]}%`, borderRadius: 7, background: C.hair, marginBottom: 18 }} />
          ))}
        </div>
      </BrowserWindow>
      {ok > 0.01 ? (
        <div style={{ position: "absolute", right: -10, bottom: -14, scale: ok, opacity: clamp01(ok * 1.6) }}>
          <Tag text="NO INTERRUPTIONS" size={20} bg={C.green} />
        </div>
      ) : null}
    </div>
  );
};

const Owner: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = useT();
  const labels = ["New article", "Older article", "Older article"];
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {labels.map((l, i) => {
        const p = sprT(t, t0 + 0.4 + i * 0.35, { damping: 13, stiffness: 140 });
        const chipT = i === 0 ? t0 + 1.2 : wt("g2", "older") + (i - 1) * 0.55;
        const chip = sprT(t, chipT, { damping: 10, stiffness: 170 });
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: 0,
              top: i * 118,
              width: 460,
              height: 100,
              borderRadius: 20,
              background: i === 0 ? C.cream2 : C.cream,
              border: `3px solid ${C.hair}`,
              display: "flex",
              alignItems: "center",
              gap: 18,
              padding: "0 24px",
              boxSizing: "border-box",
              opacity: clamp01(p * 1.6) * (i === 0 ? 1 : 0.8),
              translate: `${(1 - p) * 80}px 0px`,
              scale: mix(0.9, 1, p),
            }}
          >
            <div style={{ width: 60, height: 60, borderRadius: 14, background: "linear-gradient(135deg,#FFD9BD,#E6DEFF)" }} />
            <div style={{ fontWeight: 600, fontSize: 28, color: C.soft }}>{l}</div>
            <div style={{ marginLeft: "auto", scale: chip, opacity: clamp01(chip * 1.6) }}>
              <Tag text="+ VALUE" size={16} bg={C.orange} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

const Business: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = useT();
  const card = sprT(t, E.gInterest + 0.3, { damping: 12, stiffness: 150 });
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <div style={{ position: "absolute", left: 230, top: 150 }}>
        {[250, 170, 90].map((d, i) => {
          const p = sprT(t, t0 + 0.4 + i * 0.25, { damping: 14, stiffness: 120 });
          return (
            <div
              key={d}
              style={{
                position: "absolute",
                left: -d,
                top: -d,
                width: d * 2,
                height: d * 2,
                borderRadius: "50%",
                background: i % 2 === 0 ? "rgba(255,106,31,0.14)" : "rgba(255,106,31,0.28)",
                border: `3px solid rgba(255,106,31,0.5)`,
                scale: p,
                opacity: clamp01(p * 2),
              }}
            />
          );
        })}
        <div style={{ position: "absolute", left: -26, top: -26, width: 52, height: 52, borderRadius: 26, background: C.orange }} />
        <Ring t0={E.gInterest} size={560} dur={1.0} width={8} />
        <div style={{ position: "absolute", left: -70, top: -220, scale: card, opacity: clamp01(card * 1.6), transformOrigin: "50% 100%" }}>
          <div style={{ width: 150, height: 110, borderRadius: 20, background: `linear-gradient(160deg, ${C.navy2}, ${C.navy})`, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 18px 40px rgba(9,3,22,0.35)" }}>
            <ShopIcon size={58} />
          </div>
        </div>
      </div>
    </div>
  );
};

const Finale: React.FC = () => {
  const t = useT();
  const a = LINES.g4.t - 0.1;
  const o = ease(t, a, a + 0.6);
  if (o <= 0.01) return null;
  const win = sprT(t, a + 0.1, { damping: 16, stiffness: 90 });
  const ann = wt("g4", "annoying");
  const strike = ease(t, ann, ann + 0.4);
  const useful = sprT(t, E.gUseful, { damping: 10, stiffness: 160 });
  const card = sprT(t, a + 0.9, { damping: 11, stiffness: 150 });
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div style={{ position: "absolute", left: 360, top: 160, scale: mix(0.94, 1, win), translate: `0px ${(1 - win) * 60}px` }}>
        <BrowserWindow width={1200} height={600}>
          <Article2 fontSize={40} pad={60} hotel={1} beatHotel hotelOverlay={<AdCard p={card} width={600} shift={-20} />} />
        </BrowserWindow>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 850, display: "flex", justifyContent: "center", gap: 70, alignItems: "center", fontFamily: FONT_SANS }}>
        <div style={{ position: "relative", fontWeight: 700, fontSize: 80, color: C.red, opacity: 0.85 - strike * 0.4, letterSpacing: -2 }}>
          Annoying
          <div style={{ position: "absolute", left: -8, top: "54%", height: 10, width: `${strike * 108}%`, background: C.red, borderRadius: 6 }} />
        </div>
        <div style={{ fontSize: 60, color: C.muted }}>→</div>
        <div style={{ fontWeight: 700, fontSize: 96, color: C.green, scale: mix(0.6, 1, useful), opacity: clamp01(useful * 1.6), letterSpacing: -3, display: "flex", alignItems: "center", gap: 18 }}>
          Useful
          <span style={{ width: 66, height: 66, borderRadius: 33, background: C.green, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            <CheckIcon size={40} />
          </span>
        </div>
      </div>
      <div style={{ position: "absolute", left: 960, top: 300 }}>
        <Burst t0={E.gUseful} count={14} radius={640} />
      </div>
    </AbsoluteFill>
  );
};

export const Gain: React.FC = () => (
  <AbsoluteFill>
    <Bg mode="light" />
    <Chapter text="WHAT EVERYONE GAINS" t0={E.gReader - 0.6} t1={LINES.g4.t + 3.5} />
    <Col i={0} t0={E.gReader} icon={<PersonIcon size={56} />} title="Reader" sub="Reading isn't interrupted">
      <Reader t0={E.gReader} />
    </Col>
    <Col i={1} t0={E.gOwner} icon={<SiteIcon size={56} />} title="Website owner" sub="More value from existing articles">
      <Owner t0={E.gOwner} />
    </Col>
    <Col i={2} t0={E.gBiz} icon={<ShopIcon size={56} />} title="Business" sub="Shown where interest already exists">
      <Business t0={E.gBiz} />
    </Col>
    <Finale />
  </AbsoluteFill>
);
