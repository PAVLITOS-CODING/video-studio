import type { CSSProperties, ReactNode } from "react";
import { Img, interpolateColors, staticFile } from "remotion";
import { ease } from "../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../explainer/theme";
import { BedIcon } from "../explainer/ui";
import { ELEV, clamp01, mix, sprT, useT } from "./kit";

/* ------------------------------------------------------------------ */
/* real logo (brand-assets/logo-intxt-sm.png, upscaled 5x)             */
/* ------------------------------------------------------------------ */

export const Logo: React.FC<{ width: number; style?: CSSProperties }> = ({
  width,
  style,
}) => (
  <Img
    src={staticFile("brand/logo.png")}
    style={{ width, height: width / 4.02, display: "block", ...style }}
  />
);

/* ------------------------------------------------------------------ */
/* keyword + article                                                   */
/* ------------------------------------------------------------------ */

/**
 * The one visual idea of the video: orange text + underline + soft highlight.
 * Fades in once and then stays perfectly still (no beat pulsing, no breathing glow).
 */
export const Keyword2: React.FC<{
  amount: number;
  beat?: boolean; // kept for call-site compatibility; intentionally ignored
  overlay?: ReactNode;
  children: ReactNode;
}> = ({ amount, overlay, children }) => (
  <span
    style={{
      position: "relative",
      display: "inline-block",
      padding: "0 5px",
      margin: "0 -5px",
      borderRadius: 8,
      color: interpolateColors(amount, [0, 1], [C.soft, C.orange]),
      fontWeight: 400,
      background: `rgba(255,106,31,${0.15 * amount})`,
      boxShadow: `inset 0 -4px 0 rgba(255,106,31,${amount}), 0 0 ${28 * amount}px rgba(255,106,31,${
        0.28 * amount
      })`,
    }}
  >
    {children}
    {overlay}
  </span>
);

/* ------------------------------------------------------------------ */
/* browser window (refined: hairline border + layered elevation)       */
/* ------------------------------------------------------------------ */

const WIN_CHROME = 56;

export const BrowserWindow: React.FC<{
  width: number;
  height: number;
  domain?: string;
  children?: ReactNode;
  style?: CSSProperties;
}> = ({ width, height, domain = "dailytravel.example", children, style }) => (
  <div
    style={{
      width,
      height,
      borderRadius: 22,
      background: C.paper,
      border: "1px solid rgba(28,21,56,0.07)",
      boxSizing: "border-box",
      boxShadow: ELEV.lg,
      overflow: "hidden",
      position: "relative",
      ...style,
    }}
  >
    <div
      style={{
        height: WIN_CHROME,
        background: "linear-gradient(180deg,#FFF3E7,#FFEFE0)",
        borderBottom: "1px solid rgba(28,21,56,0.07)",
        display: "flex",
        alignItems: "center",
        padding: "0 22px",
        gap: 10,
      }}
    >
      {["#F2C9B3", "#F2DCB3", "#D9D2F2"].map((c) => (
        <div key={c} style={{ width: 14, height: 14, borderRadius: 7, background: c }} />
      ))}
      <div
        style={{
          marginLeft: 22,
          height: 32,
          padding: "0 22px",
          borderRadius: 16,
          background: "rgba(255,255,255,0.85)",
          border: "1px solid rgba(28,21,56,0.05)",
          display: "flex",
          alignItems: "center",
          fontFamily: FONT_MONO,
          fontWeight: 500,
          fontSize: 17,
          color: C.muted,
        }}
      >
        {domain}
      </div>
    </div>
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: WIN_CHROME,
        bottom: 0,
        overflow: "hidden",
      }}
    >
      {children}
    </div>
  </div>
);

const TITLE = ["How", "to", "Plan", "Your", "Holiday", "in", "Crete"];

export const Article2: React.FC<{
  fontSize: number;
  heroH?: number;
  pad?: number;
  /** entrance start time (seconds); omit for fully visible */
  t0?: number;
  crete?: number;
  hotel?: number;
  ferry?: number;
  beatHotel?: boolean;
  hotelOverlay?: ReactNode;
  scroll?: number;
}> = ({
  fontSize,
  heroH = 190,
  pad = 60,
  t0,
  crete = 0,
  hotel = 0,
  ferry = 0,
  beatHotel,
  hotelOverlay,
  scroll = 0,
}) => {
  const t = useT();
  const k = (i: number) => (t0 === undefined ? 1 : ease(t, t0 + i, t0 + i + 0.5));
  return (
    <div
      style={{
        padding: `${pad * 0.7}px ${pad}px`,
        fontFamily: FONT_SANS,
        color: C.ink,
        translate: `0px ${-scroll}px`,
      }}
    >
      <div
        style={{
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: fontSize * 0.45,
          letterSpacing: 2,
          color: C.orange,
          opacity: k(0),
        }}
      >
        TRAVEL · GREECE
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          columnGap: fontSize * 0.36,
          fontWeight: 700,
          fontSize: fontSize * 1.45,
          letterSpacing: -fontSize * 0.03,
          lineHeight: 1.15,
          margin: `${fontSize * 0.25}px 0 ${fontSize * 0.5}px`,
        }}
      >
        {TITLE.map((w, i) => (
          <span
            key={i}
            style={{
              opacity: k(0.12 + i * 0.07),
              translate: `0px ${(1 - k(0.12 + i * 0.07)) * 22}px`,
            }}
          >
            {w}
          </span>
        ))}
      </div>
      <div
        style={{
          height: heroH,
          borderRadius: 16,
          overflow: "hidden",
          background: "linear-gradient(135deg,#FFD9BD 0%,#E6DEFF 100%)",
          marginBottom: fontSize * 0.7,
          position: "relative",
          clipPath: `inset(0 ${(1 - k(0.5)) * 100}% 0 0 round 16px)`,
        }}
      >
        <svg
          width="100%"
          height="100%"
          viewBox="0 0 1000 200"
          preserveAspectRatio="xMidYMid slice"
        >
          <circle cx="760" cy="70" r="46" fill="#FF8C4A" opacity="0.85" />
          <path
            d="M0 170 Q 180 90 360 150 T 720 130 T 1000 150 V200 H0 Z"
            fill="#8D78F6"
            opacity="0.35"
          />
          <path
            d="M0 190 Q 240 130 480 175 T 1000 170 V200 H0 Z"
            fill="#8D78F6"
            opacity="0.5"
          />
        </svg>
      </div>
      <div
        style={{
          fontSize,
          lineHeight: 1.5,
          color: C.soft,
          whiteSpace: "nowrap",
          opacity: k(0.9),
        }}
      >
        <div>
          Planning a trip to <Keyword2 amount={crete}>Crete</Keyword2>? Start with a{" "}
          <Keyword2 amount={hotel} beat={beatHotel} overlay={hotelOverlay}>
            hotel
          </Keyword2>
          ,
        </div>
        <div>
          then look for <Keyword2 amount={ferry}>ferry tickets</Keyword2> to reach the
          island.
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* ad pop-up (generic) and mini ad                                     */
/* ------------------------------------------------------------------ */

export const AdCard: React.FC<{
  p: number;
  width?: number;
  shift?: number;
  scale?: number;
  title?: string;
  sub?: string;
  icon?: ReactNode;
  anchor?: "above" | "none";
  style?: CSSProperties;
}> = ({
  p,
  width = 560,
  shift = 0,
  scale = 1,
  title = "Find a Hotel in Crete",
  sub = "Related to the word “hotel”",
  icon,
  anchor = "above",
  style,
}) => {
  if (p <= 0.001) return null;
  const s = (0.82 + 0.18 * p) * scale;
  const pos: CSSProperties =
    anchor === "above"
      ? {
          position: "absolute",
          bottom: "100%",
          left: "50%",
          marginBottom: 20,
          translate: `${-width / 2 + shift}px ${(1 - p) * 18}px`,
          transformOrigin: `${width / 2 - shift}px 100%`,
          zIndex: 8,
        }
      : { translate: `0px ${(1 - p) * 18}px` };
  return (
    <div style={{ width, scale: s, opacity: clamp01(p * 1.8), ...pos, ...style }}>
      <div
        style={{
          background: `linear-gradient(160deg, ${C.navy2}, ${C.navy})`,
          borderRadius: 22,
          padding: `${22 * scale}px ${26 * scale}px`,
          display: "flex",
          gap: 22 * scale,
          alignItems: "center",
          boxShadow: "0 28px 60px rgba(9,3,22,0.38)",
          fontFamily: FONT_SANS,
          whiteSpace: "normal",
        }}
      >
        <div
          style={{
            width: 72 * scale,
            height: 72 * scale,
            flexShrink: 0,
            borderRadius: 18,
            background: "linear-gradient(135deg,#FF8C4A,#FF4F8B)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {icon ?? <BedIcon color="#fff" size={40 * scale} />}
        </div>
        <div style={{ textAlign: "left" }}>
          <div
            style={{
              fontFamily: FONT_MONO,
              fontWeight: 600,
              fontSize: 15 * scale,
              letterSpacing: 1.5,
              color: C.orangeLight,
              marginBottom: 6,
            }}
          >
            AD · RELEVANT ADVERTISEMENT
          </div>
          <div
            style={{
              fontWeight: 700,
              fontSize: 34 * scale,
              color: C.cream,
              lineHeight: 1.15,
            }}
          >
            {title}
          </div>
          <div style={{ fontSize: 20 * scale, color: "#9FB3CC", marginTop: 6 }}>
            {sub}
          </div>
        </div>
      </div>
      {anchor === "above" ? (
        <div
          style={{
            position: "absolute",
            bottom: -11,
            left: width / 2 - shift - 12,
            width: 24,
            height: 24,
            background: C.navy,
            rotate: "45deg",
          }}
        />
      ) : null}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* cursor with ripple (time based)                                     */
/* ------------------------------------------------------------------ */

export const Pointer: React.FC<{
  x: number;
  y: number;
  clickAt?: number;
  opacity?: number;
  /** expanding click ring; off by default (it never wraps a word cleanly) */
  ripple?: boolean;
}> = ({ x, y, clickAt, opacity = 1, ripple = false }) => {
  const t = useT();
  const rp = clickAt === undefined || !ripple ? -1 : (t - clickAt) / 0.7;
  // a single smooth press-and-release (no hard 0.86 -> 1 step)
  const pr = clickAt === undefined ? 0 : (t - clickAt) / 0.3;
  const press = pr > 0 && pr < 1 ? 1 - 0.12 * Math.sin(Math.PI * pr) : 1;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 0,
        height: 0,
        zIndex: 30,
        opacity,
      }}
    >
      {rp > 0 && rp < 1 ? (
        <div
          style={{
            position: "absolute",
            left: -(14 + 50 * rp),
            top: -(14 + 50 * rp),
            width: 28 + 100 * rp,
            height: 28 + 100 * rp,
            borderRadius: "50%",
            border: `5px solid ${C.orange}`,
            opacity: 1 - rp,
          }}
        />
      ) : null}
      <svg
        width="44"
        height="44"
        viewBox="0 0 24 34"
        style={{ position: "absolute", left: -2, top: -2, scale: press }}
      >
        <path
          d="M2 2 L2 26 L8.5 20.5 L13 31 L18 29 L13.5 18.5 L22 18.5 Z"
          fill={C.ink}
          stroke="#fff"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* icons used by several scenes                                        */
/* ------------------------------------------------------------------ */

export const FaceIcon: React.FC<{ mood: number; size?: number; color?: string }> = ({
  mood,
  size = 90,
  color = "#fff",
}) => (
  // mood 0 = smile, 1 = frustrated
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <circle cx="32" cy="32" r="27" stroke={color} strokeWidth="5" />
    <circle cx="23" cy={mix(26, 28, mood)} r="3.4" fill={color} />
    <circle cx="41" cy={mix(26, 28, mood)} r="3.4" fill={color} />
    <path
      d={`M20 ${mix(40, 45, mood)} Q32 ${mix(51, 38, mood)} 44 ${mix(40, 45, mood)}`}
      stroke={color}
      strokeWidth="5"
      strokeLinecap="round"
      fill="none"
    />
    {mood > 0.4 ? (
      <>
        <path d="M15 18 L27 22" stroke={color} strokeWidth="4" strokeLinecap="round" />
        <path d="M49 18 L37 22" stroke={color} strokeWidth="4" strokeLinecap="round" />
      </>
    ) : null}
  </svg>
);

export const EyeIcon: React.FC<{ closed: number; size?: number; color?: string }> = ({
  closed,
  size = 90,
  color = "#fff",
}) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <path
      d={`M6 32 Q32 ${mix(6, 30, closed)} 58 32 Q32 ${mix(58, 34, closed)} 6 32Z`}
      stroke={color}
      strokeWidth="5"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="32" r={mix(9, 0, closed)} fill={color} />
    {closed > 0.7 ? (
      <path d="M10 54 L54 10" stroke={color} strokeWidth="5" strokeLinecap="round" />
    ) : null}
  </svg>
);

export const TrendDown: React.FC<{ p: number; size?: number; color?: string }> = ({
  p,
  size = 90,
  color = "#fff",
}) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <path d="M8 10 V54 H56" stroke={color} strokeWidth="5" strokeLinecap="round" />
    <path
      d="M14 18 L28 30 L38 26 L54 48"
      stroke={color}
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray="80"
      strokeDashoffset={80 * (1 - clamp01(p))}
    />
  </svg>
);

export const CheckIcon: React.FC<{ size?: number; color?: string }> = ({
  size = 40,
  color = "#fff",
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M4 12.5 L9.5 18 L20 6"
      stroke={color}
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const CrossIcon: React.FC<{ size?: number; color?: string }> = ({
  size = 40,
  color = "#fff",
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M5 5 L19 19 M19 5 L5 19" stroke={color} strokeWidth="3.4" strokeLinecap="round" />
  </svg>
);

/** Pill label used for annotations. */
export const Tag: React.FC<{
  text: string;
  color?: string;
  bg?: string;
  size?: number;
  style?: CSSProperties;
}> = ({ text, color = "#fff", bg = C.orange, size = 26, style }) => (
  <div
    style={{
      display: "inline-block",
      fontFamily: FONT_MONO,
      fontWeight: 600,
      fontSize: size,
      letterSpacing: 2,
      color,
      background: bg,
      padding: `${size * 0.35}px ${size * 0.8}px`,
      borderRadius: 40,
      boxShadow: "0 10px 24px rgba(28,21,56,0.18)",
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {text}
  </div>
);

export { sprT };
