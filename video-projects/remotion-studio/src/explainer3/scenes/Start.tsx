import { AbsoluteFill } from "remotion";
import { ease, lin } from "../../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { Bg, Pop, clamp01, mix, sprT, useT } from "../kit";
import { AdCard, Article2, BrowserWindow } from "../parts";
import { E, LINES, SC } from "../tl";

const bw = (t: number, a: number, b: number, d = 0.45): number => ease(t, a, a + d) * (1 - ease(t, b, b + d));

const P1 = [SC.start.start, LINES.s2.t - 0.4];
const P2 = [LINES.s2.t - 0.4, LINES.s3.t - 0.3];
const P3 = [LINES.s3.t - 0.3, SC.start.end + 0.5];

/* ---------- generic website skeleton ---------- */

const Site: React.FC<{ footerGlow: number }> = ({ footerGlow }) => (
  <div style={{ position: "relative", width: "100%", height: "100%", padding: "26px 36px", boxSizing: "border-box", fontFamily: FONT_SANS }}>
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <div style={{ width: 56, height: 56, borderRadius: 16, background: C.violet, opacity: 0.8 }} />
      <div style={{ fontWeight: 700, fontSize: 34, color: C.ink }}>Daily Travel</div>
      <div style={{ marginLeft: "auto", display: "flex", gap: 14 }}>
        {[90, 70, 100].map((w, i) => (
          <div key={i} style={{ width: w, height: 16, borderRadius: 8, background: C.hair }} />
        ))}
      </div>
    </div>
    <div style={{ display: "flex", gap: 30, marginTop: 34 }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ flex: 1 }}>
          <div style={{ height: 150, borderRadius: 16, background: i === 1 ? "linear-gradient(135deg,#FFD9BD,#E6DEFF)" : C.cream2 }} />
          <div style={{ height: 16, width: "90%", borderRadius: 8, background: C.hair, marginTop: 18 }} />
          <div style={{ height: 16, width: "60%", borderRadius: 8, background: C.hair, marginTop: 12 }} />
        </div>
      ))}
    </div>
    <div
      style={{
        position: "absolute",
        left: 36,
        right: 36,
        bottom: 30,
        height: 92,
        borderRadius: 18,
        background: C.cream2,
        border: `4px solid rgba(255,106,31,${footerGlow})`,
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        gap: 26,
        padding: "0 30px",
      }}
    >
      <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 18, letterSpacing: 3, color: C.muted }}>FOOTER</div>
      {[120, 90, 140, 100].map((w, i) => (
        <div key={i} style={{ width: w, height: 14, borderRadius: 7, background: C.hair }} />
      ))}
    </div>
  </div>
);

const SEGS: [string, string][] = [
  ["<script", C.violet],
  [" async src", C.orangeLight],
  ["=", "#C9D6E8"],
  ['"https://api.adsintxt.com/js/intext.min.js"', "#7BE0B0"],
  ["></script>", C.violet],
];
const CODE_LEN = SEGS.reduce((n, s) => n + s[0].length, 0);

const CodeLine: React.FC<{ n: number }> = ({ n }) => {
  let left = n;
  return (
    <>
      {SEGS.map(([txt, col], i) => {
        const take = Math.max(0, Math.min(txt.length, left));
        left -= txt.length;
        return (
          <span key={i} style={{ color: col }}>
            {txt.slice(0, take)}
          </span>
        );
      })}
    </>
  );
};

/* ---------- 1: one line in the footer ---------- */

const Part1: React.FC = () => {
  const t = useT();
  const o = bw(t, P1[0] - 0.1, P1[1]);
  if (o <= 0.01) return null;
  const win = sprT(t, P1[0] + 0.1, { damping: 17 });
  const code = sprT(t, E.sLine - 0.5, { damping: 15 });
  const chars = Math.floor(lin(t, E.sLine, E.sLine + 2.2, 0, CODE_LEN));
  const glow = bw(t, E.sFooter - 0.3, P1[1] - 0.3, 0.4) * 0.85;
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div style={{ position: "absolute", left: 410, top: 190, opacity: win, scale: mix(0.94, 1, win), translate: `0px ${(1 - win) * 70}px` }}>
        <BrowserWindow width={1100} height={660} domain="your-website.example">
          <Site footerGlow={glow} />
          {/* the code card sits just above the footer (never on top of it) */}
          <div style={{ position: "absolute", left: 40, right: 40, top: 342, opacity: clamp01(code * 1.6), translate: `0px ${(1 - code) * 40}px` }}>
            <div style={{ borderRadius: 22, background: C.navy, boxShadow: "0 2px 4px rgba(9,3,22,0.2), 0 24px 50px rgba(9,3,22,0.35)", overflow: "hidden" }}>
              <div style={{ height: 46, background: C.navy2, display: "flex", alignItems: "center", padding: "0 24px", fontFamily: FONT_MONO, fontWeight: 600, fontSize: 18, color: "#9FB3CC" }}>
                footer.html
              </div>
              <div style={{ padding: "26px 28px", fontFamily: FONT_MONO, fontWeight: 500, fontSize: 21, whiteSpace: "nowrap", color: "#C9D6E8", height: 38 }}>
                <CodeLine n={chars} />
                {chars < CODE_LEN && chars > 0 ? <span style={{ color: C.orange }}>▌</span> : null}
              </div>
            </div>
          </div>
        </BrowserWindow>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 2: dashboard (illustrative) ---------- */

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div style={{ marginBottom: 28 }}>
    <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 18, letterSpacing: 2, color: C.muted, marginBottom: 10 }}>{label}</div>
    <div style={{ minHeight: 64, borderRadius: 14, border: `3px solid ${C.hair}`, background: "#fff", display: "flex", alignItems: "center", gap: 12, padding: "0 20px", fontFamily: FONT_SANS, fontSize: 32, color: C.ink }}>
      {children}
    </div>
  </div>
);

const Part2: React.FC = () => {
  const t = useT();
  const o = bw(t, P2[0] - 0.1, P2[1]);
  if (o <= 0.01) return null;
  const win = sprT(t, P2[0] + 0.1, { damping: 17 });
  const title = "Find a Hotel in Crete";
  const n = Math.floor(lin(t, LINES.s2.t + 0.4, LINES.s2.t + 1.8, 0, title.length));
  const chip = sprT(t, E.sWords + 0.2, { damping: 12 });
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div style={{ position: "absolute", left: 410, top: 190, opacity: win, scale: mix(0.94, 1, win), translate: `0px ${(1 - win) * 70}px` }}>
        <BrowserWindow width={1100} height={600} domain="dashboard.example">
          <div style={{ display: "flex", height: "100%" }}>
            <div style={{ width: 240, background: C.cream2, padding: "30px 24px", fontFamily: FONT_SANS, fontWeight: 600, fontSize: 28, color: C.soft }}>
              <div style={{ marginBottom: 24, color: C.ink }}>Dashboard</div>
              {["Ads", "Campaigns", "Keywords"].map((m, i) => (
                <div key={m} style={{ padding: "14px 16px", borderRadius: 12, background: i === 0 ? C.orange : "transparent", color: i === 0 ? "#fff" : C.soft, marginBottom: 8 }}>
                  {m}
                </div>
              ))}
            </div>
            <div style={{ flex: 1, padding: "30px 40px" }}>
              <div style={{ fontFamily: FONT_SANS, fontWeight: 700, fontSize: 40, color: C.ink, marginBottom: 28 }}>Create an ad</div>
              <Field label="AD TITLE">
                {title.slice(0, n)}
                {n < title.length && n > 0 ? <span style={{ color: C.orange }}>▌</span> : null}
              </Field>
              <Field label="SHOW IT ON THESE WORDS">
                {chip > 0.01 ? (
                  <span style={{ scale: mix(0.9, 1, chip), opacity: chip, display: "inline-block", padding: "4px 20px", borderRadius: 30, border: `3px solid ${C.orange}`, background: "rgba(255,106,31,0.12)", color: C.orangeDeep, fontWeight: 600 }}>
                    hotel
                  </span>
                ) : (
                  <span style={{ color: C.muted }}>choose words…</span>
                )}
              </Field>
            </div>
          </div>
        </BrowserWindow>
      </div>
      <Pop t0={P2[0] + 0.6} from={0.95} style={{ position: "absolute", left: 410, top: 190 + 600 + 26, fontFamily: FONT_MONO, fontWeight: 600, fontSize: 18, letterSpacing: 3, color: C.muted }}>
        ILLUSTRATIVE EXAMPLE
      </Pop>
    </AbsoluteFill>
  );
};

/* ---------- 3: switch it on ---------- */

const Part3: React.FC = () => {
  const t = useT();
  const o = bw(t, P3[0] - 0.1, P3[1]);
  if (o <= 0.01) return null;
  const win = sprT(t, P3[0] + 0.1, { damping: 17 });
  const on = ease(t, E.toggle, E.toggle + 0.3);
  const card = sprT(t, E.toggle + 0.8, { damping: 12 });
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div style={{ position: "absolute", left: 130, top: 380 }}>
        <div
          style={{
            width: 440,
            height: 220,
            borderRadius: 110,
            background: on > 0.5 ? C.green : "#CFC6DD",
            padding: 16,
            boxSizing: "border-box",
            boxShadow: `0 20px 50px rgba(28,21,56,0.16), 0 0 ${on * 60}px rgba(15,157,107,0.45)`,
            position: "relative",
          }}
        >
          <div style={{ position: "absolute", left: 16 + on * 224, top: 16, width: 188, height: 188, borderRadius: 94, background: "#fff", boxShadow: "0 8px 20px rgba(0,0,0,0.2)" }} />
          <div style={{ position: "absolute", left: 56, top: 74, fontFamily: FONT_MONO, fontWeight: 600, fontSize: 52, letterSpacing: 4, color: "#fff", opacity: on }}>ON</div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 760, top: 230, opacity: win, scale: mix(0.94, 1, win), translate: `${(1 - win) * 100}px 0px` }}>
        <BrowserWindow width={1050} height={550}>
          <Article2 fontSize={34} heroH={150} pad={40} hotel={on} hotelOverlay={<AdCard p={card} width={500} shift={-120} scale={0.8} />} />
        </BrowserWindow>
      </div>
    </AbsoluteFill>
  );
};

export const Start: React.FC = () => (
  <AbsoluteFill>
    <Bg mode="light" />
    <Part1 />
    <Part2 />
    <Part3 />
  </AbsoluteFill>
);
