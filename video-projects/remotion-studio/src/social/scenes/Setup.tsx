import { AbsoluteFill } from "remotion";
import { ease, lin } from "../../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { clamp01, mix, useT } from "../../explainer3/kit";
import { BrowserWindow, CheckIcon } from "../../explainer3/parts";
import { SBg, io, snap } from "../kit";
import { E, LINES, SC } from "../tl";

// ONE line of code, soft-wrapped onto two rows (a single line number makes that clear)
const CODE: [string, string][][] = [
  [["<script", C.violet], [" async src", C.orangeLight], ["=", "#C9D6E8"], ['"https://api.', "#7BE0B0"]],
  [['adsintxt.com/js/intext.min.js"', "#7BE0B0"], ["></script>", C.violet]],
];
const LEN = CODE.flat().reduce((n, s) => n + s[0].length, 0);

const Code: React.FC<{ n: number }> = ({ n }) => {
  let left = n;
  return (
    <>
      {CODE.map((row, r) => (
        <div key={r} style={{ height: 50, display: "flex" }}>
          <span style={{ width: 52, flexShrink: 0, color: "rgba(201,214,232,0.35)" }}>{r === 0 ? "1" : ""}</span>
          {row.map(([txt, col], i) => {
            const take = Math.max(0, Math.min(txt.length, left));
            left -= txt.length;
            return (
              <span key={i} style={{ color: col }}>
                {txt.slice(0, take)}
              </span>
            );
          })}
        </div>
      ))}
    </>
  );
};

export const Setup: React.FC = () => {
  const t = useT();
  const t0 = LINES.a8.t + 0.15;
  const tEnd = E.code - 0.35;
  const chars = Math.floor(lin(t, t0, tEnd, 0, LEN));
  // already on screen while the zoom transition brings the scene in
  const site = snap(t, SC.setup.start - 0.35, 0.55);
  const card = snap(t, SC.setup.start - 0.2, 0.55);
  const dock = io(t, E.code - 0.2, 0.55);
  const live = snap(t, E.code + 0.3, 0.45);
  return (
    <AbsoluteFill>
      <SBg mode="light" />
      {/* the website: the code docks into its footer */}
      <div style={{ position: "absolute", left: 90, top: 180, opacity: clamp01(site * 2), scale: mix(0.9, 1, site) }}>
        <BrowserWindow width={900} height={700} domain="your-website.example">
          <div style={{ padding: "30px 36px", fontFamily: FONT_SANS }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div style={{ width: 54, height: 54, borderRadius: 16, background: C.violet, opacity: 0.85 }} />
              <div style={{ fontWeight: 700, fontSize: 36, color: C.ink }}>Your Website</div>
            </div>
            <div style={{ height: 230, borderRadius: 18, background: "linear-gradient(135deg,#FFD9BD,#E6DEFF)", marginTop: 28 }} />
            {[92, 80, 86].map((w, i) => (
              <div key={i} style={{ height: 18, width: `${w}%`, borderRadius: 9, background: C.hair, marginTop: 22 }} />
            ))}
          </div>
          <div
            style={{
              position: "absolute",
              left: 30,
              right: 30,
              bottom: 26,
              height: 100,
              borderRadius: 18,
              background: C.cream2,
              border: `4px ${dock > 0.6 ? "solid" : "dashed"} ${dock > 0.6 ? C.green : "rgba(124,112,153,0.5)"}`,
              boxSizing: "border-box",
              display: "flex",
              alignItems: "center",
              padding: "0 28px",
              gap: 18,
              fontFamily: FONT_MONO,
              fontWeight: 600,
              fontSize: 22,
              letterSpacing: 3,
              color: C.muted,
            }}
          >
            FOOTER
            <div style={{ fontSize: 22, letterSpacing: 0, color: C.green, opacity: ease(t, E.code + 0.15, E.code + 0.35) }}>{"<script …>"}</div>
            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 18px 8px 10px",
                borderRadius: 30,
                background: C.green,
                color: "#fff",
                fontSize: 24,
                letterSpacing: 3,
                opacity: clamp01(live * 2),
                scale: mix(0.5, 1, live),
              }}
            >
              <div style={{ width: 34, height: 34, borderRadius: 17, background: "rgba(255,255,255,0.25)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <CheckIcon size={22} />
              </div>
              LIVE
            </div>
          </div>
        </BrowserWindow>
      </div>
      {/* the code card: types, then flies into the footer */}
      <div
        style={{
          position: "absolute",
          left: 90,
          top: mix(950, 760, dock),
          width: 900,
          transformOrigin: "50% 50%",
          scale: mix(mix(0.92, 1, card), 0.25, dock),
          opacity: clamp01(card * 2) * (1 - ease(t, E.code + 0.05, E.code + 0.25)),
          translate: `${mix(0, -120, dock)}px 0px`,
        }}
      >
        <div style={{ borderRadius: 26, background: C.navy, overflow: "hidden", boxShadow: "0 30px 70px rgba(9,3,22,0.35)" }}>
          <div style={{ height: 58, background: C.navy2, display: "flex", alignItems: "center", gap: 10, padding: "0 26px", fontFamily: FONT_MONO, fontWeight: 600, fontSize: 22, color: "#9FB3CC" }}>
            {["#FF6A6A", "#FFC85A", "#5AD18B"].map((c) => (
              <div key={c} style={{ width: 14, height: 14, borderRadius: 7, background: c }} />
            ))}
            <span style={{ marginLeft: 14 }}>footer.html</span>
          </div>
          <div style={{ padding: "30px 36px", fontFamily: FONT_MONO, fontWeight: 500, fontSize: 31, whiteSpace: "pre", color: "#C9D6E8" }}>
            <Code n={chars} />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
