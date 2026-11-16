import React from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from "remotion";
import { BLOCKS, BrandMark } from "./blocks";
import { FONT, THEMES, type Theme } from "./theme";
import type { SceneProps, StudioProps } from "./types";
import { useLayout } from "./ui";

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
  const a = interpolate(f, [c.from, c.from + 5, c.to - 4, c.to], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: (portrait ? 190 : 62) * u }}>
      <div
        style={{
          opacity: a,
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

const SceneWrap: React.FC<{ s: SceneProps; props: StudioProps; t: Theme; accent: string }> = ({ s, props, t, accent }) => {
  const f = useCurrentFrame();
  const { u } = useLayout();
  const Block = BLOCKS[s.type] ?? BLOCKS.bullets;
  const out = interpolate(f, [s.durationFrames - 9, s.durationFrames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const inn = interpolate(f, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  const showMark = s.type !== "title" && s.type !== "cta";
  return (
    <AbsoluteFill style={{ opacity: Math.min(out, inn) }}>
      <Block s={s} t={t} accent={accent} brand={props.brand} />
      {showMark ? (
        <div style={{ position: "absolute", top: 54 * u, left: 64 * u }}>
          <BrandMark brand={props.brand} t={t} />
        </div>
      ) : null}
      {props.captions && s.caption.length ? <Captions s={s} t={t} /> : null}
    </AbsoluteFill>
  );
};

export const StudioVideo: React.FC<StudioProps> = (props) => {
  const t = THEMES[props.theme] ?? THEMES["warm-light"];
  const accent = props.accent ?? t.accent;
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      <Background t={t} accent={accent} />
      {props.scenes.map((s) => (
        <Sequence key={s.id} from={s.startFrame} durationInFrames={s.durationFrames} layout="none">
          <SceneWrap s={s} props={props} t={t} accent={accent} />
        </Sequence>
      ))}
      <div style={{ position: "absolute", left: 0, bottom: 0, height: 6, width: `${(f / props.durationInFrames) * 100}%`, background: accent, opacity: 0.85 }} />
    </AbsoluteFill>
  );
};
