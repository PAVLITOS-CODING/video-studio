import React from "react";
import { useFrame, useVideo } from "./runtime";

let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const P = Array.from({ length: 40 }, () => ({ x: rnd() * 1920, y: rnd() * 1080, s: 0.5 + rnd() * 1.5, ph: rnd() * 6.28 }));

export const Scene: React.FC = () => {
  const f = useFrame();
  const { fps } = useVideo();
  const t = f / fps;
  const k = Math.min(1, f / 20);
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#0b1020", fontFamily: "'Segoe UI', Arial, sans-serif" }}>
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(circle at 30% 40%,#3a5bd9,#0b1020 70%)" }} />
      <div style={{ position: "absolute", width: 520, height: 520, borderRadius: "50%", background: "#ff5c8a", mixBlendMode: "screen", opacity: 0.7,
        filter: `blur(${40 + 30 * Math.abs(Math.sin(t))}px)`, transform: `translate(${300 + 900 * Math.sin(t * 0.7)}px, ${200 + 250 * Math.cos(t)}px)` }} />
      {P.map((p, i) => (
        <div key={i} style={{ position: "absolute", width: 18, height: 18, borderRadius: "50%", background: "#fff", boxShadow: "0 0 18px #9cf",
          transform: `translate(${(p.x + f * 3 * p.s) % 1920}px,${p.y + 40 * Math.sin(t * 2 + p.ph)}px) scale(${p.s})` }} />
      ))}
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        <path d="M100 900 C 500 600, 900 1100, 1820 700" stroke="#9cf" strokeWidth={8} fill="none" strokeDasharray={2400} strokeDashoffset={2400 - ((f * 20) % 2400)} />
      </svg>
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 900, height: 420, margin: "-210px 0 0 -450px", borderRadius: 32, background: "rgba(255,255,255,.08)",
        boxShadow: "0 30px 80px rgba(0,0,0,.5)", backdropFilter: "blur(12px)", transform: `scale(${0.8 + 0.2 * k}) rotate(${(1 - k) * -6}deg)`, clipPath: `inset(0 ${Math.max(0, 100 - f * 5)}% 0 0 round 32px)` }}>
        <h1 style={{ position: "absolute", left: 0, right: 0, top: 110, margin: 0, textAlign: "center", fontSize: 96, fontWeight: 800,
          background: "linear-gradient(90deg,#fff,#9cf,#f9c)", WebkitBackgroundClip: "text", color: "transparent" }}>Βίντεο Studio</h1>
        <div style={{ position: "absolute", left: 0, right: 0, top: 250, textAlign: "center", color: "#cfe", fontSize: 42 }}>Frame-exact rendering · ελληνικά ✓ · {f}</div>
      </div>
    </div>
  );
};
