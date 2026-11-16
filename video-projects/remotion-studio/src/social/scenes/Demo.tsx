import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_SANS } from "../../explainer/theme";
import { clamp01, mix, useT } from "../../explainer3/kit";
import { AdCard, BrowserWindow, CheckIcon, CrossIcon } from "../../explainer3/parts";
import { Cam, SBg, snap } from "../kit";
import { ArticleV, Touch } from "../parts";
import { E, LINES, SC } from "../tl";

const Chip: React.FC<{ at: number; ok?: boolean; text: string }> = ({ at, ok, text }) => {
  const t = useT();
  const p = snap(t, at - 0.05, 0.4);
  const strike = ease(t, at + 0.15, at + 0.45);
  if (p <= 0) return null;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 24px 12px 12px",
        borderRadius: 60,
        background: ok ? C.green : C.paper,
        boxShadow: "0 14px 34px rgba(28,21,56,0.16)",
        scale: mix(0.6, 1, p),
        opacity: clamp01(p * 2),
        fontFamily: FONT_SANS,
        fontWeight: 700,
        fontSize: 34,
        lineHeight: 1,
        color: ok ? "#fff" : C.ink,
        whiteSpace: "nowrap",
        position: "relative",
      }}
    >
      <div style={{ width: 46, height: 46, borderRadius: 23, background: ok ? "rgba(255,255,255,0.22)" : C.red, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {ok ? <CheckIcon size={28} /> : <CrossIcon size={24} />}
      </div>
      <span style={{ position: "relative" }}>
        {text}
        {!ok ? (
          <span style={{ position: "absolute", left: -4, top: "52%", height: 6, width: `${strike * 108}%`, background: C.red, borderRadius: 3 }} />
        ) : null}
      </span>
    </div>
  );
};

export const Demo: React.FC = () => {
  const t = useT();
  const glow = ease(t, E.glow - 0.1, E.glow + 0.4);
  const card = snap(t, E.opens - 0.1, 0.5);
  return (
    <AbsoluteFill>
      <SBg mode="light" />
      <Cam
        origin="540px 860px"
        keys={[
          { t: SC.demo.start, s: 1 },
          { t: E.glow - 0.3, s: 1.08 },
          { t: E.opens - 0.2, s: 1.16, y: 60 },
          { t: LINES.a6.t - 0.35, s: 0.86, y: -110 },
        ]}
      >
        <div style={{ position: "absolute", left: 60, top: 150 }}>
          <BrowserWindow width={960} height={1260}>
            <ArticleV
              t0={SC.demo.start - 0.2}
              hotel={glow}
              hotelOverlay={
                <>
                  <AdCard p={card} width={600} scale={0.9} />
                  {/* centred on the word */}
                  <div style={{ position: "absolute", left: "50%", top: "50%" }}>
                    <Touch at={E.tap + 0.05} />
                  </div>
                </>
              }
            />
          </BrowserWindow>
        </div>
      </Cam>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1290, display: "flex", justifyContent: "center", gap: 14 }}>
        <Chip at={E.noPop} text="Pop-ups" />
        <Chip at={E.noBan} text="Banners" />
        <Chip at={E.noCov} ok text="Nothing covered" />
      </div>
    </AbsoluteFill>
  );
};
