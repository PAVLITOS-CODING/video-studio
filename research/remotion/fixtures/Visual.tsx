import React from "react";
import { AbsoluteFill, Easing, interpolate, interpolateColors, random, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont } from "@remotion/google-fonts/Inter";

const { fontFamily } = loadFont("normal", { weights: ["400", "800"], subsets: ["latin", "greek"] });

// FX-GFX-01: CSS/SVG/typography reference frames. Everything is a pure function of the frame.
export const VisualFixture: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const x = interpolate(frame, [0, 50], [80, width - 280], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const s = spring({ frame: frame - 5, fps, config: { damping: 10 } });
  const rot = interpolate(frame, [0, 60], [0, 270]);
  const fade = interpolate(frame, [0, 20, 40, 60], [0, 1, 1, 0.2]);
  const bg = interpolateColors(frame, [0, 60], ["#1b2a4a", "#4a1b3d"]);
  const dash = interpolate(frame, [0, 60], [0, 1]);
  return (
    <AbsoluteFill style={{ background: `linear-gradient(135deg, ${bg}, #0d0d12)`, fontFamily }}>
      <div style={{ position: "absolute", left: x, top: 60, width: 200, height: 120, borderRadius: 24, background: "#ffb347", boxShadow: "0 20px 40px rgba(0,0,0,0.5)" }} />
      <div style={{ position: "absolute", left: 120, top: 260, width: 160, height: 160, background: "#4fd1c5", transform: `scale(${s}) rotate(${rot}deg)`, borderRadius: 12 }} />
      <div style={{ position: "absolute", left: 360, top: 240, width: 220, height: 220, borderRadius: "50%", background: "radial-gradient(circle at 30% 30%, #fff, #6b8cff 60%, #1d2b6b)", filter: `blur(${interpolate(frame, [0, 60], [0, 6])}px)` }} />
      <div style={{ position: "absolute", left: 620, top: 240, width: 220, height: 220, background: "#ff5c8a", clipPath: `circle(${interpolate(frame, [0, 60], [10, 50])}% at 50% 50%)` }} />
      <div style={{ position: "absolute", left: 880, top: 240, width: 220, height: 220, background: "#22c55e", mixBlendMode: "multiply", opacity: fade }} />
      <svg style={{ position: "absolute", left: 880, top: 460 }} width={220} height={220} viewBox="0 0 220 220">
        <circle cx={110} cy={110} r={90} fill="none" stroke="#e5e7eb" strokeWidth={14} strokeDasharray={565.5} strokeDashoffset={565.5 * (1 - dash)} strokeLinecap="round" transform="rotate(-90 110 110)" />
      </svg>
      {new Array(40).fill(0).map((_, i) => (
        <div key={i} style={{ position: "absolute", left: 40 + random(`px-${i}`) * 760, top: 470 + random(`py-${i}`) * 200 - frame * random(`v-${i}`) * 2, width: 6, height: 6, borderRadius: 3, background: "white", opacity: random(`o-${i}`) }} />
      ))}
      <div style={{ position: "absolute", left: 60, top: 600, color: "white", fontSize: 44, fontWeight: 800, letterSpacing: -1, opacity: fade }}>
        Καλημέρα κόσμε · Studio 123 — fi ffl ½
      </div>
      <div style={{ position: "absolute", left: 60, top: 660, fontSize: 28, fontWeight: 400, backgroundImage: "linear-gradient(90deg, #ffd166, #ef476f)", WebkitBackgroundClip: "text", color: "transparent" }}>
        frame {frame} · gradient text · ταχύτητα
      </div>
    </AbsoluteFill>
  );
};
