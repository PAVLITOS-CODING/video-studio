import { AbsoluteFill, Easing, interpolate } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { Bg, Camera, Chapter, ELEV, Ring, clamp01, mix, sprT, useT } from "../kit";
import { Article2, BrowserWindow, Pointer, Tag } from "../parts";
import { AD_POPS, E, LINES, wt } from "../tl";

const WIN = { left: 280, top: 170, w: 1360, h: 640 };
const CHROME = 56;
// banner + tiny X in window-content coordinates
const BANNER = { x: 300, y: 130, w: 760, h: 300 };
const X_POS = { x: BANNER.x + BANNER.w - 28, y: BANNER.y + 26 };
// the same point in screen coordinates (used as the zoom origin)
const X_SCREEN = { x: WIN.left + X_POS.x, y: WIN.top + CHROME + X_POS.y };

const STICKERS = [
  { x: 40, y: 330, w: 380, h: 150, text: "FREE!", c: ["#FFB020", "#FF5A5F"], rot: -6 },
  { x: 900, y: 330, w: 400, h: 150, text: "WIN A PRIZE", c: ["#00C2A8", "#2E7DFF"], rot: 5 },
  { x: 60, y: 60, w: 340, h: 140, text: "BUY NOW", c: ["#FF4F8B", "#FF8C4A"], rot: -4 },
  { x: 930, y: 40, w: 340, h: 140, text: "HOT DEALS", c: ["#7B61FF", "#C44DFF"], rot: 6 },
  { x: 500, y: 430, w: 420, h: 130, text: "LIMITED OFFER", c: ["#FF3D3D", "#FF9F1C"], rot: -2 },
  { x: 430, y: 20, w: 300, h: 110, text: "CLICK HERE", c: ["#2ECC71", "#1ABC9C"], rot: 3 },
  { x: 760, y: 440, w: 300, h: 110, text: "SALE -70%", c: ["#FF6A1F", "#E0457B"], rot: -5 },
];

const Stickers: React.FC = () => {
  const t = useT();
  return (
    <>
      {STICKERS.map((s, i) => {
        const p = sprT(t, AD_POPS[i] ?? 8 + i, { damping: 10, stiffness: 190 });
        const exit = ease(t, 14.6 + i * 0.14, 15.0 + i * 0.14);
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
              boxShadow: "0 18px 40px rgba(28,21,56,0.35)",
              rotate: `${s.rot + exit * dir * 25}deg`,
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
  const p = sprT(t, slam, { damping: 9, stiffness: 190, mass: 0.8 });
  const dt = t - slam;
  // one smooth downward kick on impact that settles exactly (no oscillating shake)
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
      <div
        style={{
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 22,
          letterSpacing: 2,
          marginTop: 8,
          opacity: 0.85,
        }}
      >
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
  const t0 = LINES.b3.t + 0.2;
  const keys = [t0, t0 + 0.8, t0 + 1.5, t0 + 2.2, E.xTiny + 1.45];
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
      opacity={ease(t, t0 - 0.2, t0 + 0.1) * (1 - ease(t, E.xClick + 0.5, E.xClick + 0.8))}
    />
  );
};

export const Problem: React.FC = () => {
  const t = useT();
  const slam = E.slam;
  const win = ease(t, 0.15, 1.5);
  const winSpr = sprT(t, 0.15, { damping: 18, stiffness: 90 });
  const dimIn = ease(t, slam, slam + 0.4) * (1 - ease(t, E.xClick + 0.2, E.xClick + 0.8));
  const flash = t >= slam && t < slam + 0.22 ? (1 - (t - slam) / 0.22) * 0.9 : 0;
  const vignette = ease(t, 5.6, 6.9, 0, 0.4) * (1 - ease(t, slam, slam + 0.3));
  const scrollP = ease(t, 3.4, 6.6, 0, 34);
  const bar = ease(t, 1.5, 6.6, 0, 0.32) + ease(t, E.xClick, E.xClick + 1.2, 0, 0.18);
  const showXLabel = ease(t, E.xTiny + 0.9, E.xTiny + 1.3) * (1 - ease(t, E.xClick + 0.1, E.xClick + 0.4));
  const blur = ease(t, slam + 0.3, slam + 1.2, 0, 2.5) * (1 - ease(t, 14.6, 15.4));
  // "the words you came to read" outline
  const wordsT = wt("b2", "words");
  const outline = ease(t, wordsT, wordsT + 0.4) * (1 - ease(t, 15.2, 15.7));

  return (
    <AbsoluteFill>
      <Bg mode="light" />
      <Chapter text="THE PROBLEM" t0={0.9} t1={6.2} />
      <Camera
        keys={[
          { t: 0, s: 1 },
          { t: 6.1, s: 1 },
          { t: slam, s: 1.06 },
          { t: slam + 0.8, s: 1.0 },
          { t: 20.6, s: 1.0 },
        ]}
      >
        <Camera
          origin={`${X_SCREEN.x}px ${X_SCREEN.y}px`}
          keys={[
            { t: 0, s: 1 },
            { t: E.xTiny - 0.2, s: 1 },
            { t: E.xTiny + 1.1, s: 2.4, x: 960 - X_SCREEN.x, y: 540 - X_SCREEN.y },
            { t: E.xClick + 0.45, s: 2.4, x: 960 - X_SCREEN.x, y: 540 - X_SCREEN.y },
            { t: E.xClick + 1.3, s: 1, x: 0, y: 0 },
          ]}
        >
          <div
            style={{
              position: "absolute",
              left: WIN.left,
              top: WIN.top,
              opacity: win,
              translate: `0px ${(1 - winSpr) * 110}px`,
            }}
          >
            <BrowserWindow width={WIN.w} height={WIN.h}>
              <div style={{ filter: blur > 0.1 ? `blur(${blur}px)` : undefined }}>
                <Article2 fontSize={40} t0={0.5} scroll={scrollP} />
              </div>
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  height: 6,
                  width: `${bar * 100}%`,
                  background: C.orange,
                }}
              />
              {outline > 0.01 ? (
                <div
                  style={{
                    position: "absolute",
                    left: 48,
                    top: 392,
                    width: 960,
                    height: 150,
                    borderRadius: 18,
                    border: `4px dashed ${C.red}`,
                    opacity: outline * 0.85,
                    zIndex: 6,
                  }}
                />
              ) : null}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: `rgba(28,21,56,${0.24 * dimIn})`,
                }}
              />
              <Stickers />
              <MainBanner />
              {showXLabel > 0.01 ? (
                <div
                  style={{
                    position: "absolute",
                    left: X_POS.x + 40,
                    top: X_POS.y + 36,
                    opacity: showXLabel,
                    zIndex: 12,
                  }}
                >
                  <Tag text="THE TINY ✕" size={17} bg={C.ink} />
                </div>
              ) : null}
              {showXLabel > 0.01 ? (
                <div
                  style={{
                    position: "absolute",
                    left: X_POS.x - 38,
                    top: X_POS.y - 38,
                    width: 76,
                    height: 76,
                    borderRadius: "50%",
                    border: `4px solid ${C.orange}`,
                    opacity: showXLabel * 0.9,
                    zIndex: 11,
                  }}
                />
              ) : null}
              <HuntCursor />
              <div style={{ position: "absolute", left: BANNER.x + BANNER.w / 2, top: BANNER.y + BANNER.h / 2 }}>
                <Ring t0={slam} size={1500} dur={0.9} color="#fff" width={14} />
                <Ring t0={slam + 0.08} size={1000} dur={0.8} color={C.orange} width={8} />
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
      {flash > 0 ? (
        <AbsoluteFill style={{ background: "#fff", opacity: flash, pointerEvents: "none" }} />
      ) : null}
    </AbsoluteFill>
  );
};
