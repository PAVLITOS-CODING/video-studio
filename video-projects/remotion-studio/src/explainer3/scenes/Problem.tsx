import { AbsoluteFill, Easing, interpolate } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { Bg, Camera, ELEV, Ring, clamp01, mix, sprT, useT } from "../kit";
import { Article2, BrowserWindow, Pointer } from "../parts";
import { AD_POPS, E, LINES } from "../tl";

const WIN = { left: 280, top: 170, w: 1360, h: 640 };
const CHROME = 56;
// banner + tiny X in window-content coordinates
const BANNER = { x: 300, y: 130, w: 760, h: 300 };
const X_POS = { x: BANNER.x + BANNER.w - 28, y: BANNER.y + 26 }; // centre of the ✕ button
const X_SCREEN = { x: WIN.left + X_POS.x, y: WIN.top + CHROME + X_POS.y };

const STICKERS = [
  { x: 40, y: 330, w: 380, h: 150, text: "FREE!", c: ["#FFB020", "#FF5A5F"], rot: -6 },
  { x: 900, y: 330, w: 400, h: 150, text: "WIN A PRIZE", c: ["#00C2A8", "#2E7DFF"], rot: 5 },
  { x: 60, y: 60, w: 340, h: 140, text: "BUY NOW", c: ["#FF4F8B", "#FF8C4A"], rot: -4 },
  { x: 930, y: 40, w: 340, h: 140, text: "HOT DEALS", c: ["#7B61FF", "#C44DFF"], rot: 6 },
];

const Stickers: React.FC = () => {
  const t = useT();
  return (
    <>
      {STICKERS.map((s, i) => {
        const p = sprT(t, AD_POPS[i] ?? 8 + i, { damping: 10 });
        const exit = ease(t, LINES.b3.t - 0.7 + i * 0.1, LINES.b3.t - 0.3 + i * 0.1);
        if (p <= 0.001 || exit >= 1) return null;
        const dir = i % 2 === 0 ? -1 : 1;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: s.x,
              top: s.y,
              width: s.w,
              height: s.h,
              borderRadius: 22,
              background: `linear-gradient(135deg, ${s.c[0]}, ${s.c[1]})`,
              color: "#fff",
              fontFamily: FONT_SANS,
              fontWeight: 700,
              fontSize: s.h * 0.4,
              letterSpacing: -1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: ELEV.md,
              rotate: `${s.rot + exit * dir * 20}deg`,
              scale: mix(0.2, 1, p) * (1 - exit * 0.4),
              translate: `${exit * dir * 700}px 0px`,
              opacity: clamp01(p * 2) * (1 - exit),
            }}
          >
            {s.text}
          </div>
        );
      })}
    </>
  );
};

const MainBanner: React.FC = () => {
  const t = useT();
  const slam = E.slam;
  const p = sprT(t, slam, { damping: 9 });
  const dt = t - slam;
  const kick = dt > 0 && dt < 0.6 ? 14 * Math.pow(1 - dt / 0.6, 3) : 0;
  const ex = ease(t, E.xClick + 0.1, E.xClick + 0.55);
  if (p <= 0.001 || ex >= 1) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: BANNER.x,
        top: BANNER.y,
        width: BANNER.w,
        height: BANNER.h,
        borderRadius: 24,
        background: "linear-gradient(135deg,#6C4DF0,#E0457B)",
        boxShadow: ELEV.lg,
        fontFamily: FONT_SANS,
        color: "#fff",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        opacity: clamp01(p * 3) * (1 - ex),
        scale: mix(2.6, 1, p) * (1 - ex * 0.5),
        rotate: `${ex * -14}deg`,
        translate: `0px ${kick + ex * -60}px`,
        zIndex: 5,
      }}
    >
      <div style={{ fontWeight: 700, fontSize: 96, letterSpacing: -3, whiteSpace: "nowrap" }}>50% DISCOUNT</div>
      <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 22, letterSpacing: 2, marginTop: 8, opacity: 0.85 }}>
        IRRELEVANT ADVERTISEMENT
      </div>
      <div
        style={{
          position: "absolute",
          right: 14,
          top: 12,
          width: 28,
          height: 28,
          borderRadius: 14,
          background: "rgba(255,255,255,0.28)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 17,
          fontWeight: 700,
          lineHeight: 1,
        }}
      >
        ✕
      </div>
    </div>
  );
};

const HuntCursor: React.FC = () => {
  const t = useT();
  const t0 = LINES.b3.t + 0.1;
  const keys = [t0, t0 + 0.5, t0 + 0.9, t0 + 1.3, E.xClick - 0.2];
  const opts = {
    extrapolateLeft: "clamp" as const,
    extrapolateRight: "clamp" as const,
    easing: Easing.inOut(Easing.quad),
  };
  const x = interpolate(t, keys, [1250, 720, 520, 900, X_POS.x], opts);
  const y = interpolate(t, keys, [520, 430, 280, 230, X_POS.y], opts);
  return (
    <Pointer
      x={x}
      y={y}
      clickAt={E.xClick}
      opacity={ease(t, t0 - 0.1, t0 + 0.1) * (1 - ease(t, E.xClick + 0.5, E.xClick + 0.8))}
    />
  );
};

export const Problem: React.FC = () => {
  const t = useT();
  const slam = E.slam;
  const winSpr = sprT(t, 0.15, { damping: 18 });
  const dimIn = ease(t, slam, slam + 0.4) * (1 - ease(t, E.xClick + 0.2, E.xClick + 0.8));
  const flash = t >= slam && t < slam + 0.22 ? (1 - (t - slam) / 0.22) * 0.9 : 0;
  const vignette = ease(t, 5.6, 6.9, 0, 0.4) * (1 - ease(t, slam, slam + 0.3));
  // one ring on the ✕ while it is being hunted; centred exactly on the ✕ button
  const ring = ease(t, E.xClick - 1.1, E.xClick - 0.7) * (1 - ease(t, E.xClick + 0.1, E.xClick + 0.35));
  const zoom = { x: 960 - X_SCREEN.x, y: 540 - X_SCREEN.y };
  const zIn = LINES.b3.t + 0.5;
  return (
    <AbsoluteFill>
      <Bg mode="light" />
      <Camera
        keys={[
          { t: 0, s: 1 },
          { t: 6.1, s: 1 },
          { t: slam, s: 1.06 },
          { t: slam + 0.8, s: 1.0 },
        ]}
      >
        <Camera
          origin={`${X_SCREEN.x}px ${X_SCREEN.y}px`}
          keys={[
            { t: 0, s: 1 },
            { t: zIn, s: 1 },
            { t: E.xClick - 0.55, s: 2.4, ...zoom },
            { t: E.xClick + 0.45, s: 2.4, ...zoom },
            { t: E.xClick + 1.3, s: 1, x: 0, y: 0 },
          ]}
        >
          <div
            style={{
              position: "absolute",
              left: WIN.left,
              top: WIN.top,
              opacity: ease(t, 0.15, 1.5),
              translate: `0px ${(1 - winSpr) * 110}px`,
            }}
          >
            <BrowserWindow width={WIN.w} height={WIN.h}>
              <Article2 fontSize={40} t0={0.5} />
              <div style={{ position: "absolute", inset: 0, background: `rgba(28,21,56,${0.24 * dimIn})` }} />
              <Stickers />
              <MainBanner />
              {ring > 0.01 ? (
                <div
                  style={{
                    position: "absolute",
                    left: X_POS.x - 38,
                    top: X_POS.y - 38,
                    width: 76,
                    height: 76,
                    borderRadius: "50%",
                    border: `4px solid ${C.orange}`,
                    boxSizing: "border-box",
                    opacity: ring,
                    zIndex: 11,
                  }}
                />
              ) : null}
              <HuntCursor />
              <div style={{ position: "absolute", left: BANNER.x + BANNER.w / 2, top: BANNER.y + BANNER.h / 2 }}>
                <Ring t0={slam} size={1400} dur={0.9} color="#fff" width={12} />
              </div>
            </BrowserWindow>
          </div>
        </Camera>
      </Camera>
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(28,21,56,${vignette}) 100%)`,
          pointerEvents: "none",
        }}
      />
      {flash > 0 ? <AbsoluteFill style={{ background: "#fff", opacity: flash, pointerEvents: "none" }} /> : null}
    </AbsoluteFill>
  );
};
