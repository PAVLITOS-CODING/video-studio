import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  interpolateColors,
  useCurrentFrame,
} from "remotion";
import { ease } from "./anim";
import { C, FONT_MONO, FONT_SANS } from "./theme";

/* ------------------------------------------------------------------ */
/* Motion wrappers                                                     */
/* ------------------------------------------------------------------ */

export const Rise: React.FC<{
  start: number;
  dur?: number;
  dist?: number;
  style?: CSSProperties;
  children?: ReactNode;
}> = ({ start, dur = 24, dist = 40, style, children }) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        opacity: ease(frame, start, start + dur * 0.7),
        translate: `0px ${ease(frame, start, start + dur, dist, 0)}px`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Backdrop, wordmark, captions                                        */
/* ------------------------------------------------------------------ */

export const Backdrop: React.FC<{ dark?: boolean }> = ({ dark }) => {
  const frame = useCurrentFrame();
  const drift = Math.sin(frame / 70) * 30;
  return (
    <AbsoluteFill
      style={{
        background: dark ? C.night : C.cream,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          width: 1100,
          height: 1100,
          right: -360,
          top: -460 + drift,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${
            dark ? "rgba(255,106,31,0.30)" : "rgba(255,106,31,0.10)"
          } 0%, rgba(255,106,31,0) 65%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 1200,
          height: 1200,
          left: -480,
          bottom: -620 - drift,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${
            dark ? "rgba(141,120,246,0.34)" : "rgba(141,120,246,0.11)"
          } 0%, rgba(141,120,246,0) 65%)`,
        }}
      />
    </AbsoluteFill>
  );
};

export const Wordmark: React.FC<{ size: number; dark?: boolean }> = ({
  size,
  dark,
}) => (
  <div
    style={{
      fontFamily: FONT_SANS,
      fontWeight: 700,
      fontSize: size,
      letterSpacing: -size * 0.03,
      lineHeight: 1,
      color: dark ? C.cream : C.ink,
      display: "inline-flex",
      alignItems: "baseline",
    }}
  >
    ads
    <span
      style={{
        color: C.orange,
        padding: `0 ${size * 0.04}px`,
      }}
    >
      in
    </span>
    txt
  </div>
);

export type CaptionLine = { text: string; from: number; to: number };

export const Captions: React.FC<{ lines: CaptionLine[]; dark?: boolean }> = ({
  lines,
  dark,
}) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        left: 160,
        right: 160,
        bottom: 64,
        height: 140,
      }}
    >
      {lines.map((l) => {
        const o = Math.min(
          ease(frame, l.from, l.from + 12),
          1 - ease(frame, l.to - 10, l.to),
        );
        if (o <= 0.001) return null;
        return (
          <div
            key={l.text}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              textAlign: "center",
              fontFamily: FONT_SANS,
              fontWeight: 500,
              fontSize: 46,
              lineHeight: 1.3,
              textWrap: "balance",
              color: dark ? C.cream : C.ink,
              opacity: o,
              translate: `0px ${(1 - o) * 14}px`,
            }}
          >
            {l.text}
          </div>
        );
      })}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Browser window + article                                            */
/* ------------------------------------------------------------------ */

export const CHROME_H = 56;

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
      borderRadius: 20,
      background: C.paper,
      boxShadow:
        "0 30px 80px rgba(28,21,56,0.16), 0 4px 14px rgba(28,21,56,0.08)",
      overflow: "hidden",
      position: "relative",
      ...style,
    }}
  >
    <div
      style={{
        height: CHROME_H,
        background: C.cream2,
        borderBottom: `2px solid ${C.hair}`,
        display: "flex",
        alignItems: "center",
        padding: "0 22px",
        gap: 10,
      }}
    >
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            background: C.cream3,
          }}
        />
      ))}
      <div
        style={{
          marginLeft: 22,
          height: 32,
          padding: "0 20px",
          borderRadius: 16,
          background: C.paper,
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
        top: CHROME_H,
        bottom: 0,
        overflow: "hidden",
      }}
    >
      {children}
    </div>
  </div>
);

/** The one visual idea of the video: orange text + underline + soft highlight. */
export const Keyword: React.FC<{
  amount: number;
  glow?: boolean;
  overlay?: ReactNode;
  children: ReactNode;
}> = ({ amount, glow, overlay, children }) => {
  const frame = useCurrentFrame();
  const pulse = glow ? 0.55 + 0.45 * Math.sin(frame / 6) : 0;
  return (
    <span
      style={{
        position: "relative",
        display: "inline-block",
        padding: "0 5px",
        margin: "0 -5px",
        borderRadius: 8,
        color: interpolateColors(amount, [0, 1], [C.soft, C.orange]),
        fontWeight: 500,
        background: `rgba(255,106,31,${0.16 * amount})`,
        boxShadow: `inset 0 -4px 0 rgba(255,106,31,${amount}), 0 0 ${
          36 * amount * pulse
        }px rgba(255,106,31,${0.55 * amount * pulse})`,
      }}
    >
      {children}
      {overlay}
    </span>
  );
};

export const Article: React.FC<{
  fontSize: number;
  heroH?: number;
  pad?: number;
  crete?: number;
  hotel?: number;
  ferry?: number;
  hotelGlow?: boolean;
  hotelOverlay?: ReactNode;
}> = ({
  fontSize,
  heroH = 190,
  pad = 60,
  crete = 0,
  hotel = 0,
  ferry = 0,
  hotelGlow,
  hotelOverlay,
}) => (
  <div
    style={{
      padding: `${pad * 0.7}px ${pad}px`,
      fontFamily: FONT_SANS,
      color: C.ink,
    }}
  >
    <div
      style={{
        fontFamily: FONT_MONO,
        fontWeight: 600,
        fontSize: fontSize * 0.45,
        letterSpacing: 2,
        color: C.orange,
      }}
    >
      TRAVEL · GREECE
    </div>
    <div
      style={{
        fontWeight: 700,
        fontSize: fontSize * 1.45,
        letterSpacing: -fontSize * 0.03,
        lineHeight: 1.15,
        margin: `${fontSize * 0.25}px 0 ${fontSize * 0.5}px`,
      }}
    >
      How to Plan Your Holiday in Crete
    </div>
    <div
      style={{
        height: heroH,
        borderRadius: 16,
        overflow: "hidden",
        background: "linear-gradient(135deg,#FFD9BD 0%,#E6DEFF 100%)",
        marginBottom: fontSize * 0.7,
        position: "relative",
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
      }}
    >
      <div>
        Planning a trip to <Keyword amount={crete}>Crete</Keyword>? Start with a{" "}
        <Keyword amount={hotel} glow={hotelGlow} overlay={hotelOverlay}>
          hotel
        </Keyword>
        ,
      </div>
      <div>
        then look for <Keyword amount={ferry}>ferry tickets</Keyword> to reach
        the island.
      </div>
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/* Ads                                                                 */
/* ------------------------------------------------------------------ */

/** The dark pop-up that opens above a highlighted word. `p` = 0..1 open progress. */
export const AdPopup: React.FC<{
  p: number;
  width?: number;
  shift?: number;
  scale?: number;
}> = ({ p, width = 560, shift = 0, scale = 1 }) => {
  if (p <= 0.001) return null;
  const s = (0.86 + 0.14 * p) * scale;
  return (
    <div
      style={{
        position: "absolute",
        bottom: "100%",
        left: "50%",
        marginBottom: 20,
        width,
        translate: `${-width / 2 + shift}px ${(1 - p) * 14}px`,
        scale: s,
        transformOrigin: `${width / 2 - shift}px 100%`,
        opacity: Math.min(1, p * 1.6),
        zIndex: 5,
      }}
    >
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
          <BedIcon color="#fff" size={40 * scale} />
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
            Find a Hotel in Crete
          </div>
          <div
            style={{
              fontWeight: 400,
              fontSize: 20 * scale,
              color: "#9FB3CC",
              marginTop: 6,
            }}
          >
            Related to the word “hotel”
          </div>
        </div>
      </div>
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
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Cursor                                                              */
/* ------------------------------------------------------------------ */

export const Cursor: React.FC<{
  x: number;
  y: number;
  ripple?: number;
  opacity?: number;
}> = ({ x, y, ripple = 0, opacity = 1 }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: 0,
      height: 0,
      zIndex: 20,
      opacity,
    }}
  >
    {ripple > 0 && ripple < 1 ? (
      <div
        style={{
          position: "absolute",
          left: -(16 + 44 * ripple),
          top: -(16 + 44 * ripple),
          width: 32 + 88 * ripple,
          height: 32 + 88 * ripple,
          borderRadius: "50%",
          border: `4px solid ${C.orange}`,
          opacity: 1 - ripple,
        }}
      />
    ) : null}
    <svg
      width="40"
      height="40"
      viewBox="0 0 24 34"
      style={{ position: "absolute", left: -2, top: -2 }}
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

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */

type IconProps = { color?: string; size?: number };

export const PersonIcon: React.FC<IconProps> = ({ color = "#fff", size = 64 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <circle cx="32" cy="22" r="11" fill={color} />
    <path d="M10 56c0-12 10-20 22-20s22 8 22 20z" fill={color} />
  </svg>
);

export const SiteIcon: React.FC<IconProps> = ({ color = "#fff", size = 64 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <rect x="6" y="10" width="52" height="44" rx="8" stroke={color} strokeWidth="5" />
    <path d="M6 24h52" stroke={color} strokeWidth="5" />
    <rect x="15" y="33" width="34" height="5" rx="2.5" fill={color} />
    <rect x="15" y="43" width="22" height="5" rx="2.5" fill={color} />
  </svg>
);

export const ShopIcon: React.FC<IconProps> = ({ color = "#fff", size = 64 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <path d="M8 24l5-14h38l5 14z" fill={color} />
    <path d="M8 24c0 5 4 7 8 7s8-2 8-7c0 5 4 7 8 7s8-2 8-7c0 5 4 7 8 7s8-2 8-7" stroke={color} strokeWidth="0" />
    <rect x="12" y="32" width="40" height="24" rx="3" fill={color} />
    <rect x="26" y="40" width="12" height="16" fill="rgba(0,0,0,0.25)" />
  </svg>
);

export const BedIcon: React.FC<IconProps> = ({ color = "#fff", size = 64 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <rect x="6" y="14" width="6" height="36" rx="3" fill={color} />
    <rect x="6" y="34" width="52" height="10" rx="3" fill={color} />
    <rect x="52" y="34" width="6" height="16" rx="3" fill={color} />
    <rect x="16" y="22" width="16" height="10" rx="4" fill={color} />
    <path d="M36 28h16a6 6 0 016 6v0H36z" fill={color} />
  </svg>
);

export const BoatIcon: React.FC<IconProps> = ({ color = "#fff", size = 64 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <path d="M8 38h48l-8 14H16z" fill={color} />
    <rect x="18" y="22" width="28" height="12" rx="3" fill={color} />
    <rect x="26" y="12" width="12" height="8" rx="2" fill={color} />
  </svg>
);

export const ScanIcon: React.FC<IconProps> = ({ color = "#fff", size = 64 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <circle cx="28" cy="28" r="16" stroke={color} strokeWidth="6" />
    <path d="M40 40l16 16" stroke={color} strokeWidth="7" strokeLinecap="round" />
  </svg>
);

export const IconTile: React.FC<{ size: number; children: ReactNode }> = ({
  size,
  children,
}) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: size * 0.26,
      background: `linear-gradient(135deg, ${C.orangeLight}, ${C.orange})`,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      boxShadow: "0 14px 30px rgba(255,106,31,0.32)",
    }}
  >
    {children}
  </div>
);

/* ------------------------------------------------------------------ */
/* Role card (reader / website owner / business)                       */
/* ------------------------------------------------------------------ */

export const RoleCard: React.FC<{
  icon: ReactNode;
  title: string;
  sub: string;
  tag?: string;
  focus: number;
  width?: number;
  height?: number;
}> = ({ icon, title, sub, tag, focus, width = 500, height = 470 }) => (
  <div
    style={{
      width,
      height,
      borderRadius: 28,
      background: C.paper,
      padding: "40px 40px",
      boxSizing: "border-box",
      fontFamily: FONT_SANS,
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      border: `3px solid rgba(255,106,31,${0.75 * focus})`,
      boxShadow: `0 ${18 + 22 * focus}px ${44 + 30 * focus}px rgba(28,21,56,${
        0.1 + 0.1 * focus
      })`,
      translate: `0px ${-14 * focus}px`,
      scale: 1 + 0.035 * focus,
    }}
  >
    <IconTile size={132}>{icon}</IconTile>
    <div
      style={{
        fontWeight: 700,
        fontSize: 56,
        color: C.ink,
        marginTop: 34,
        letterSpacing: -1.5,
      }}
    >
      {title}
    </div>
    <div
      style={{
        fontWeight: 400,
        fontSize: 34,
        color: C.soft,
        marginTop: 10,
        lineHeight: 1.3,
      }}
    >
      {sub}
    </div>
    {tag ? (
      <div
        style={{
          marginTop: "auto",
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 18,
          letterSpacing: 1.5,
          color: C.orangeDeep,
        }}
      >
        {tag}
      </div>
    ) : null}
  </div>
);
