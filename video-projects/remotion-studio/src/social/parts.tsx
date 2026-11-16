import type { ReactNode } from "react";
import { ease } from "../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../explainer/theme";
import { useT } from "../explainer3/kit";
import { Keyword2 } from "../explainer3/parts";

/** Vertical (phone) article. Lines are broken by hand so keyword positions are predictable. */
export const ArticleV: React.FC<{
  crete?: number;
  hotel?: number;
  ferry?: number;
  hotelOverlay?: ReactNode;
  fontSize?: number;
  heroH?: number;
  t0?: number;
}> = ({ crete = 0, hotel = 0, ferry = 0, hotelOverlay, fontSize = 46, heroH = 330, t0 }) => {
  const t = useT();
  const k = (d: number) => (t0 === undefined ? 1 : ease(t, t0 + d, t0 + d + 0.45));
  return (
    <div style={{ padding: "40px 50px", fontFamily: FONT_SANS, color: C.ink }}>
      <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 24, letterSpacing: 3, color: C.orange, opacity: k(0) }}>
        TRAVEL · GREECE
      </div>
      <div
        style={{
          fontWeight: 700,
          fontSize: 66,
          letterSpacing: -2,
          lineHeight: 1.08,
          margin: "14px 0 30px",
          opacity: k(0.08),
          translate: `0px ${(1 - k(0.08)) * 20}px`,
        }}
      >
        How to Plan Your Holiday in Crete
      </div>
      <div
        style={{
          height: heroH,
          borderRadius: 22,
          overflow: "hidden",
          background: "linear-gradient(135deg,#FFD2B0 0%,#E3DAFF 100%)",
          marginBottom: 36,
          clipPath: `inset(0 ${(1 - k(0.2)) * 100}% 0 0 round 22px)`,
        }}
      >
        <svg width="100%" height="100%" viewBox="0 0 800 330" preserveAspectRatio="xMidYMid slice">
          <circle cx="600" cy="110" r="62" fill="#FF8C4A" opacity="0.9" />
          <path d="M0 260 Q 160 170 330 230 T 640 210 T 800 225 V330 H0 Z" fill="#8D78F6" opacity="0.35" />
          <path d="M0 300 Q 220 230 430 280 T 800 270 V330 H0 Z" fill="#8D78F6" opacity="0.55" />
          <path d="M120 250 l40 -70 l40 70 z" fill="#fff" opacity="0.6" />
        </svg>
      </div>
      <div style={{ fontSize, lineHeight: 1.55, color: C.soft, whiteSpace: "nowrap", opacity: k(0.3) }}>
        {/* "hotel" is on the first line so its ad card opens over the photo, never over text */}
        <div>
          Start with a{" "}
          <Keyword2 amount={hotel} overlay={hotelOverlay}>
            hotel
          </Keyword2>{" "}
          in <Keyword2 amount={crete}>Crete</Keyword2>,
        </div>
        <div>
          then look for <Keyword2 amount={ferry}>ferry tickets</Keyword2>
        </div>
        <div>to reach the island.</div>
      </div>
      {[96, 88, 92, 70].map((w, i) => (
        <div key={i} style={{ height: 20, width: `${w}%`, borderRadius: 10, background: C.hair, marginTop: 26, opacity: k(0.4) }} />
      ))}
    </div>
  );
};

/** Touch indicator for a phone tap: dot that presses + one expanding ring. */
export const Touch: React.FC<{ at: number; x?: number; y?: number }> = ({ at, x = 0, y = 0 }) => {
  const t = useT();
  const inn = ease(t, at - 0.45, at - 0.1);
  const out = ease(t, at + 0.5, at + 0.8);
  const pr = (t - at) / 0.25;
  const press = pr > 0 && pr < 1 ? 1 - 0.2 * Math.sin(Math.PI * pr) : 1;
  const r = (t - at) / 0.6;
  if (inn <= 0 || out >= 1) return null;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: 0, height: 0, zIndex: 20 }}>
      {r > 0 && r < 1 ? (
        <div
          style={{
            position: "absolute",
            left: -(40 + 60 * r),
            top: -(40 + 60 * r),
            width: 80 + 120 * r,
            height: 80 + 120 * r,
            borderRadius: "50%",
            border: `5px solid ${C.orange}`,
            opacity: 1 - r,
            boxSizing: "border-box",
          }}
        />
      ) : null}
      <div
        style={{
          position: "absolute",
          left: -38,
          top: -38,
          width: 76,
          height: 76,
          borderRadius: 38,
          background: "rgba(255,255,255,0.92)",
          border: "3px solid rgba(28,21,56,0.18)",
          boxShadow: "0 10px 26px rgba(28,21,56,0.3)",
          opacity: inn * (1 - out),
          scale: press * (0.7 + 0.3 * inn),
          boxSizing: "border-box",
        }}
      />
    </div>
  );
};
