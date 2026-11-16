import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease, lin } from "../../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { BedIcon, BoatIcon } from "../../explainer/ui";
import { clamp01, mix, useT } from "../../explainer3/kit";
import { BrowserWindow } from "../../explainer3/parts";
import { SBg, snap } from "../kit";
import { ArticleV } from "../parts";
import { E, LINES, SC } from "../tl";

const STEPS: [string, string][] = [
  ["01", "READ"],
  ["02", "FIND"],
  ["03", "MATCH"],
];

const Stepper: React.FC = () => {
  const t = useT();
  const at = [E.reads, E.finds, E.matches];
  const enter = snap(t, SC.how.start + 0.1, 0.5);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 150, display: "flex", justifyContent: "center", gap: 16, opacity: enter, translate: `0px ${(1 - enter) * -40}px` }}>
      {STEPS.map(([n, label], i) => {
        const on = ease(t, at[i] - 0.15, at[i] + 0.2);
        const done = i < 2 ? ease(t, at[i + 1] - 0.15, at[i + 1] + 0.2) : 0;
        return (
          <div
            key={n}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "16px 28px",
              borderRadius: 50,
              background: `rgba(255,106,31,${on * (1 - done * 0.75)})`,
              border: `3px solid rgba(255,255,255,${0.18 + 0.3 * on})`,
              fontFamily: FONT_MONO,
              fontWeight: 600,
              fontSize: 30,
              letterSpacing: 3,
              color: `rgba(255,255,255,${0.45 + 0.55 * on})`,
              scale: 1 + 0.06 * on * (1 - done),
            }}
          >
            <span style={{ opacity: 0.7 }}>{n}</span>
            {label}
          </div>
        );
      })}
    </div>
  );
};

const Match: React.FC<{ i: number; word: string; name: string; icon: ReactNode }> = ({ i, word, name, icon }) => {
  const t = useT();
  const p = snap(t, E.matches + 0.15 + i * 0.22, 0.5);
  if (p <= 0) return null;
  return (
    <div
      style={{
        width: 290,
        padding: "26px 22px",
        borderRadius: 28,
        background: "linear-gradient(160deg,#16365C,#0F2540)",
        border: "2px solid rgba(255,255,255,0.08)",
        boxShadow: "0 24px 50px rgba(0,0,0,0.4)",
        opacity: clamp01(p * 2),
        scale: mix(0.7, 1, p),
        translate: `0px ${(1 - p) * 80}px`,
        textAlign: "center",
        fontFamily: FONT_SANS,
      }}
    >
      <div style={{ width: 92, height: 92, margin: "0 auto", borderRadius: 24, background: "linear-gradient(135deg,#FF8C4A,#FF4F8B)", display: "flex", alignItems: "center", justifyContent: "center" }}>{icon}</div>
      <div style={{ marginTop: 18, display: "inline-block", padding: "4px 16px", borderRadius: 12, background: "rgba(255,106,31,0.18)", color: C.orangeLight, fontSize: 30 }}>“{word}”</div>
      <div style={{ marginTop: 12, fontWeight: 700, fontSize: 36, color: C.cream, lineHeight: 1.1 }}>{name}</div>
    </div>
  );
};

export const How: React.FC = () => {
  const t = useT();
  const win = snap(t, SC.how.start + 0.05, 0.55);
  const scan = lin(t, E.reads - 0.1, E.finds - 0.15, 0, 1);
  const scanO = ease(t, E.reads - 0.2, E.reads) * (1 - ease(t, E.finds - 0.35, E.finds - 0.1));
  const k = (d: number) => ease(t, E.finds + d, E.finds + d + 0.3);
  const shrink = ease(t, E.matches - 0.3, E.matches + 0.4);
  const WH = 1060;
  return (
    <AbsoluteFill>
      <SBg mode="dark" />
      <Stepper />
      <div
        style={{
          position: "absolute",
          left: 90,
          top: 280,
          transformOrigin: "50% 0%",
          scale: mix(0.92, 1, win) * mix(1, 0.74, shrink),
          opacity: clamp01(win * 2),
        }}
      >
        <BrowserWindow width={900} height={WH}>
          <ArticleV fontSize={43} heroH={280} crete={k(0)} hotel={k(0.25)} ferry={k(0.5)} />
          {scanO > 0.01 ? (
            <div style={{ position: "absolute", left: 0, right: 0, top: scan * (WH - 120) - 60, height: 120, opacity: scanO, background: "linear-gradient(180deg, rgba(255,106,31,0), rgba(255,106,31,0.22) 70%, rgba(255,106,31,0.9) 98%, rgba(255,106,31,0))" }} />
          ) : null}
        </BrowserWindow>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1100, display: "flex", justifyContent: "center", gap: 22 }}>
        <Match
          i={0}
          word="Crete"
          name="Island tours"
          icon={
            <svg width="54" height="54" viewBox="0 0 64 64" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round">
              <circle cx="32" cy="32" r="11" />
              {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                <path key={a} d={`M${32 + 18 * Math.cos((a * Math.PI) / 180)} ${32 + 18 * Math.sin((a * Math.PI) / 180)} L${32 + 26 * Math.cos((a * Math.PI) / 180)} ${32 + 26 * Math.sin((a * Math.PI) / 180)}`} />
              ))}
            </svg>
          }
        />
        <Match i={1} word="hotel" name="Hotel deals" icon={<BedIcon size={54} />} />
        <Match i={2} word="ferry" name="Ferry tickets" icon={<BoatIcon size={54} />} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 1440,
          textAlign: "center",
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 20,
          letterSpacing: 4,
          color: "rgba(255,255,255,0.4)",
          opacity: ease(t, E.matches + 0.8, E.matches + 1.2) * (1 - ease(t, LINES.a7.end, LINES.a7.end + 0.3)),
        }}
      >
        EXAMPLES
      </div>
    </AbsoluteFill>
  );
};
