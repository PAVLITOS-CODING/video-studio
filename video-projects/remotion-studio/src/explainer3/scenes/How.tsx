import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { BedIcon, BoatIcon, IconTile, ScanIcon } from "../../explainer/ui";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { Bg, Pop, clamp01, mix, sprT, useT } from "../kit";
import { AdCard, Article2, BrowserWindow, CheckIcon, Tag } from "../parts";
import { E, LINES } from "../tl";

const bw = (t: number, a: number, b: number, d = 0.4): number => ease(t, a, a + d) * (1 - ease(t, b, b + d));

const ST = [LINES.k1.t, LINES.k2.t, LINES.k3.t, LINES.k4.t];
const TOPICS = LINES.k7.t - 0.5;
const STEPS = [
  { n: "01", pill: "Read", title: "Analyzes the Article" },
  { n: "02", pill: "Spot", title: "Identifies Relevant Keywords" },
  { n: "03", pill: "Match", title: "Matches the Advertisement" },
  { n: "04", pill: "Show", title: "Displays It in Context" },
];

/* ---------------- stepper: appears centred while "four simple steps" is said, then glides up ---------------- */

const Stepper: React.FC = () => {
  const t = useT();
  const o = bw(t, LINES.k0.t + 0.1, TOPICS - 0.2, 0.5);
  if (o <= 0.01) return null;
  const y = mix(470, 70, ease(t, LINES.k0.end + 0.1, LINES.k0.end + 1.1));
  const active = t >= ST[3] - 0.1 ? 3 : t >= ST[2] - 0.1 ? 2 : t >= ST[1] - 0.1 ? 1 : t >= ST[0] - 0.1 ? 0 : -1;
  const fill = clamp01(active < 0 ? 0 : active === 3 ? 1 : (active + ease(t, ST[active], ST[active + 1])) / 3);
  return (
    <div style={{ position: "absolute", left: 460, top: y, width: 1000, height: 120, opacity: o }}>
      <div style={{ position: "absolute", left: 32, right: 32, top: 30, height: 8, borderRadius: 4, background: C.cream3 }} />
      <div style={{ position: "absolute", left: 32, top: 30, width: (1000 - 64) * fill, height: 8, borderRadius: 4, background: C.orange }} />
      {STEPS.map((s, i) => {
        const x = 32 + ((1000 - 64) * i) / 3;
        const pop = sprT(t, LINES.k0.t + 0.3 + i * 0.3, { damping: 14 });
        const on = i === active;
        const done = i < active;
        return (
          <div key={s.n} style={{ position: "absolute", left: x - 34, top: 0, width: 68, textAlign: "center", scale: mix(0.8, 1, pop), opacity: clamp01(pop * 2) }}>
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: 34,
                background: on || done ? C.orange : C.paper,
                color: on || done ? "#fff" : C.muted,
                border: on || done ? "none" : `3px solid ${C.hair}`,
                boxSizing: "border-box",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: FONT_MONO,
                fontWeight: 600,
                fontSize: 26,
                boxShadow: on ? "0 0 0 10px rgba(255,106,31,0.16)" : "none",
              }}
            >
              {done ? <CheckIcon size={32} /> : s.n}
            </div>
            <div style={{ marginTop: 10, marginLeft: -20, marginRight: -20, fontFamily: FONT_SANS, fontWeight: 600, fontSize: 24, color: on ? C.ink : C.muted }}>
              {s.pill}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* ---------------- right panel (title + one visual per step) ---------------- */

const Panel: React.FC<{ idx: number; a: number; b: number; children?: ReactNode }> = ({ idx, a, b, children }) => {
  const t = useT();
  const o = bw(t, a - 0.1, b - 0.35, 0.45);
  if (o <= 0.01) return null;
  const s = STEPS[idx];
  const sl = ease(t, a - 0.1, a + 0.6);
  return (
    <div style={{ position: "absolute", left: 1130, top: 215, width: 700, opacity: o, translate: `${(1 - sl) * 60}px 0px`, fontFamily: FONT_SANS }}>
      <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 24, letterSpacing: 4, color: C.orange }}>STEP {s.n}</div>
      <div style={{ fontWeight: 700, fontSize: 56, lineHeight: 1.1, letterSpacing: -1.5, color: C.ink, margin: "12px 0 0" }}>{s.title}</div>
      <div style={{ position: "relative", marginTop: 56, height: 300 }}>{children}</div>
    </div>
  );
};

const Chip: React.FC<{ label: string; t0: number; style?: CSSProperties }> = ({ label, t0, style }) => (
  <Pop
    t0={t0}
    from={0.8}
    style={{
      display: "inline-block",
      padding: "10px 28px",
      borderRadius: 40,
      border: `3px solid ${C.orange}`,
      background: "rgba(255,106,31,0.12)",
      color: C.orangeDeep,
      fontWeight: 600,
      fontSize: 40,
      fontFamily: FONT_SANS,
      ...style,
    }}
  >
    {label}
  </Pop>
);

const MiniAd: React.FC<{ icon: ReactNode; title: string; t0: number; top: number }> = ({ icon, title, t0, top }) => (
  <Pop
    t0={t0}
    from={0.85}
    style={{
      position: "absolute",
      left: 400,
      top,
      width: 300,
      height: 120,
      borderRadius: 22,
      background: `linear-gradient(160deg, ${C.navy2}, ${C.navy})`,
      display: "flex",
      alignItems: "center",
      gap: 18,
      padding: "0 22px",
      boxSizing: "border-box",
      boxShadow: "0 2px 4px rgba(9,3,22,0.15), 0 18px 40px rgba(9,3,22,0.25)",
    }}
  >
    <div style={{ width: 60, height: 60, borderRadius: 16, background: "linear-gradient(135deg,#FF8C4A,#FF4F8B)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      {icon}
    </div>
    <div style={{ fontWeight: 700, fontSize: 36, color: C.cream }}>{title}</div>
  </Pop>
);

/** dotted connector from the right edge of a chip (x1) to the left edge of an ad (x=400) at height y */
const Connector: React.FC<{ y: number; x1: number; t0: number }> = ({ y, x1, t0 }) => {
  const t = useT();
  const p = ease(t, t0, t0 + 0.5);
  return (
    <svg width="700" height="300" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      <path d={`M ${x1 + 16} ${y} H 386`} stroke={C.orange} strokeWidth="5" strokeDasharray="3 10" strokeLinecap="round" fill="none" opacity={p} />
    </svg>
  );
};

/* ---------------- "any topic" examples ---------------- */

const MiniArticle: React.FC<{
  x: number;
  t0: number;
  cardT: number;
  eyebrow: string;
  title: string;
  before: string;
  keyword: string;
  after: string;
  cardTitle: string;
  icon: ReactNode;
  shift: number;
}> = ({ x, t0, cardT, eyebrow, title, before, keyword, after, cardTitle, icon, shift }) => {
  const t = useT();
  const p = sprT(t, t0, { damping: 15 });
  const kw = ease(t, cardT - 0.5, cardT - 0.1);
  const cp = sprT(t, cardT, { damping: 12 });
  if (p <= 0.001) return null;
  return (
    <div style={{ position: "absolute", left: x, top: 290, opacity: clamp01(p * 1.6), scale: mix(0.94, 1, p), translate: `0px ${(1 - p) * 50}px` }}>
      <div style={{ marginBottom: 20 }}>
        <Tag text={eyebrow} size={22} bg={C.ink} />
      </div>
      <BrowserWindow width={540} height={440}>
        <div style={{ padding: "34px 36px", fontFamily: FONT_SANS }}>
          <div style={{ fontWeight: 700, fontSize: 40, lineHeight: 1.15, color: C.ink, letterSpacing: -1 }}>{title}</div>
          <div style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 14 }}>
            {[92, 100, 78].map((w, i) => (
              <div key={i} style={{ height: 13, width: `${w}%`, borderRadius: 7, background: C.hair }} />
            ))}
          </div>
          <div style={{ marginTop: 52, fontSize: 28, lineHeight: 1.5, color: C.soft, whiteSpace: "nowrap" }}>
            {before}{" "}
            <span
              style={{
                position: "relative",
                display: "inline-block",
                padding: "0 5px",
                margin: "0 -5px",
                borderRadius: 7,
                color: kw > 0.5 ? C.orange : C.soft,
                background: `rgba(255,106,31,${0.15 * kw})`,
                boxShadow: `inset 0 -4px 0 rgba(255,106,31,${kw}), 0 0 ${24 * kw}px rgba(255,106,31,${0.3 * kw})`,
              }}
            >
              {keyword}
              <AdCard p={cp} width={430} shift={shift} scale={0.62} title={cardTitle} sub="Example advertiser" icon={icon} />
            </span>{" "}
            {after}
          </div>
        </div>
      </BrowserWindow>
    </div>
  );
};

/* ---------------- scene ---------------- */

export const How: React.FC = () => {
  const t = useT();
  const winIn = sprT(t, LINES.k0.end - 0.2, { damping: 17 });
  const winOut = ease(t, TOPICS - 0.2, TOPICS + 0.3);

  const scanA = ST[0] + 0.25;
  const scanT = ease(t, scanA, scanA + 3.0);
  const crete = ease(t, E.kCrete - 0.1, E.kCrete + 0.3);
  const hotel = ease(t, E.kHotel - 0.1, E.kHotel + 0.3);
  const ferry = ease(t, E.kFerry - 0.1, E.kFerry + 0.3);
  const cardP = sprT(t, E.kCard - 0.25, { damping: 12 });
  const stepEnd = [ST[1], ST[2], ST[3], TOPICS];

  return (
    <AbsoluteFill>
      <Bg mode="light" />
      <Stepper />
      <div
        style={{
          position: "absolute",
          left: 90,
          top: 215,
          opacity: clamp01(winIn * 1.4) * (1 - winOut),
          scale: mix(0.94, 1, winIn),
          transformOrigin: "0% 0%",
          translate: `0px ${(1 - winIn) * 70}px`,
        }}
      >
        <BrowserWindow width={960} height={560}>
          <Article2
            fontSize={34}
            heroH={150}
            pad={40}
            crete={crete}
            hotel={hotel}
            ferry={ferry}
            hotelOverlay={<AdCard p={cardP} width={500} shift={-130} scale={0.8} />}
          />
          {scanT > 0 && scanT < 1 ? (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: scanT * 700 - 110,
                height: 110,
                background: "linear-gradient(180deg, rgba(141,120,246,0) 0%, rgba(141,120,246,0.24) 80%, rgba(141,120,246,0.5) 100%)",
                borderBottom: `3px solid ${C.violet}`,
              }}
            />
          ) : null}
        </BrowserWindow>
      </div>

      <Panel idx={0} a={ST[0]} b={stepEnd[0]}>
        <Pop t0={ST[0] + 1.0} from={0.9}>
          <div style={{ display: "flex", gap: 28, alignItems: "center" }}>
            <IconTile size={120}>
              <ScanIcon size={68} />
            </IconTile>
            <div style={{ fontWeight: 700, fontSize: 48, color: C.ink, opacity: ease(t, ST[0] + 2.2, ST[0] + 2.7) }}>A holiday in Crete</div>
          </div>
        </Pop>
      </Panel>

      <Panel idx={1} a={ST[1]} b={stepEnd[1]}>
        <div style={{ display: "flex", flexDirection: "column", gap: 22, alignItems: "flex-start" }}>
          <Chip label="Crete" t0={E.kCrete} />
          <Chip label="hotel" t0={E.kHotel} />
          <Chip label="ferry tickets" t0={E.kFerry} />
        </div>
      </Panel>

      <Panel idx={2} a={ST[2]} b={stepEnd[2]}>
        <Chip label="hotel" t0={ST[2] + 0.2} style={{ position: "absolute", left: 0, top: 20 }} />
        <Connector y={62} x1={158} t0={E.kMatches + 0.3} />
        <MiniAd icon={<BedIcon size={34} />} title="Hotel ad" t0={E.kMatches + 0.6} top={2} />
        <Chip label="ferry tickets" t0={ST[2] + 0.6} style={{ position: "absolute", left: 0, top: 170 }} />
        <Connector y={212} x1={286} t0={E.kMatches + 1.1} />
        <MiniAd icon={<BoatIcon size={34} />} title="Ferry ad" t0={E.kMatches + 1.4} top={152} />
        <Pop t0={E.kMatches + 1.8} from={0.95} style={{ position: "absolute", left: 400, top: 290, fontFamily: FONT_MONO, fontWeight: 600, fontSize: 16, letterSpacing: 2, color: C.muted }}>
          EXAMPLES
        </Pop>
      </Panel>

      <Panel idx={3} a={ST[3]} b={stepEnd[3]} />

      <MiniArticle
        x={330}
        t0={LINES.k7.t - 0.2}
        cardT={E.kFootball + 0.5}
        eyebrow="SPORTS"
        title="The Weekend Football Preview"
        before="Big weekend of"
        keyword="football"
        after="ahead."
        cardTitle="Team Jerseys"
        icon={<span style={{ fontSize: 22 }}>⚽</span>}
        shift={110}
      />
      <MiniArticle
        x={1050}
        t0={LINES.k7.t - 0.2}
        cardT={E.kCar + 0.5}
        eyebrow="AUTO"
        title="Choosing Your Next Car"
        before="Buying a"
        keyword="new car"
        after="this year?"
        cardTitle="Car Insurance"
        icon={<span style={{ fontSize: 22 }}>🚗</span>}
        shift={-30}
      />
    </AbsoluteFill>
  );
};
