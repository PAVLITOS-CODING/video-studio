import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { Burst, Ring, clamp01, mix, sprT, useT } from "../../explainer3/kit";
import { AdCard, Logo } from "../../explainer3/parts";
import { SBg, io, snap } from "../kit";
import { E, LINES } from "../tl";

/** One line of text bars that opens up so a glowing keyword (with its ad) can sit inside it. */
const InsideLine: React.FC = () => {
  const t = useT();
  const a = LINES.a4.t;
  const rows = ease(t, a - 0.2, a + 0.4);
  const open = io(t, E.inside - 0.25, 0.5);
  const kw = snap(t, E.inside - 0.05, 0.45);
  const card = snap(t, E.inside + 0.35, 0.5);
  const gap = 250 * open;
  const bar = (w: number, o = 1) => <div style={{ height: 26, width: w, borderRadius: 13, background: "rgba(28,21,56,0.14)", opacity: o }} />;
  return (
    <div style={{ position: "absolute", left: 120, top: 1110, width: 840, opacity: rows, translate: `0px ${(1 - rows) * 40}px` }}>
      {/* the keyword row comes first so its card sits above the text, covering nothing */}
      <div style={{ position: "relative", height: 26, marginBottom: 56 }}>
        <div style={{ position: "absolute", left: 0, width: 420 - gap / 2 - 10 }}>{bar(420 - gap / 2 - 10)}</div>
        <div style={{ position: "absolute", right: 0, width: 420 - gap / 2 - 10 }}>{bar(420 - gap / 2 - 10)}</div>
        <div
          style={{
            position: "absolute",
            left: 420,
            top: 13,
            translate: "-50% -50%",
            scale: mix(0.3, 1, kw),
            opacity: clamp01(kw * 2),
            padding: "6px 22px",
            borderRadius: 14,
            background: "rgba(255,106,31,0.16)",
            boxShadow: "inset 0 -5px 0 #FF6A1F, 0 0 40px rgba(255,106,31,0.35)",
            fontFamily: FONT_SANS,
            fontSize: 56,
            color: C.orange,
            whiteSpace: "nowrap",
          }}
        >
          hotel
          <AdCard p={card} width={560} scale={0.82} />
        </div>
      </div>
      {bar(840)}
      <div style={{ height: 56 }} />
      {bar(700)}
    </div>
  );
};

export const Reveal: React.FC = () => {
  const t = useT();
  const hit = E.drop;
  const logoIn = sprT(t, hit - 0.04, { damping: 9 });
  const up = io(t, LINES.a4.t - 0.35, 0.7);
  const lbl = ease(t, hit + 0.55, hit + 1.1) * (1 - ease(t, LINES.a4.t - 0.3, LINES.a4.t + 0.1));
  const cy = mix(820, 640, up);
  return (
    <AbsoluteFill>
      <SBg mode="warm" />
      <div style={{ position: "absolute", left: 540, top: cy }}>
        <Ring t0={hit} size={2200} dur={1.0} color={C.orange} width={16} />
        <Ring t0={hit + 0.12} size={1500} dur={0.9} color={C.violet} width={8} />
        <Burst t0={hit} count={16} radius={620} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 540 - 430,
          top: cy - 107,
          scale: mix(0.5, 1, logoIn),
          opacity: Math.min(1, logoIn * 2.5),
          filter: "drop-shadow(0 26px 44px rgba(28,21,56,0.25))",
        }}
      >
        <Logo width={860} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: cy + 170,
          textAlign: "center",
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 30,
          letterSpacing: 7,
          color: C.orangeDeep,
          opacity: lbl,
        }}
      >
        ADVERTISING WITHIN CONTENT
      </div>
      <InsideLine />
    </AbsoluteFill>
  );
};
