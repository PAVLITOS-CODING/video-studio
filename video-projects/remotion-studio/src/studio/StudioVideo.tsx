import React from "react";
import { AbsoluteFill, Easing, interpolate, Sequence, useCurrentFrame } from "remotion";
import { BLOCKS, BrandMark } from "./blocks";
import { FONT, THEMES, type Theme } from "./theme";
import type { SceneProps, StudioProps } from "./types";
import { SCENE_OVERLAP, useLayout } from "./ui";

const Background: React.FC<{ t: Theme; accent: string }> = ({ t, accent }) => {
  const f = useCurrentFrame();
  const { u } = useLayout();
  const blob = (size: number, x: number, y: number, color: string, speed: number, phase: number) => (
    <div
      style={{
        position: "absolute",
        width: size * u,
        height: size * u,
        borderRadius: "50%",
        left: `${x + Math.sin(f / speed + phase) * 5}%`,
        top: `${y + Math.cos(f / (speed * 1.3) + phase) * 5}%`,
        background: `radial-gradient(circle, ${color} 0%, transparent 66%)`,
      }}
    />
  );
  return (
    <AbsoluteFill style={{ background: `linear-gradient(135deg, ${t.bg} 0%, ${t.bg2} 100%)`, overflow: "hidden" }}>
      {blob(1100, -18, -25, `${accent}26`, 230, 0)}
      {blob(900, 62, 48, `${t.accent2}22`, 290, 2)}
    </AbsoluteFill>
  );
};

const Captions: React.FC<{ s: SceneProps; t: Theme }> = ({ s, t }) => {
  const f = useCurrentFrame();
  const { u, portrait } = useLayout();
  const c = s.caption.find((x) => f >= x.from && f < x.to);
  if (!c) return null;
  const a = interpolate(f, [c.from, c.from + 9, c.to - 8, c.to], [0, 1, 1, 0], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: (portrait ? 190 : 62) * u }}>
      <div
        style={{
          opacity: a,
          transform: `translateY(${(1 - a) * 10 * u}px)`,
          maxWidth: portrait ? "88%" : "76%",
          background: "rgba(10,6,24,0.74)",
          color: "#fff",
          fontSize: (portrait ? 44 : 38) * u,
          fontWeight: 600,
          lineHeight: 1.3,
          textAlign: "center",
          padding: `${14 * u}px ${30 * u}px`,
          borderRadius: 18 * u,
        }}
      >
        {c.text}
      </div>
    </AbsoluteFill>
  );
};

/**
 * One scene. It dissolves in and out (the next scene starts while this one is still fading, see SCENE_OVERLAP),
 * moves a little while it comes and goes, and drifts very slowly while it is on screen, so nothing is ever frozen
 * or cut abruptly.
 */
const SceneWrap: React.FC<{ s: SceneProps; props: StudioProps; t: Theme; accent: string; last: boolean }> = ({ s, props, t, accent, last }) => {
  const f = useCurrentFrame();
  const { u } = useLayout();
  const Block = BLOCKS[s.type] ?? BLOCKS.bullets;
  const dur = s.durationFrames;
  // an animation shows a real photo: it appears quickly and, as the last scene, stays on screen instead of fading to the background
  const inn = interpolate(f, [0, s.type === "animate" || s.type === "logos3d" ? 8 : 20], [0, 1], { easing: Easing.out(Easing.cubic), extrapolateRight: "clamp" });
  const out = last && (s.type === "animate" || s.type === "logos3d")
    ? 1
    : last
    ? interpolate(f, [dur - 14, dur], [1, 0], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : interpolate(f, [dur - 4, dur + SCENE_OVERLAP - 2], [1, 0], { easing: Easing.in(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // full-screen moments (and the dark neon word) go without the small brand mark
  const showMark = !["title", "cta", "animate", "logos3d", "word", "countdown"].includes(s.type);
  // scenes with their own camera move do not drift on top of it
  const drift = s.type === "animate" || s.type === "logos3d" || s.type === "product" ? 0 : interpolate(f, [0, dur + SCENE_OVERLAP], [0, 1], { easing: Easing.inOut(Easing.sin), extrapolateRight: "clamp" });
  const ty = (1 - inn) * 22 * u - (1 - out) * 16 * u;
  const scale = 1 + drift * 0.022 - (1 - out) * 0.015;
  return (
    <AbsoluteFill style={{ opacity: inn * out }}>
      <AbsoluteFill style={{ transform: `translateY(${ty}px) scale(${scale})`, transformOrigin: "50% 45%" }}>
        <Block s={s} t={t} accent={accent} brand={props.brand} />
        {showMark ? (
          <div style={{ position: "absolute", top: 54 * u, left: 64 * u }}>
            <BrandMark brand={props.brand} t={t} />
          </div>
        ) : null}
      </AbsoluteFill>
      {props.captions && s.caption.length ? <Captions s={s} t={t} /> : null}
    </AbsoluteFill>
  );
};

export const StudioVideo: React.FC<StudioProps> = (props) => {
  const t = THEMES[props.theme] ?? THEMES["warm-light"];
  const accent = props.accent ?? t.accent;
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ fontFamily: t.font ?? FONT }}>
      <Background t={t} accent={accent} />
      {props.scenes.map((s, i) => {
        const last = i === props.scenes.length - 1;
        return (
          <Sequence key={s.id} from={s.startFrame} durationInFrames={s.durationFrames + (last ? 0 : SCENE_OVERLAP)} layout="none">
            <SceneWrap s={s} props={props} t={t} accent={accent} last={last} />
          </Sequence>
        );
      })}
      <div style={{ position: "absolute", left: 0, bottom: 0, height: 6, width: `${(f / props.durationInFrames) * 100}%`, background: accent, opacity: 0.85 }} />
    </AbsoluteFill>
  );
};
