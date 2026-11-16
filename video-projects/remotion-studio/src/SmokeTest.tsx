import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const SmokeTest: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scale = spring({ frame, fps, config: { damping: 12 } });
  const opacity = interpolate(frame, [15, 35], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill
      style={{
        background: "#0b1020",
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "column",
        gap: 40,
        fontFamily: "Segoe UI, sans-serif",
      }}
    >
      <div
        style={{
          width: 160,
          height: 160,
          borderRadius: 36,
          background: "#4f8cff",
          transform: `scale(${scale}) rotate(${(1 - scale) * -90}deg)`,
        }}
      />
      <h1 style={{ color: "#fff", fontSize: 84, fontWeight: 600, opacity, margin: 0 }}>
        Remotion test
      </h1>
    </AbsoluteFill>
  );
};
