import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { BedIcon, BoatIcon, IconTile, ScanIcon } from "../../explainer/ui";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import {
  Bg,
  Burst,
  Camera,
  Chapter,
  ELEV,
  Pop,
  Ring,
  Words,
  clamp01,
  lineWords,
  mix,
  sprT,
  useT,
} from "../kit";
import { AdCard, Article2, BrowserWindow, CheckIcon, EyeIcon, Tag } from "../parts";
import { E, LINES, SC } from "../tl";

const bw = (t: number, a: number, b: number, d = 0.4): number =>
  ease(t, a, a + d) * (1 - ease(t, b, b + d));

const ST = [LINES.k1.t, LINES.k2.t, LINES.k3.t, LINES.k4.t];
const LOOP = LINES.k5.t - 0.2; // 116.0
const SIGN = LINES.k6.t - 0.3;
const TOPICS = LINES.k7.t - 0.4;

const STEPS = [
  { n: "01", pill: "Read", title: "Analyzes the Article", desc: "Identifies the main topic and meaning." },
  { n: "02", pill: "Spot", title: "Identifies Relevant Keywords", desc: "Finds words where a relevant ad can fit naturally." },
  { n: "03", pill: "Match", title: "Matches the Advertisement", desc: "Pairs each word with a business that fits." },
  { n: "04", pill: "Show", title: "Displays It in Context", desc: "The ad appears at the word, without hiding the article." },
];

/* ---------------- stepper ---------------- */

const Stepper: React.FC = () => {
  const t = useT();
  const o = bw(t, LINES.k0.t + 0.8, LOOP + 3.6);
  if (o <= 0.01) return null;
  const active = t >= ST[3] - 0.1 ? 3 : t >= ST[2] - 0.1 ? 2 : t >= ST[1] - 0.1 ? 1 : t >= ST[0] - 0.1 ? 0 : -1;
  const fill = clamp01(
    active < 0
      ? 0
      : active === 3
        ? 1
        : (active + ease(t, ST[active], ST[active + 1])) / 3,
  );
  return (
    <div style={{ position: "absolute", left: 460, top: 70, width: 1000, height: 120, opacity: o, translate: `0px ${(1 - o) * -30}px` }}>
      <div style={{ position: "absolute", left: 32, right: 32, top: 30, height: 8, borderRadius: 4, background: C.cream3 }} />
      <div style={{ position: "absolute", left: 32, top: 30, width: (1000 - 64) * fill, height: 8, borderRadius: 4, background: C.orange }} />
      {STEPS.map((s, i) => {
        const x = 32 + ((1000 - 64) * i) / 3;
        const pop = sprT(t, LINES.k0.t + 1.0 + i * 0.22, { damping: 10, stiffness: 170 });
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
                boxShadow: on ? "0 0 0 10px rgba(255,106,31,0.18)" : "none",
              }}
            >
              {done ? <CheckIcon size={32} /> : s.n}
            </div>
            <div style={{ marginTop: 8, marginLeft: -20, marginRight: -20, fontFamily: FONT_SANS, fontWeight: 600, fontSize: 24, color: on ? C.ink : C.muted }}>
              {s.pill}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* ---------------- right panels ---------------- */

const Panel: React.FC<{ idx: number; a: number; b: number; children: ReactNode }> = ({
  idx,
  a,
  b,
  children,
}) => {
  const t = useT();
  const o = bw(t, a - 0.1, b - 0.35, 0.45);
  if (o <= 0.01) return null;
  const s = STEPS[idx];
  const sl = ease(t, a - 0.1, a + 0.6);
  return (
    <div style={{ position: "absolute", left: 1130, top: 215, width: 700, opacity: o, translate: `${(1 - sl) * 80}px 0px`, fontFamily: FONT_SANS }}>
      <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 26, letterSpacing: 4, color: C.orange }}>STEP {s.n}</div>
      <div style={{ fontWeight: 700, fontSize: 56, lineHeight: 1.08, letterSpacing: -1.5, color: C.ink, margin: "10px 0 14px" }}>{s.title}</div>
      <div style={{ fontSize: 30, color: C.soft, lineHeight: 1.35 }}>{s.desc}</div>
      <div style={{ position: "relative", marginTop: 34, height: 330 }}>{children}</div>
    </div>
  );
};

const Chip: React.FC<{ label: string; t0: number; style?: CSSProperties }> = ({ label, t0, style }) => (
  <Pop
    t0={t0}
    from={0.5}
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
    from={0.7}
    lift={30}
    style={{
      position: "absolute",
      left: 400,
      top,
      width: 300,
      height: 130,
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
    <div style={{ width: 64, height: 64, borderRadius: 16, background: "linear-gradient(135deg,#FF8C4A,#FF4F8B)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      {icon}
    </div>
    <div>
      <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 14, letterSpacing: 1.5, color: C.orangeLight }}>EXAMPLE AD</div>
      <div style={{ fontWeight: 700, fontSize: 34, color: C.cream }}>{title}</div>
    </div>
  </Pop>
);

const Connector: React.FC<{ y: number; t0: number }> = ({ y, t0 }) => {
  const t = useT();
  const p = ease(t, t0, t0 + 0.5);
  return (
    <svg width="700" height="330" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      <path d={`M 250 ${y} H 392`} stroke={C.orange} strokeWidth="5" strokeDasharray="3 10" strokeLinecap="round" fill="none" opacity={p} />
      <circle cx={250} cy={y} r={8} fill={C.orange} opacity={p} />
      <circle cx={392} cy={y} r={8} fill={C.orange} opacity={p} />
    </svg>
  );
};

/* ---------------- mini articles (any topic) ---------------- */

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
  cardSub: string;
  icon: ReactNode;
  shift?: number;
}> = ({ x, t0, cardT, eyebrow, title, before, keyword, after, cardTitle, cardSub, icon, shift = -30 }) => {
  const t = useT();
  const p = sprT(t, t0, { damping: 15, stiffness: 100 });
  const kw = ease(t, cardT - 0.5, cardT - 0.1);
  const cp = sprT(t, cardT, { damping: 12, stiffness: 160 });
  if (p <= 0.001) return null;
  return (
    <div style={{ position: "absolute", left: x, top: 270, opacity: clamp01(p * 1.6), scale: mix(0.92, 1, p), translate: `0px ${(1 - p) * 60}px` }}>
      <div style={{ marginBottom: 18 }}>
        <Tag text={eyebrow} size={22} bg={C.ink} />
      </div>
      <BrowserWindow width={540} height={470}>
        <div style={{ padding: "34px 36px", fontFamily: FONT_SANS }}>
          <div style={{ fontWeight: 700, fontSize: 42, lineHeight: 1.15, color: C.ink, letterSpacing: -1 }}>{title}</div>
          <div style={{ marginTop: 22, display: "flex", flexDirection: "column", gap: 14 }}>
            {[92, 100, 78].map((w, i) => (
              <div key={i} style={{ height: 13, width: `${w}%`, borderRadius: 7, background: C.hair }} />
            ))}
          </div>
          <div style={{ marginTop: 46, fontSize: 30, lineHeight: 1.5, color: C.soft }}>
            {before}{" "}
            <span
              style={{
                position: "relative",
                display: "inline-block",
                padding: "0 5px",
                margin: "0 -5px",
                borderRadius: 7,
                color: kw > 0.5 ? C.orange : C.soft,
                fontWeight: 500,
                background: `rgba(255,106,31,${0.16 * kw})`,
                boxShadow: `inset 0 -4px 0 rgba(255,106,31,${kw}), 0 0 ${24 * kw}px rgba(255,106,31,${0.3 * kw})`,
              }}
            >
              {keyword}
              <AdCard p={cp} width={430} shift={shift} scale={0.62} title={cardTitle} sub={cardSub} icon={icon} />
            </span>{" "}
            {after}
          </div>
        </div>
      </BrowserWindow>
    </div>
  );
};

/* ---------------- signpost ---------------- */

const Signpost: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = useT();
  const p = sprT(t, t0, { damping: 11, stiffness: 120 });
  if (p <= 0.001) return null;
  return (
    <div style={{ position: "absolute", left: 1270, top: 340, width: 520, height: 640, opacity: clamp01(p * 2) * (1 - ease(t, TOPICS - 0.4, TOPICS + 0.2)), transformOrigin: "50% 100%", scale: mix(0.85, 1, p), translate: `0px ${(1 - p) * 40}px` }}>
      <div style={{ position: "absolute", left: 238, top: 190, width: 46, height: 450, background: "linear-gradient(90deg,#B07B4F,#D49B6A,#B07B4F)", borderRadius: 10 }} />
      <div style={{ position: "absolute", left: 100, top: 520, width: 320, height: 40, borderRadius: "50%", background: "rgba(28,21,56,0.14)", filter: "blur(6px)" }} />
      <svg width="520" height="260" viewBox="0 0 520 260" style={{ position: "absolute", left: 0, top: 30 }}>
        <path d="M20 40 H400 L490 100 L400 160 H20 Z" fill={C.orange} />
        <path d="M20 40 H400 L490 100 L400 160 H20 Z" fill="none" stroke="rgba(0,0,0,0.12)" strokeWidth="6" />
        <circle cx="40" cy="100" r="6" fill="rgba(255,255,255,0.7)" />
      </svg>
      <div style={{ position: "absolute", left: 60, top: 70, display: "flex", alignItems: "center", gap: 20, fontFamily: FONT_SANS, fontWeight: 700, fontSize: 52, color: "#fff" }}>
        <BedIcon size={64} />
        Hotel
      </div>
    </div>
  );
};

/* ---------------- scene ---------------- */

export const How: React.FC = () => {
  const t = useT();
  const t0 = SC.how.start;
  const winIn = sprT(t, LINES.k0.end - 0.6, { damping: 17, stiffness: 85 });

  // step visuals on the article
  const scanA = ST[0] + 0.25;
  const scanT = ease(t, scanA, scanA + 3.4);
  const crete = ease(t, E.kCrete - 0.1, E.kCrete + 0.3);
  const hotel = ease(t, E.kHotel - 0.1, E.kHotel + 0.3);
  const ferry = ease(t, E.kFerry - 0.1, E.kFerry + 0.3);
  const cardT = ST[3] + 0.55;
  const cardP = sprT(t, cardT, { damping: 11, stiffness: 170 });
  const punch = t > cardT && t < cardT + 0.7 ? 0.02 * Math.pow(1 - (t - cardT) / 0.7, 3) : 0;

  // window layout: left column -> small in the analogy part
  const toSign = ease(t, SIGN - 0.2, SIGN + 0.9);
  const toTopics = ease(t, TOPICS - 0.3, TOPICS + 0.7);
  const winOpacity = (1 - toTopics) * winIn;
  const winX = mix(90, 130, toSign);
  const winS = mix(1, 0.86, toSign);

  const loopO = bw(t, LOOP, SIGN - 0.1, 0.5);
  // the four stages light up one after the other, on a steady 0.8 s rhythm (≈ every 2 beats)
  const loopStep = Math.floor(((t - LOOP) / 0.82) % 4);
  const scrollP = ease(t, LOOP, SIGN, 0, 18);

  return (
    <AbsoluteFill>
      <Bg mode="light" />
      <Chapter text="HOW IT WORKS" t0={t0 + 0.4} t1={LINES.k0.end} />
      <Camera keys={[{ t: t0, s: 1.0 }]}>
        <div style={{ position: "absolute", inset: 0, scale: 1 + punch }}>
          <Stepper />

          {/* opening words */}
          <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 120 }}>
            <Words words={lineWords("k0", ["four", "simple", "steps"])} size={110} width={1400} exit={LINES.k0.end + 0.5} />
          </AbsoluteFill>

          {/* article window */}
          <div style={{ position: "absolute", left: winX, top: 215, opacity: winOpacity, scale: winS * mix(0.9, 1, winIn), transformOrigin: "0% 0%", translate: `0px ${(1 - winIn) * 90}px` }}>
            <BrowserWindow width={960} height={560}>
              <Article2
                fontSize={34}
                heroH={150}
                pad={40}
                scroll={scrollP}
                crete={crete}
                hotel={hotel}
                ferry={ferry}
                beatHotel={cardP > 0.1}
                hotelOverlay={
                  <>
                    <AdCard p={cardP} width={500} shift={-130} scale={0.8} />
                    <div style={{ position: "absolute", left: 40, top: 22 }}>
                      <Ring t0={cardT} size={420} dur={0.9} color={C.orange} width={8} />
                      <Burst t0={cardT} count={12} radius={300} />
                    </div>
                  </>
                }
              />
              {scanT > 0 && scanT < 1 ? (
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: scanT * 760 - 110,
                    height: 110,
                    background: "linear-gradient(180deg, rgba(141,120,246,0) 0%, rgba(141,120,246,0.26) 80%, rgba(141,120,246,0.6) 100%)",
                    borderBottom: `4px solid ${C.violet}`,
                  }}
                />
              ) : null}
            </BrowserWindow>
          </div>

          {/* step panels */}
          <Panel idx={0} a={ST[0]} b={ST[1]}>
            <Pop t0={ST[0] + 1.2} from={0.8}>
              <div style={{ display: "flex", gap: 30, alignItems: "center" }}>
                <IconTile size={130}>
                  <ScanIcon size={74} />
                </IconTile>
                <div>
                  <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 20, letterSpacing: 2, color: C.muted }}>MAIN TOPIC</div>
                  <div style={{ fontWeight: 700, fontSize: 52, color: C.ink, opacity: ease(t, ST[0] + 2.6, ST[0] + 3.1) }}>
                    A holiday in Crete
                  </div>
                </div>
              </div>
            </Pop>
          </Panel>

          <Panel idx={1} a={ST[1]} b={ST[2]}>
            <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 20, letterSpacing: 2, color: C.muted, marginBottom: 18 }}>
              WORDS A BUSINESS MIGHT CARE ABOUT
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 20, alignItems: "flex-start" }}>
              <Chip label="Crete" t0={E.kCrete} />
              <Chip label="hotel" t0={E.kHotel} />
              <Chip label="ferry tickets" t0={E.kFerry} />
            </div>
          </Panel>

          <Panel idx={2} a={ST[2]} b={ST[3]}>
            <Connector y={80} t0={E.kMatches + 0.3} />
            <Connector y={255} t0={E.kMatches + 1.2} />
            <Chip label="hotel" t0={ST[2] + 0.2} style={{ position: "absolute", left: 0, top: 36 }} />
            <MiniAd icon={<BedIcon size={36} />} title="Hotel ad" t0={E.kMatches + 0.6} top={15} />
            <Chip label="ferry tickets" t0={ST[2] + 0.6} style={{ position: "absolute", left: 0, top: 211 }} />
            <MiniAd icon={<BoatIcon size={36} />} title="Ferry ad" t0={E.kMatches + 1.5} top={190} />
            <Pop t0={E.kMatches + 2} from={0.9} style={{ position: "absolute", left: 400, top: 322, fontFamily: FONT_MONO, fontWeight: 600, fontSize: 17, letterSpacing: 1.5, color: C.muted }}>
              ILLUSTRATIVE EXAMPLES
            </Pop>
          </Panel>

          <Panel idx={3} a={ST[3]} b={LOOP + 0.2}>
            <Pop
              t0={E.kCard - 0.2}
              from={0.8}
              style={{ display: "flex", alignItems: "center", gap: 22, padding: "26px 30px", borderRadius: 24, background: C.greenBg, color: C.green, fontWeight: 600, fontSize: 40, lineHeight: 1.2 }}
            >
              <span style={{ fontSize: 56 }}>✓</span>
              <span>The article stays fully visible</span>
            </Pop>
          </Panel>

          {/* automatic loop */}
          {loopO > 0.01 ? (
            <div style={{ position: "absolute", left: 1130, top: 215, width: 700, opacity: loopO, fontFamily: FONT_SANS }}>
              <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 26, letterSpacing: 4, color: C.orange }}>AUTOMATIC</div>
              <div style={{ fontWeight: 700, fontSize: 56, lineHeight: 1.08, letterSpacing: -1.5, color: C.ink, margin: "10px 0 40px" }}>
                While the reader simply reads
              </div>
              <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
                {STEPS.map((s, i) => {
                  const on = i === loopStep;
                  return (
                    <div key={s.n} style={{ display: "flex", alignItems: "center", gap: 20 }}>
                      <div
                        style={{
                          width: 124,
                          height: 124,
                          borderRadius: 30,
                          background: on ? `linear-gradient(135deg, ${C.orangeLight}, ${C.orange})` : C.paper,
                          color: on ? "#fff" : C.muted,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          fontFamily: FONT_SANS,
                          fontWeight: 600,
                          fontSize: 26,
                          scale: on ? 1.06 : 1,
                          boxShadow: on ? "0 18px 36px rgba(255,106,31,0.30)" : ELEV.sm,
                        }}
                      >
                        <span style={{ fontFamily: FONT_MONO, fontSize: 22 }}>{s.n}</span>
                        {s.pill}
                      </div>
                      {i < 3 ? <span style={{ color: C.orange, fontSize: 34, fontWeight: 700 }}>›</span> : null}
                    </div>
                  );
                })}
              </div>
              <div style={{ marginTop: 40, display: "flex", alignItems: "center", gap: 20 }}>
                <div style={{ width: 90, height: 90, borderRadius: 28, background: C.ink, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <EyeIcon closed={0} size={54} />
                </div>
                <div style={{ fontFamily: FONT_SANS, fontSize: 34, color: C.soft }}>The reader just keeps reading.</div>
              </div>
            </div>
          ) : null}

          {/* signpost */}
          <Signpost t0={E.kSign} />
          <Pop t0={SIGN + 0.3} from={0.9} style={{ position: "absolute", left: 1200, top: 100, width: 640 }}>
            <div style={{ opacity: 1 - toTopics }}>
              <Words words={lineWords("k6", ["signpost"])} size={50} align="left" width={640} gap={0.22} />
            </div>
          </Pop>

          {/* any topic */}
          <MiniArticle
            x={110}
            t0={TOPICS}
            cardT={TOPICS + 1.0}
            eyebrow="TRAVEL"
            title="How to Plan Your Holiday in Crete"
            before="Start with a"
            keyword="hotel"
            after="today."
            cardTitle="Find a Hotel in Crete"
            cardSub="Example advertiser"
            icon={<BedIcon size={26} />}
          />
          <MiniArticle
            x={690}
            t0={E.kFootball - 0.8}
            cardT={E.kFootball + 0.5}
            eyebrow="SPORTS"
            title="The Weekend Football Preview"
            before="Big weekend of"
            keyword="football"
            after="ahead."
            shift={110}
            cardTitle="Team Jerseys"
            cardSub="Example sports shop"
            icon={<span style={{ color: "#fff", fontWeight: 700, fontSize: 22 }}>⚽</span>}
          />
          <MiniArticle
            x={1270}
            t0={E.kCar - 0.8}
            cardT={E.kCar + 0.5}
            eyebrow="AUTO"
            title="Choosing Your Next Car"
            before="Buying a"
            keyword="new car"
            after="this year?"
            cardTitle="Car Insurance"
            cardSub="Example insurer"
            icon={<span style={{ color: "#fff", fontWeight: 700, fontSize: 22 }}>🚗</span>}
          />
          <div style={{ position: "absolute", left: 0, right: 0, top: 880, display: "flex", justifyContent: "center" }}>
            <Words
              words={[
                { text: "Any", t: E.kAny },
                { text: "topic.", t: E.kAny + 0.25 },
                { text: "A", t: E.kAny + 0.9 },
                { text: "matching", t: E.kAny + 1.1, emph: true },
                { text: "ad.", t: E.kAny + 1.35, emph: true },
              ]}
              size={86}
              width={1500}
            />
          </div>
        </div>
      </Camera>
    </AbsoluteFill>
  );
};
