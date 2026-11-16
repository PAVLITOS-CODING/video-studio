import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, interpolate } from "remotion";
import { ease } from "../explainer/anim";
import { C, FONT_SANS } from "../explainer/theme";
import { clamp01, mix, useT } from "../explainer3/kit";
import { LINES, SC } from "./tl";

export const W = 1080;
export const H = 1920;

/** 0..1 over [a, a+d] with a strong ease-in-out (used for transitions and camera moves). */
export const io = (t: number, a: number, d: number): number =>
  interpolate(t, [a, a + d], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.65, 0, 0.35, 1),
  });

/** Quick, snappy entrance that lands exactly (ad-style). */
const SNAP = Easing.bezier(0.2, 1.25, 0.4, 1);
export const snap = (t: number, t0: number, d = 0.45): number => {
  const x = (t - t0) / d;
  if (x <= 0) return 0;
  return SNAP(Math.min(1, x));
};

/** Camera that eases between keyframes and then holds perfectly still. */
export type Key = { t: number; s?: number; x?: number; y?: number };
export const Cam: React.FC<{ keys: Key[]; origin?: string; children: ReactNode }> = ({
  keys,
  origin = "50% 50%",
  children,
}) => {
  const t = useT();
  let s = keys[0].s ?? 1;
  let x = keys[0].x ?? 0;
  let y = keys[0].y ?? 0;
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    const p = io(t, k.t, 0.7);
    s = mix(s, k.s ?? s, p);
    x = mix(x, k.x ?? x, p);
    y = mix(y, k.y ?? y, p);
  }
  return (
    <AbsoluteFill style={{ transformOrigin: origin, scale: s, translate: `${x}px ${y}px` }}>
      {children}
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ */
/* backgrounds                                                         */
/* ------------------------------------------------------------------ */

export const SBg: React.FC<{ mode?: "light" | "dark" | "warm" }> = ({ mode = "light" }) => {
  const t = useT();
  const dark = mode === "dark";
  const base = dark ? C.night : mode === "warm" ? "#FFF1E2" : C.cream;
  return (
    <AbsoluteFill style={{ background: base, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width: 1400,
          height: 1400,
          right: -700 + Math.sin(t / 7) * 30,
          top: -520 + Math.cos(t / 9) * 30,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${dark ? "rgba(255,106,31,0.34)" : "rgba(255,106,31,0.16)"} 0%, rgba(255,106,31,0) 64%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 1500,
          height: 1500,
          left: -760 + Math.cos(t / 8) * 30,
          bottom: -620 + Math.sin(t / 10) * 30,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${dark ? "rgba(141,120,246,0.42)" : "rgba(141,120,246,0.16)"} 0%, rgba(141,120,246,0) 64%)`,
        }}
      />
      {/* fine dot grid for texture */}
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(${dark ? "rgba(255,255,255,0.07)" : "rgba(28,21,56,0.06)"} 2px, transparent 2px)`,
          backgroundSize: "44px 44px",
          maskImage: "linear-gradient(180deg, rgba(0,0,0,0.9), rgba(0,0,0,0) 70%)",
        }}
      />
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ */
/* scene transitions                                                   */
/* ------------------------------------------------------------------ */

export type TKind = "cut" | "circle" | "push" | "panel" | "zoom";
export const TPAD = 0.3;

/**
 * Wraps a scene. `inKind` is how this scene arrives, `outKind` how it leaves
 * (= the next scene's inKind). Panel wipes are drawn by <PanelWipe/> on top.
 */
export const Scene: React.FC<{
  start: number;
  end: number;
  inKind: TKind;
  outKind: TKind;
  origin?: [number, number];
  children: ReactNode;
}> = ({ start, end, inKind, outKind, origin = [W / 2, H / 2], children }) => {
  const t = useT();
  const a = inKind === "cut" || inKind === "panel" ? start : start - TPAD;
  const b = outKind === "cut" || outKind === "panel" ? end : end + TPAD;
  if (t < a || t >= b) return null;
  const pIn = io(t, start - TPAD, 2 * TPAD);
  const pOut = io(t, end - TPAD, 2 * TPAD);
  const st: CSSProperties = {};
  let ty = 0;
  let sc = 1;
  let op = 1;
  let blur = 0;
  let dim = 0;
  if (pIn < 1) {
    if (inKind === "circle") {
      const r = mix(0, 2300, pIn);
      st.clipPath = `circle(${r}px at ${origin[0]}px ${origin[1]}px)`;
    }
    if (inKind === "push") {
      ty += (1 - pIn) * H;
      blur = Math.sin(pIn * Math.PI) * 10;
    }
    if (inKind === "zoom") {
      sc *= mix(1.35, 1, pIn);
      op *= clamp01(pIn * 1.8);
      blur = (1 - pIn) * 14;
    }
  }
  if (pOut > 0) {
    if (outKind === "circle") {
      sc *= mix(1, 0.92, pOut);
      dim = pOut * 0.35;
    }
    if (outKind === "push") {
      ty -= pOut * H * 0.4;
      dim = pOut * 0.4;
    }
    if (outKind === "zoom") {
      sc *= mix(1, 0.8, pOut);
      op *= 1 - clamp01((pOut - 0.3) * 1.6);
    }
  }
  return (
    <AbsoluteFill
      style={{
        ...st,
        opacity: op,
        translate: `0px ${ty}px`,
        scale: sc,
        filter: blur > 0.5 ? `blur(${blur}px)` : undefined,
      }}
    >
      {children}
      {dim > 0.01 ? <AbsoluteFill style={{ background: C.night, opacity: dim }} /> : null}
    </AbsoluteFill>
  );
};

/** Diagonal two-colour panel wipe that fully covers the frame at time `at`. */
export const PanelWipe: React.FC<{ at: number }> = ({ at }) => {
  const t = useT();
  const d = 0.62;
  const p = (t - (at - d / 2)) / d;
  if (p <= 0 || p >= 1) return null;
  const band = (delay: number, color: string, z: number) => {
    const q = clamp01((p - delay) / (1 - 0.18));
    const e = Easing.bezier(0.7, 0, 0.3, 1)(q);
    // band travels from below the frame to above it; tall enough to cover the frame at the midpoint
    const y = mix(H + 700, -H - 1500, e);
    return (
      <div
        key={color}
        style={{
          position: "absolute",
          left: -600,
          width: W + 1200,
          top: y,
          height: H + 800,
          background: color,
          rotate: "-12deg",
          zIndex: z,
          boxShadow: "0 -30px 80px rgba(9,3,22,0.25)",
        }}
      />
    );
  };
  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 50 }}>
      {band(0, C.violet, 1)}
      {band(0.09, C.orange, 2)}
      {band(0.18, C.night, 3)}
    </AbsoluteFill>
  );
};

/** Short white flash (drop hit). */
export const Flash: React.FC<{ at: number; strength?: number }> = ({ at, strength = 0.7 }) => {
  const t = useT();
  const x = (t - at) / 0.45;
  if (x <= -0.15 || x >= 1) return null;
  const o = x < 0 ? (x + 0.15) / 0.15 : 1 - Easing.out(Easing.cubic)(x);
  return <AbsoluteFill style={{ background: "#fff", opacity: o * strength, zIndex: 60 }} />;
};

/* ------------------------------------------------------------------ */
/* social captions (word-by-word, chunked)                             */
/* ------------------------------------------------------------------ */

type Chunk = { words: { w: string; s: number }[]; from: number; to: number; first?: boolean; fade?: boolean };

/**
 * Caption phrasing, written by hand so every chunk is a natural phrase that reads well on its own
 * (brand name never split, no chunk ending on "to"/"the"). Words must match the script tokens.
 */
const PHRASES: Record<string, string> = {
  a1: "Tired of ads | that cover | what you're reading?",
  a2: "People just | ignore them. | Everybody loses.",
  a3: "Say hello to | Ads in Text.",
  a4: "Ads that live | inside the article.",
  a5: "One word glows. | Tap it, | and a helpful | card opens, | right where | you are reading.",
  a6: "No pop-ups. | No banners. | Nothing covered.",
  a7: "It reads | the article, | finds the words | that matter, | and matches | each one | with a business | that fits.",
  a8: "For website owners, | it's just | one line of code.",
  a9: "Readers stay | in the story. | Businesses reach | people who are | already interested.",
  a10: "Ads in Text. | See it in action | at adsintxt.com",
};

const CHUNKS: Chunk[] = (() => {
  const out: Chunk[] = [];
  for (const id of Object.keys(LINES)) {
    const ln = LINES[id];
    const parts = (PHRASES[id] ?? ln.caps.map((c) => c.w).join(" ")).split("|").map((s) => s.trim().split(/\s+/));
    const ok = parts.flat().join(" ") === ln.caps.map((c) => c.w).join(" ");
    // fall back to groups of three words if the phrasing no longer matches the script
    const sizes = ok ? parts.map((p) => p.length) : ln.caps.map((_, i) => i).filter((i) => i % 3 === 0).map((i) => Math.min(3, ln.caps.length - i));
    let k = 0;
    sizes.forEach((n, j) => {
      const words = ln.caps.slice(k, k + n);
      k += n;
      out.push({ words, from: words[0].s - 0.06, to: 0, first: j === 0 });
    });
    // last chunk of a line stays until shortly after the line ends
    out[out.length - 1].to = ln.end + 0.25;
  }
  for (let i = 0; i < out.length; i++) {
    if (!out[i].to) out[i].to = out[i + 1].from;
    if (i + 1 < out.length) out[i].to = Math.min(out[i].to, out[i + 1].from);
    // fade out only before a pause; consecutive chunks swap in place
    out[i].fade = i + 1 >= out.length || out[i + 1].from - out[i].to > 0.05;
  }
  return out;
})();

export const Captions: React.FC<{ hideFrom: number; y?: number }> = ({ hideFrom, y = 1515 }) => {
  const t = useT();
  if (t >= hideFrom) return null;
  const ch = CHUNKS.find((c) => t >= c.from && t < c.to);
  if (!ch) return null;
  // the pill pops in at the start of a sentence, later chunks only settle slightly
  const box = ch.first ? snap(t, ch.from, 0.32) : mix(0.65, 1, snap(t, ch.from, 0.25));
  const out = ch.fade ? ease(t, ch.to - 0.12, ch.to) : 0;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: y,
        display: "flex",
        justifyContent: "center",
        zIndex: 40,
        opacity: 1 - out,
      }}
    >
      <div
        style={{
          display: "flex",
          gap: 4,
          alignItems: "center",
          padding: "14px 16px",
          borderRadius: 30,
          background: "rgba(16,9,38,0.9)",
          boxShadow: "0 18px 40px rgba(9,3,22,0.3)",
          scale: mix(0.86, 1, box),
          translate: `0px ${(1 - box) * 26}px`,
          fontFamily: FONT_SANS,
          fontWeight: 700,
          fontSize: 72,
          letterSpacing: -1.5,
          lineHeight: 1,
          whiteSpace: "nowrap",
          maxWidth: 960,
        }}
      >
        {ch.words.map((w, i) => {
          // every word keeps its final size and baseline; only colour and the highlight change
          const said = t >= w.s - 0.04;
          const next = ch.words[i + 1];
          const active = said && (!next || t < next.s - 0.04);
          const pop = active ? mix(1.07, 1, ease(t, w.s - 0.04, w.s + 0.16)) : 1;
          return (
            <span
              key={i}
              style={{
                display: "inline-block",
                color: said ? "#fff" : "rgba(255,255,255,0.38)",
                padding: "8px 14px 10px",
                borderRadius: 16,
                background: active ? C.orange : "transparent",
                scale: pop,
              }}
            >
              {w.w}
            </span>
          );
        })}
      </div>
    </div>
  );
};

export const CAPTION_HIDE = SC.close.start - 0.15;
