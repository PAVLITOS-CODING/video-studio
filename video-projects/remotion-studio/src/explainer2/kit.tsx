import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { ease } from "../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../explainer/theme";
import { LINES, beatPulse } from "./tl";

/* ------------------------------------------------------------------ */
/* time + motion helpers                                               */
/* ------------------------------------------------------------------ */

export const useT = (): number => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return f / fps;
};

export const useBeat = (decay = 7): number => beatPulse(useT(), decay);

type SpringCfg = { damping?: number; stiffness?: number; mass?: number };

/**
 * Entrance curves. Both are duration based and end EXACTLY at 1, so nothing keeps
 * moving by sub-pixels after it has landed (the old physics springs had long tails).
 * SMOOTH: pure ease-out, no overshoot.  PUNCH: a single ~4% overshoot, only for hero hits.
 */
const SMOOTH = Easing.bezier(0.22, 1, 0.36, 1);
const PUNCH = Easing.bezier(0.22, 1.35, 0.36, 1);

/**
 * 0→1 entrance evaluated at absolute time t, started at t0 (seconds).
 * Kept under the old name/signature: `damping <= 10` selects the single-overshoot PUNCH curve
 * (slam, logo, stickers), everything else is the calm SMOOTH curve.
 */
export const sprT = (t: number, t0: number, config: SpringCfg = {}): number => {
  const x = t - t0;
  if (x <= 0) return 0;
  const d = config.damping ?? 15;
  const punch = d <= 10;
  const dur = punch ? 0.9 : d <= 13 ? 0.7 : 0.95;
  return (punch ? PUNCH : SMOOTH)(Math.min(1, x / dur));
};

export const useSpring = (t0: number, config: SpringCfg = {}): number =>
  sprT(useT(), t0, config);

export const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

export const mix = (a: number, b: number, p: number): number => a + (b - a) * p;

/* ------------------------------------------------------------------ */
/* camera                                                              */
/* ------------------------------------------------------------------ */

export type CamKey = { t: number; x?: number; y?: number; s?: number; r?: number };

export const Camera: React.FC<{
  keys: CamKey[];
  origin?: string;
  beat?: number;
  children: ReactNode;
  style?: CSSProperties;
}> = ({ keys, origin = "50% 50%", beat = 0, children, style }) => {
  const t = useT();
  const times = keys.map((k) => k.t);
  const opts = {
    extrapolateLeft: "clamp" as const,
    extrapolateRight: "clamp" as const,
    easing: Easing.inOut(Easing.cubic),
  };
  const val = (pick: (k: CamKey) => number | undefined, def: number) =>
    times.length === 1
      ? pick(keys[0]) ?? def
      : interpolate(t, times, keys.map((k) => pick(k) ?? def), opts);
  const x = val((k) => k.x, 0);
  const y = val((k) => k.y, 0);
  const s = val((k) => k.s, 1);
  const r = val((k) => k.r, 0);
  const pulse = beat ? beatPulse(t) * beat : 0;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        transformOrigin: origin,
        translate: `${x}px ${y}px`,
        scale: s * (1 + pulse),
        rotate: `${r}deg`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* scene shell with cinematic transitions                              */
/* ------------------------------------------------------------------ */

export type Kind = "none" | "fade" | "whip" | "zoom" | "up" | "flash" | "dark";

const PAD = 0.3;

export const Shell: React.FC<{
  start: number;
  end: number;
  inKind: Kind;
  outKind: Kind;
  children: ReactNode;
}> = ({ start, end, inKind, outKind, children }) => {
  const t = useT();
  const hasIn = inKind !== "none";
  const hasOut = outKind !== "none";
  const a = hasIn ? start - PAD : start;
  const b = hasOut ? end + PAD : end;
  if (t < a || t > b) return null;
  const pIn = hasIn ? ease(t, start - PAD, start + PAD) : 1;
  const pOut = hasOut ? ease(t, end - PAD, end + PAD) : 0;

  let opacity = 1;
  let tx = 0;
  let ty = 0;
  let sc = 1;
  let blur = 0;
  let flash = 0;

  // incoming
  if (pIn < 1) {
    if (inKind === "fade" || inKind === "dark") opacity *= pIn;
    if (inKind === "whip") {
      tx += (1 - pIn) * 1920;
      blur = Math.max(blur, Math.sin(pIn * Math.PI) * 9);
    }
    if (inKind === "zoom") {
      opacity *= clamp01(pIn * 1.6);
      sc *= mix(1.18, 1, pIn);
    }
    if (inKind === "up") {
      ty += (1 - pIn) * 1080;
      blur = Math.max(blur, Math.sin(pIn * Math.PI) * 6);
    }
    if (inKind === "flash") {
      opacity *= clamp01(pIn * 2.2);
      flash = Math.sin(pIn * Math.PI);
    }
  }
  // outgoing (follows the NEXT scene's incoming kind)
  if (pOut > 0) {
    if (outKind === "fade" || outKind === "dark") opacity *= 1 - pOut;
    if (outKind === "whip") {
      tx -= pOut * 1920;
      blur = Math.max(blur, Math.sin(pOut * Math.PI) * 9);
    }
    if (outKind === "zoom") {
      opacity *= 1 - clamp01((pOut - 0.2) * 1.4);
      sc *= mix(1, 0.88, pOut);
    }
    if (outKind === "up") {
      ty -= pOut * 340;
      opacity *= 1 - pOut;
    }
    if (outKind === "flash") {
      opacity *= 1 - clamp01((pOut - 0.5) * 2);
    }
  }

  return (
    <AbsoluteFill
      style={{
        opacity,
        translate: `${tx}px ${ty}px`,
        scale: sc,
        filter: blur > 0.5 ? `blur(${blur}px)` : undefined,
      }}
    >
      {children}
      {flash > 0.01 ? (
        <AbsoluteFill
          style={{ background: "#fff", opacity: flash * 0.55, pointerEvents: "none" }}
        />
      ) : null}
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ */
/* backdrop with drifting colour blobs + sparkles                      */
/* ------------------------------------------------------------------ */

// A few fixed sparkles in the margins (never behind content): static, with a very slow fade only.
const SPARKS = [
  { x: 1500, y: 66, s: 22, ph: 0.2 },
  { x: 1580, y: 120, s: 14, ph: 1.9 },
  { x: 1740, y: 930, s: 20, ph: 3.1 },
  { x: 1690, y: 990, s: 12, ph: 4.4 },
  { x: 1840, y: 120, s: 16, ph: 5.3 },
  { x: 70, y: 920, s: 16, ph: 2.4 },
];

/** Soft elevation system used by every card / window so depth reads consistently. */
export const ELEV = {
  sm: "0 1px 2px rgba(28,21,56,0.06), 0 8px 20px rgba(28,21,56,0.07)",
  md: "0 2px 4px rgba(28,21,56,0.05), 0 16px 36px rgba(28,21,56,0.09), 0 36px 80px rgba(28,21,56,0.08)",
  lg: "0 2px 6px rgba(28,21,56,0.06), 0 24px 50px rgba(28,21,56,0.11), 0 60px 120px rgba(28,21,56,0.12)",
} as const;

export const Bg: React.FC<{ mode?: "light" | "dark" | "warm"; sparks?: boolean }> = ({
  mode = "light",
  sparks = true,
}) => {
  const t = useT();
  const dark = mode === "dark";
  const base = dark ? C.night : mode === "warm" ? "#FFF3E6" : C.cream;
  return (
    <AbsoluteFill style={{ background: base, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width: 1300,
          height: 1300,
          right: -420 + Math.sin(t / 9) * 40,
          top: -560 + Math.cos(t / 11) * 30,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${
            dark ? "rgba(255,106,31,0.30)" : "rgba(255,106,31,0.12)"
          } 0%, rgba(255,106,31,0) 66%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 1400,
          height: 1400,
          left: -520 + Math.cos(t / 10) * 40,
          bottom: -700 + Math.sin(t / 12) * 30,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${
            dark ? "rgba(141,120,246,0.36)" : "rgba(141,120,246,0.13)"
          } 0%, rgba(141,120,246,0) 66%)`,
        }}
      />
      {sparks
        ? SPARKS.map((p, i) => (
            <svg
              key={i}
              width={p.s}
              height={p.s}
              viewBox="0 0 20 20"
              style={{
                position: "absolute",
                left: p.x,
                top: p.y,
                opacity: (dark ? 0.5 : 0.32) * (0.65 + 0.35 * Math.sin(t * 0.45 + p.ph)),
              }}
            >
              <path
                d="M10 0 C10.8 6 14 9.2 20 10 C14 10.8 10.8 14 10 20 C9.2 14 6 10.8 0 10 C6 9.2 9.2 6 10 0Z"
                fill={i % 2 === 0 ? C.violet : C.orange}
              />
            </svg>
          ))
        : null}
    </AbsoluteFill>
  );
};

/** Small top-left chapter label (consistent hierarchy across scenes). */
export const Chapter: React.FC<{
  text: string;
  t0: number;
  t1: number;
  dark?: boolean;
}> = ({ text, t0, t1, dark }) => {
  const t = useT();
  const p = ease(t, t0, t0 + 0.7) * (1 - ease(t, t1, t1 + 0.5));
  if (p <= 0.001) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 110,
        top: 72,
        display: "flex",
        alignItems: "center",
        gap: 16,
        fontFamily: FONT_MONO,
        fontWeight: 600,
        fontSize: 22,
        letterSpacing: 5,
        color: dark ? C.orangeLight : C.orange,
        opacity: p,
      }}
    >
      <span style={{ width: 40 * p, height: 3, background: dark ? C.orangeLight : C.orange, borderRadius: 2 }} />
      {text}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* kinetic typography                                                  */
/* ------------------------------------------------------------------ */

export type KWord = {
  text: string;
  t: number;
  emph?: boolean;
  color?: string;
  weight?: number;
  strike?: number; // time at which a strike-through draws
  glow?: boolean;
};

export const Words: React.FC<{
  words: KWord[];
  size: number;
  color?: string;
  weight?: number;
  align?: "center" | "left";
  width?: number;
  exit?: number;
  exitDur?: number;
  gap?: number;
  lineHeight?: number;
  style?: CSSProperties;
}> = ({
  words,
  size,
  color = C.ink,
  weight = 700,
  align = "center",
  width = 1500,
  exit,
  exitDur = 0.45,
  gap = 0.26,
  lineHeight = 1.12,
  style,
}) => {
  const t = useT();
  const ex = exit === undefined ? 0 : ease(t, exit, exit + exitDur);
  if (ex >= 1) return null;
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: align === "center" ? "center" : "flex-start",
        columnGap: size * gap,
        rowGap: size * 0.04,
        width,
        fontFamily: FONT_SANS,
        fontSize: size,
        fontWeight: weight,
        lineHeight,
        letterSpacing: -size * 0.025,
        opacity: 1 - ex,
        translate: `0px ${-ex * 40}px`,
        filter: ex > 0.01 ? `blur(${ex * 8}px)` : undefined,
        ...style,
      }}
    >
      {words.map((w, i) => {
        // duration based, lands exactly: calm rise + fade (+ a touch of blur that ends at 0)
        const p = ease(t, w.t, w.t + 0.6);
        const s = w.emph ? 0.9 + 0.1 * p : 0.97 + 0.03 * p;
        const sp = w.strike !== undefined ? ease(t, w.strike, w.strike + 0.35) : 0;
        return (
          <span
            key={i}
            style={{
              position: "relative",
              display: "inline-block",
              opacity: clamp01(p * 1.4),
              translate: `0px ${(1 - p) * 26}px`,
              scale: s,
              filter: p < 1 ? `blur(${(1 - p) * 4}px)` : undefined,
              color: w.color ?? (w.emph ? C.orange : color),
              fontWeight: w.weight,
              textShadow: w.glow ? "0 0 28px rgba(255,106,31,0.5)" : undefined,
            }}
          >
            {w.text}
            {sp > 0 ? (
              <span
                style={{
                  position: "absolute",
                  left: -6,
                  top: "54%",
                  height: size * 0.09,
                  width: `${sp * 112}%`,
                  background: C.red,
                  borderRadius: 8,
                }}
              />
            ) : null}
          </span>
        );
      })}
    </div>
  );
};

/** Narration line -> kinetic words timed to the actual speech. */
export const lineWords = (
  id: string,
  emph: string[] = [],
  lead = 0.05,
): KWord[] => {
  // Show the written script (correct brand spelling); use Whisper only for timing.
  const script = LINES[id].text.split(/\s+/);
  const same = script.length === LINES[id].words.length;
  return LINES[id].words.map((w, i) => {
    const n = w.w.toLowerCase().replace(/[^a-z0-9]/g, "");
    return {
      text: same ? script[i] : w.w.replace(/^-/, ""),
      t: w.s - lead,
      emph: emph.some((e) => n.startsWith(e)),
    };
  });
};

/** Radial burst of sparkles starting at t0 (centered on the parent's origin). */
export const Burst: React.FC<{
  t0: number;
  count?: number;
  radius?: number;
  dur?: number;
}> = ({ t0, count = 14, radius = 520, dur = 1.3 }) => {
  const t = useT();
  const p = (t - t0) / dur;
  if (p <= 0 || p >= 1) return null;
  const e = 1 - Math.pow(1 - p, 3);
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + (i % 2) * 0.2;
        const r = radius * e * (0.55 + 0.45 * ((i * 37) % 10) / 10);
        const s = 16 + ((i * 13) % 22);
        return (
          <svg
            key={i}
            width={s}
            height={s}
            viewBox="0 0 20 20"
            style={{
              position: "absolute",
              left: Math.cos(a) * r - s / 2,
              top: Math.sin(a) * r - s / 2,
              opacity: 1 - p,
              rotate: `${p * 180}deg`,
              scale: 1 - p * 0.5,
            }}
          >
            <path
              d="M10 0 C10.8 6 14 9.2 20 10 C14 10.8 10.8 14 10 20 C9.2 14 6 10.8 0 10 C6 9.2 9.2 6 10 0Z"
              fill={i % 3 === 0 ? C.violet : i % 3 === 1 ? C.orange : C.orangeLight}
            />
          </svg>
        );
      })}
    </>
  );
};

export const Eyebrow: React.FC<{
  text: string;
  t: number;
  color?: string;
  style?: CSSProperties;
}> = ({ text, t: t0, color = C.orange, style }) => {
  const t = useT();
  const p = ease(t, t0, t0 + 0.5);
  return (
    <div
      style={{
        fontFamily: FONT_MONO,
        fontWeight: 600,
        fontSize: 26,
        letterSpacing: 5,
        color,
        opacity: p,
        translate: `0px ${(1 - p) * 16}px`,
        display: "flex",
        alignItems: "center",
        gap: 16,
        ...style,
      }}
    >
      <span style={{ width: 44 * p, height: 4, background: color, borderRadius: 2 }} />
      {text}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* small shared pieces                                                 */
/* ------------------------------------------------------------------ */

/** Pop-in wrapper driven by a spring; renders nothing before t0. */
export const Pop: React.FC<{
  t0: number;
  children: ReactNode;
  style?: CSSProperties;
  from?: number;
  damping?: number;
  stiffness?: number;
  lift?: number;
}> = ({ t0, children, style, from = 0.6, damping = 13, stiffness = 140, lift = 0 }) => {
  const p = useSpring(t0, { damping, stiffness });
  if (p <= 0.001) return null;
  return (
    <div
      style={{
        opacity: clamp01(p * 1.6),
        scale: mix(from, 1, p),
        translate: `0px ${(1 - p) * lift}px`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** Expanding ring (shockwave / ripple) starting at t0. */
export const Ring: React.FC<{
  t0: number;
  size?: number;
  dur?: number;
  color?: string;
  width?: number;
  style?: CSSProperties;
}> = ({ t0, size = 600, dur = 0.8, color = C.orange, width = 6, style }) => {
  const t = useT();
  const p = (t - t0) / dur;
  if (p <= 0 || p >= 1) return null;
  const e = 1 - Math.pow(1 - p, 3);
  const s = size * e;
  return (
    <div
      style={{
        position: "absolute",
        width: s,
        height: s,
        borderRadius: "50%",
        border: `${width * (1 - p) + 1}px solid ${color}`,
        opacity: 1 - p,
        translate: "-50% -50%",
        ...style,
      }}
    />
  );
};

export const Card: React.FC<{
  style?: CSSProperties;
  children?: ReactNode;
}> = ({ style, children }) => (
  <div
    style={{
      background: C.paper,
      borderRadius: 28,
      boxShadow: "0 24px 60px rgba(28,21,56,0.12), 0 3px 10px rgba(28,21,56,0.06)",
      fontFamily: FONT_SANS,
      ...style,
    }}
  >
    {children}
  </div>
);
