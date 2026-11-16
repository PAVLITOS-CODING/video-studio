import type { ReactNode } from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { ease, lin } from "../../explainer/anim";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { Bg, Burst, Camera, Chapter, Pop, Ring, clamp01, mix, sprT, useT } from "../kit";
import { AdCard, Article2, BrowserWindow, CheckIcon, Tag } from "../parts";
import { E, LINES, SC } from "../tl";

const bw = (t: number, a: number, b: number, d = 0.45): number =>
  ease(t, a, a + d) * (1 - ease(t, b, b + d));

const P1 = [SC.start.start, LINES.s2.t - 0.4];
const P2 = [LINES.s2.t - 0.4, LINES.s3.t - 0.3];
const P3 = [LINES.s3.t - 0.3, LINES.s4.t - 0.3];
const P4 = [LINES.s4.t - 0.3, SC.start.end];

/* ---------- top step pills ---------- */

const Pills: React.FC = () => {
  const t = useT();
  const items = ["Add one script", "Create your ads", "Switch it on"];
  const starts = [LINES.s1.t, LINES.s2.t, LINES.s3.t];
  const active = t >= starts[2] - 0.2 ? 2 : t >= starts[1] - 0.2 ? 1 : 0;
  const o = ease(t, SC.start.start + 0.3, SC.start.start + 0.9) * (1 - ease(t, P4[0] + 0.5, P4[0] + 1.0));
  if (o <= 0.01) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 64, display: "flex", justifyContent: "center", gap: 22, opacity: o, fontFamily: FONT_SANS }}>
      {items.map((s, i) => (
        <div
          key={s}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            padding: "0 30px 0 12px",
            height: 70,
            borderRadius: 35,
            background: i === active ? C.orange : i < active ? C.cream3 : C.cream2,
            color: i === active ? "#fff" : i < active ? C.soft : C.muted,
            fontWeight: 600,
            fontSize: 30,
          }}
        >
          <div style={{ width: 46, height: 46, borderRadius: 23, background: i === active ? "rgba(255,255,255,0.25)" : "rgba(28,21,56,0.08)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT_MONO, fontSize: 24 }}>
            {i < active ? <CheckIcon size={26} color={C.soft} /> : i + 1}
          </div>
          {s}
        </div>
      ))}
    </div>
  );
};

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
        boxShadow: `0 0 ${50 * footerGlow}px rgba(255,106,31,${0.5 * footerGlow})`,
        display: "flex",
        alignItems: "center",
        gap: 26,
        padding: "0 30px",
        boxSizing: "border-box",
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

/* ---------- part 1: one script in the footer ---------- */

const Part1: React.FC = () => {
  const t = useT();
  const o = bw(t, P1[0] - 0.1, P1[1]);
  if (o <= 0.01) return null;
  const win = sprT(t, P1[0] + 0.1, { damping: 17, stiffness: 85 });
  const code = sprT(t, E.sLine - 0.5, { damping: 15, stiffness: 100 });
  const chars = Math.floor(lin(t, E.sLine, E.sLine + 2.2, 0, CODE_LEN));
  const glow = bw(t, E.sFooter - 0.2, E.sFooter + 1.6, 0.4) * 0.85;
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <Camera
        origin="640px 840px"
        keys={[
          { t: P1[0], s: 1 },
          { t: E.sLine - 0.6, s: 1 },
          { t: E.sLine + 0.4, s: 1.06, y: -10 },
          { t: P1[1] - 0.3, s: 1.06, y: -10 },
        ]}
      >
        <div style={{ position: "absolute", left: 90, top: 190, opacity: win, scale: mix(0.9, 1, win), translate: `0px ${(1 - win) * 90}px` }}>
          <BrowserWindow width={1100} height={660} domain="your-website.example">
            <Site footerGlow={glow} />
            <div style={{ position: "absolute", left: 40, right: 40, bottom: 46, opacity: clamp01(code * 1.6), translate: `0px ${(1 - code) * 120}px` }}>
              <div style={{ borderRadius: 22, background: C.navy, boxShadow: "0 28px 60px rgba(9,3,22,0.4)", overflow: "hidden" }}>
                <div style={{ height: 46, background: C.navy2, display: "flex", alignItems: "center", padding: "0 24px", fontFamily: FONT_MONO, fontWeight: 600, fontSize: 18, color: "#9FB3CC" }}>
                  footer.html
                </div>
                <div style={{ padding: "26px 28px", fontFamily: FONT_MONO, fontWeight: 500, fontSize: 21, whiteSpace: "nowrap", color: "#C9D6E8", minHeight: 40 }}>
                  <CodeLine n={chars} />
                  {chars < CODE_LEN && chars > 0 ? <span style={{ color: C.orange }}>▌</span> : null}
                </div>
              </div>
            </div>
          </BrowserWindow>
        </div>
      </Camera>
      <div style={{ position: "absolute", left: 1300, top: 330, scale: mix(0.92, 1, win), translate: `0px ${(1 - win) * 40}px`, opacity: clamp01(win * 1.4) }}>
        <Img src={staticFile("brand/implementation.png")} style={{ width: 520, height: 520 }} />
      </div>
      <Pop t0={E.sLine + 2.3} from={0.6} style={{ position: "absolute", left: 1330, top: 230 }}>
        <Tag text="ONE SMALL LINE" size={28} />
      </Pop>
    </AbsoluteFill>
  );
};

/* ---------- part 2: dashboard (illustrative) ---------- */

const Field: React.FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <div style={{ marginBottom: 26 }}>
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
  const win = sprT(t, P2[0] + 0.1, { damping: 17, stiffness: 85 });
  const title = "Find a Hotel in Crete";
  const n = Math.floor(lin(t, LINES.s2.t + 0.6, LINES.s2.t + 2.0, 0, title.length));
  const chip = sprT(t, E.sWords + 0.2, { damping: 11, stiffness: 160 });
  const save = ease(t, E.sWords + 1.2, E.sWords + 1.6);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div style={{ position: "absolute", left: 180, top: 190, opacity: win, scale: mix(0.9, 1, win), translate: `0px ${(1 - win) * 90}px` }}>
        <BrowserWindow width={1000} height={660} domain="dashboard.example">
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
              <div style={{ fontFamily: FONT_SANS, fontWeight: 700, fontSize: 40, color: C.ink, marginBottom: 26 }}>Create an ad</div>
              <Field label="AD TITLE">
                {title.slice(0, n)}
                {n < title.length && n > 0 ? <span style={{ color: C.orange }}>▌</span> : null}
              </Field>
              <Field label="SHOW IT ON THESE WORDS">
                {chip > 0.01 ? (
                  <span style={{ scale: chip, opacity: chip, display: "inline-block", padding: "4px 20px", borderRadius: 30, border: `3px solid ${C.orange}`, background: "rgba(255,106,31,0.12)", color: C.orangeDeep, fontWeight: 600 }}>
                    hotel
                  </span>
                ) : (
                  <span style={{ color: C.muted }}>choose words…</span>
                )}
              </Field>
              <div style={{ display: "inline-block", padding: "16px 44px", borderRadius: 40, background: C.orange, color: "#fff", fontFamily: FONT_SANS, fontWeight: 600, fontSize: 30, opacity: 0.5 + 0.5 * save }}>
                Save ad
              </div>
            </div>
          </div>
        </BrowserWindow>
      </div>
      <Pop t0={P2[0] + 0.5} from={0.8} style={{ position: "absolute", left: 1290, top: 250 }}>
        <Tag text="ILLUSTRATIVE" size={24} bg={C.ink} />
      </Pop>
      <div style={{ position: "absolute", left: 1290, top: 340, width: 520, fontFamily: FONT_SANS, fontSize: 38, lineHeight: 1.35, color: C.soft, opacity: ease(t, LINES.s2.t + 1.0, LINES.s2.t + 1.6) }}>
        Create the ads.
        <br />
        Choose the <span style={{ color: C.orange, fontWeight: 600 }}>words</span> they appear on.
      </div>
    </AbsoluteFill>
  );
};

/* ---------- part 3: switch it on ---------- */

const Part3: React.FC = () => {
  const t = useT();
  const o = bw(t, P3[0] - 0.1, P3[1]);
  if (o <= 0.01) return null;
  const win = sprT(t, P3[0] + 0.1, { damping: 17, stiffness: 85 });
  const on = ease(t, E.toggle, E.toggle + 0.3);
  const card = sprT(t, E.toggle + 0.8, { damping: 11, stiffness: 150 });
  const pill = sprT(t, E.toggle + 1.3, { damping: 12, stiffness: 140 });
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div style={{ position: "absolute", left: 120, top: 330 }}>
        <div
          style={{
            width: 460,
            height: 230,
            borderRadius: 115,
            background: on > 0.5 ? C.green : "#CFC6DD",
            padding: 16,
            boxSizing: "border-box",
            boxShadow: `0 24px 60px rgba(28,21,56,0.18), 0 0 ${on * 70}px rgba(15,157,107,0.55)`,
            position: "relative",
          }}
        >
          <div style={{ position: "absolute", left: 16 + on * 230, top: 16, width: 198, height: 198, borderRadius: 99, background: "#fff", boxShadow: "0 8px 20px rgba(0,0,0,0.2)" }} />
          <div style={{ position: "absolute", left: 60, top: 80, fontFamily: FONT_MONO, fontWeight: 600, fontSize: 56, letterSpacing: 4, color: "#fff", opacity: on }}>ON</div>
        </div>
        <div style={{ marginTop: 40, fontFamily: FONT_SANS, fontWeight: 700, fontSize: 52, color: C.ink, letterSpacing: -1 }}>Ads on your website</div>
        <div style={{ position: "absolute", left: 230, top: 115 }}>
          <Ring t0={E.toggle} size={900} dur={1.0} color={C.green} width={10} />
          <Burst t0={E.toggle} count={14} radius={520} />
        </div>
      </div>
      <div style={{ position: "absolute", left: 760, top: 210, opacity: win, scale: mix(0.9, 1, win), translate: `${(1 - win) * 120}px 0px` }}>
        <BrowserWindow width={1050} height={550}>
          <Article2
            fontSize={34}
            heroH={150}
            pad={40}
            hotel={on}
            beatHotel={card > 0.1}
            hotelOverlay={<AdCard p={card} width={500} shift={-120} scale={0.8} />}
          />
        </BrowserWindow>
      </div>
      {pill > 0.01 ? (
        <div style={{ position: "absolute", left: 760, top: 850, display: "flex", alignItems: "center", gap: 20, padding: "20px 34px", borderRadius: 60, background: C.greenBg, fontFamily: FONT_SANS, scale: pill, opacity: clamp01(pill * 1.6), transformOrigin: "0% 50%" }}>
          <div style={{ width: 54, height: 54, borderRadius: 27, background: C.green, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <CheckIcon size={32} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 34, color: C.green }}>Integration active</div>
            <div style={{ fontSize: 26, color: C.soft }}>Your website continues operating as before</div>
          </div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

/* ---------- part 4: nothing else changes ---------- */

const Part4: React.FC = () => {
  const t = useT();
  const o = bw(t, P4[0] - 0.1, P4[1] + 0.8, 0.5);
  if (o <= 0.01) return null;
  const win = sprT(t, P4[0] + 0.1, { damping: 17, stiffness: 85 });
  const eq = sprT(t, E.sRedesign - 0.2, { damping: 10, stiffness: 160 });
  const ck1 = sprT(t, E.sRedesign + 0.5, { damping: 11, stiffness: 160 });
  const ck2 = sprT(t, E.sRedesign + 1.3, { damping: 11, stiffness: 160 });
  const mini = (withCard: boolean) => (
    <BrowserWindow width={640} height={480}>
      <Site footerGlow={0} />
      {withCard ? (
        <div style={{ position: "absolute", left: 40, top: 130, width: 560, height: 70, borderRadius: 14, background: C.navy, display: "flex", alignItems: "center", gap: 14, padding: "0 20px", boxSizing: "border-box" }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: "linear-gradient(135deg,#FF8C4A,#FF4F8B)" }} />
          <div style={{ fontFamily: FONT_SANS, fontWeight: 600, fontSize: 26, color: C.cream }}>Find a Hotel in Crete</div>
        </div>
      ) : null}
    </BrowserWindow>
  );
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div style={{ position: "absolute", left: 140, top: 260, opacity: win, scale: mix(0.9, 1, win), translate: `-60px ${(1 - win) * 80}px` }}>
        <div style={{ marginBottom: 18 }}>
          <Tag text="BEFORE" size={22} bg={C.ink} />
        </div>
        {mini(false)}
      </div>
      <div style={{ position: "absolute", left: 1140, top: 260, opacity: win, scale: mix(0.9, 1, win), translate: `60px ${(1 - win) * 80}px` }}>
        <div style={{ marginBottom: 18 }}>
          <Tag text="AFTER" size={22} bg={C.orange} />
        </div>
        {mini(true)}
      </div>
      <div style={{ position: "absolute", left: 870, top: 480, width: 180, textAlign: "center", fontFamily: FONT_SANS, fontWeight: 700, fontSize: 150, color: C.green, scale: eq, opacity: clamp01(eq * 1.6), lineHeight: 1 }}>
        =
      </div>
      <div style={{ position: "absolute", left: 140, top: 860, display: "flex", gap: 60 }}>
        {[
          { t: "Same design", s: ck1 },
          { t: "Same publishing process", s: ck2 },
        ].map((c) => (
          <div key={c.t} style={{ display: "flex", alignItems: "center", gap: 16, fontFamily: FONT_SANS, fontWeight: 600, fontSize: 38, color: C.ink, scale: c.s, opacity: clamp01(c.s * 1.6), transformOrigin: "0% 50%" }}>
            <div style={{ width: 50, height: 50, borderRadius: 25, background: C.green, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <CheckIcon size={30} />
            </div>
            {c.t}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

export const Start: React.FC = () => (
  <AbsoluteFill>
    <Bg mode="light" />
    <Chapter text="GETTING STARTED" t0={SC.start.start + 0.5} t1={P4[0]} />
    <Pills />
    <Part1 />
    <Part2 />
    <Part3 />
    <Part4 />
  </AbsoluteFill>
);
