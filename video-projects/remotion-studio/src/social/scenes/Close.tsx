import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { Burst, Ring, clamp01, mix, sprT, useT } from "../../explainer3/kit";
import { Logo } from "../../explainer3/parts";
import { SBg, snap } from "../kit";
import { E } from "../tl";

const LINES2 = [["Advertising", "becomes"], ["part", "of", "the", "article."]];

/** End card: logo hit, tagline, CTA button (one shine sweep) and URL. Holds still at the end. */
export const Close: React.FC = () => {
  const t = useT();
  const hit = E.closeLogo;
  const logo = sprT(t, hit - 0.04, { damping: 9 });
  const btn = snap(t, E.action - 0.25, 0.5);
  const shine = (t - (E.action + 0.35)) / 0.8;
  const url = snap(t, E.url, 0.45);
  return (
    <AbsoluteFill>
      <SBg mode="warm" />
      <div style={{ position: "absolute", left: 540, top: 640 }}>
        <Ring t0={hit} size={2000} dur={1.0} color={C.orange} width={14} />
        <Burst t0={hit} count={14} radius={560} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 540 - 430,
          top: 640 - 107,
          scale: mix(0.5, 1, logo),
          opacity: Math.min(1, logo * 2.5),
          filter: "drop-shadow(0 26px 44px rgba(28,21,56,0.22))",
        }}
      >
        <Logo width={860} />
      </div>
      {/* two balanced, centred lines (no orphan word); each line rises as one unit */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 830,
          textAlign: "center",
          fontFamily: FONT_SANS,
          fontWeight: 700,
          fontSize: 66,
          letterSpacing: -1.5,
          lineHeight: 1.15,
          color: C.ink,
        }}
      >
        {LINES2.map((ln, i) => {
          const p = ease(t, hit + 0.45 + i * 0.15, hit + 1.0 + i * 0.15);
          return (
            <div key={i} style={{ opacity: p, translate: `0px ${(1 - p) * 24}px` }}>
              {ln.map((w, j) => (
                <span key={j} style={{ color: w === "part" ? C.orange : undefined }}>
                  {j ? " " : ""}
                  {w}
                </span>
              ))}
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          left: 540,
          top: 1130,
          translate: "-50% 0px",
          opacity: clamp01(btn * 2),
          scale: mix(0.7, 1, btn),
        }}
      >
        <div
          style={{
            position: "relative",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            gap: 20,
            padding: "30px 56px",
            borderRadius: 70,
            background: `linear-gradient(135deg, ${C.orangeLight}, ${C.orangeDeep})`,
            boxShadow: "0 24px 50px rgba(232,91,24,0.4)",
            fontFamily: FONT_SANS,
            fontWeight: 700,
            fontSize: 54,
            color: "#fff",
            whiteSpace: "nowrap",
          }}
        >
          See it in action
          <svg width="46" height="46" viewBox="0 0 24 24" fill="none">
            <path d="M4 12 H19 M13 6 L19 12 L13 18" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {shine > 0 && shine < 1 ? (
            <div
              style={{
                position: "absolute",
                top: -40,
                bottom: -40,
                width: 120,
                left: mix(-200, 700, shine),
                rotate: "20deg",
                background: "linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.55), rgba(255,255,255,0))",
              }}
            />
          ) : null}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 1320,
          textAlign: "center",
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 50,
          letterSpacing: 2,
          color: C.ink,
          opacity: clamp01(url * 2),
          translate: `0px ${(1 - url) * 24}px`,
        }}
      >
        adsintxt.com
      </div>
    </AbsoluteFill>
  );
};
