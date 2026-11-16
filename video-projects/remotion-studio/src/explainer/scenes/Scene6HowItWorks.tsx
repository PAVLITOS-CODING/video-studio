import type { ReactNode } from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { ease, lin } from "../anim";
import { C, FONT_MONO, FONT_SANS } from "../theme";
import {
  AdPopup,
  Article,
  Backdrop,
  BedIcon,
  BoatIcon,
  BrowserWindow,
  CaptionLine,
  Captions,
  IconTile,
  Rise,
  ScanIcon,
} from "../ui";

export const SCENE6_FRAMES = 780;

const STEP = 195;

const lines: CaptionLine[] = [
  { text: "The software reads the article.", from: 10, to: 185 },
  { text: "It spots the words a business might care about.", from: STEP + 10, to: 2 * STEP - 10 },
  { text: "It matches each word with a business that fits.", from: 2 * STEP + 10, to: 3 * STEP - 10 },
  { text: "And shows the card right on the word.", from: 3 * STEP + 10, to: 4 * STEP - 5 },
];

const STEPS = [
  { n: "01", pill: "Read", title: "Analyzes the Article", desc: "Identifies the main topic and meaning." },
  { n: "02", pill: "Spot", title: "Identifies Relevant Keywords", desc: "Finds words where a relevant ad can fit naturally." },
  { n: "03", pill: "Match", title: "Matches the Advertisement", desc: "Pairs each word with a business that fits." },
  { n: "04", pill: "Show", title: "Displays It in Context", desc: "The ad appears at the word, without hiding the article." },
];

/* ---------------- stepper ---------------- */

const Stepper: React.FC = () => {
  const frame = useCurrentFrame();
  const active = Math.min(3, Math.floor(frame / STEP));
  return (
    <div
      style={{
        position: "absolute",
        top: 56,
        left: 150,
        display: "flex",
        gap: 20,
        fontFamily: FONT_SANS,
      }}
    >
      {STEPS.map((s, i) => {
        const on = i === active;
        const done = i < active;
        return (
          <div
            key={s.n}
            style={{
              width: 380,
              height: 64,
              borderRadius: 32,
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "0 26px",
              boxSizing: "border-box",
              background: on ? C.orange : done ? C.cream3 : C.cream2,
              color: on ? "#fff" : done ? C.soft : C.muted,
              fontWeight: 600,
              fontSize: 30,
            }}
          >
            <span style={{ fontFamily: FONT_MONO, fontSize: 24 }}>{s.n}</span>
            {s.pill}
          </div>
        );
      })}
    </div>
  );
};

/* ---------------- right panel ---------------- */

const PanelShell: React.FC<{
  index: number;
  children: ReactNode;
}> = ({ index, children }) => {
  const frame = useCurrentFrame();
  const f = frame - index * STEP;
  const o = Math.min(ease(f, 0, 14), 1 - ease(f, STEP - 14, STEP));
  if (o <= 0.001) return null;
  const s = STEPS[index];
  return (
    <div
      style={{
        position: "absolute",
        left: 1130,
        top: 170,
        width: 700,
        height: 610,
        opacity: o,
        translate: `0px ${(1 - o) * 18}px`,
        fontFamily: FONT_SANS,
      }}
    >
      <div
        style={{
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 26,
          letterSpacing: 3,
          color: C.orange,
        }}
      >
        STEP {s.n}
      </div>
      <div
        style={{
          fontWeight: 700,
          fontSize: 54,
          lineHeight: 1.1,
          letterSpacing: -1.5,
          color: C.ink,
          margin: "10px 0 14px",
        }}
      >
        {s.title}
      </div>
      <div style={{ fontSize: 30, color: C.soft, lineHeight: 1.35 }}>{s.desc}</div>
      <div style={{ position: "relative", marginTop: 36, height: 340 }}>
        {/* children use step-relative frames */}
        <Sequence from={index * STEP} layout="none">
          {children}
        </Sequence>
      </div>
    </div>
  );
};

const Chip: React.FC<{ label: string; start: number; style?: React.CSSProperties }> = ({
  label,
  start,
  style,
}) => (
  <Rise
    start={start}
    dist={24}
    style={{
      display: "inline-block",
      padding: "10px 26px",
      borderRadius: 40,
      border: `3px solid ${C.orange}`,
      background: "rgba(255,106,31,0.12)",
      color: C.orangeDeep,
      fontWeight: 600,
      fontSize: 38,
      fontFamily: FONT_SANS,
      ...style,
    }}
  >
    {label}
  </Rise>
);

const MiniAd: React.FC<{
  icon: ReactNode;
  title: string;
  start: number;
  top: number;
}> = ({ icon, title, start, top }) => (
  <Rise
    start={start}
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
      boxShadow: "0 18px 40px rgba(9,3,22,0.3)",
    }}
  >
    <div
      style={{
        width: 64,
        height: 64,
        borderRadius: 16,
        background: "linear-gradient(135deg,#FF8C4A,#FF4F8B)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {icon}
    </div>
    <div>
      <div
        style={{
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 14,
          letterSpacing: 1.5,
          color: C.orangeLight,
        }}
      >
        EXAMPLE AD
      </div>
      <div style={{ fontWeight: 700, fontSize: 34, color: C.cream }}>{title}</div>
    </div>
  </Rise>
);

const Connector: React.FC<{ y1: number; y2: number; start: number }> = ({
  y1,
  y2,
  start,
}) => {
  const frame = useCurrentFrame();
  const p = ease(frame, start, start + 30);
  return (
    <svg
      width="700"
      height="340"
      style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}
    >
      <path
        d={`M 250 ${y1} C 320 ${y1}, 330 ${y2}, 392 ${y2}`}
        stroke={C.orange}
        strokeWidth="4"
        strokeDasharray="3 10"
        strokeLinecap="round"
        fill="none"
        opacity={p}
      />
      <circle cx={250} cy={y1} r="7" fill={C.orange} opacity={p} />
      <circle cx={392} cy={y2} r="7" fill={C.orange} opacity={p} />
    </svg>
  );
};

/* ---------------- article side ---------------- */

const ScanBeam: React.FC = () => {
  const frame = useCurrentFrame();
  const top = lin(frame, 20, 170, -110, 560);
  const o = ease(frame, 15, 30) * (1 - ease(frame, 165, 185));
  if (o <= 0.001) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top,
        height: 110,
        opacity: o,
        background:
          "linear-gradient(180deg, rgba(141,120,246,0) 0%, rgba(141,120,246,0.28) 80%, rgba(141,120,246,0.55) 100%)",
        borderBottom: `4px solid ${C.violet}`,
      }}
    />
  );
};

const HotelPopup: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AdPopup
      p={ease(frame, 3 * STEP + 25, 3 * STEP + 55)}
      width={470}
      shift={-70}
      scale={0.8}
    />
  );
};

export const Scene6HowItWorks: React.FC = () => {
  const frame = useCurrentFrame();
  const crete = ease(frame, STEP + 30, STEP + 50);
  const hotel = ease(frame, STEP + 75, STEP + 95);
  const ferry = ease(frame, STEP + 120, STEP + 140);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Stepper />

      <Rise start={0} style={{ position: "absolute", left: 90, top: 170 }}>
        <BrowserWindow width={980} height={560}>
          <Article
            fontSize={37}
            heroH={170}
            pad={40}
            crete={crete}
            hotel={hotel}
            ferry={ferry}
            hotelOverlay={<HotelPopup />}
          />
          <ScanBeam />
        </BrowserWindow>
      </Rise>

      {/* Step 1: read */}
      <PanelShell index={0}>
        <Rise start={40} style={{ display: "flex", gap: 30, alignItems: "center" }}>
          <IconTile size={130}>
            <ScanIcon size={74} />
          </IconTile>
          <div>
            <div
              style={{
                fontFamily: FONT_MONO,
                fontWeight: 600,
                fontSize: 20,
                letterSpacing: 2,
                color: C.muted,
              }}
            >
              MAIN TOPIC
            </div>
            <Rise start={110} dist={14}>
              <div style={{ fontWeight: 700, fontSize: 52, color: C.ink }}>
                A holiday in Crete
              </div>
            </Rise>
          </div>
        </Rise>
      </PanelShell>

      {/* Step 2: spot words */}
      <PanelShell index={1}>
        <div
          style={{
            fontFamily: FONT_MONO,
            fontWeight: 600,
            fontSize: 20,
            letterSpacing: 2,
            color: C.muted,
            marginBottom: 18,
          }}
        >
          WORDS A BUSINESS MIGHT CARE ABOUT
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20, alignItems: "flex-start" }}>
          <Chip label="Crete" start={30} />
          <Chip label="hotel" start={75} />
          <Chip label="ferry tickets" start={120} />
        </div>
      </PanelShell>

      {/* Step 3: match */}
      <PanelShell index={2}>
        <Connector y1={80} y2={80} start={30} />
        <Connector y1={255} y2={255} start={90} />
        <Chip label="hotel" start={20} style={{ position: "absolute", left: 0, top: 36 }} />
        <MiniAd icon={<BedIcon size={36} />} title="Hotel ad" start={50} top={15} />
        <Chip label="ferry tickets" start={80} style={{ position: "absolute", left: 0, top: 211 }} />
        <MiniAd icon={<BoatIcon size={36} />} title="Ferry ad" start={110} top={190} />
        <Rise
          start={130}
          style={{
            position: "absolute",
            left: 400,
            top: 335 - 18,
            fontFamily: FONT_MONO,
            fontWeight: 600,
            fontSize: 17,
            letterSpacing: 1.5,
            color: C.muted,
          }}
        >
          ILLUSTRATIVE EXAMPLES
        </Rise>
      </PanelShell>

      {/* Step 4: show */}
      <PanelShell index={3}>
        <Rise
          start={50}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 22,
            padding: "26px 30px",
            borderRadius: 24,
            background: C.greenBg,
            color: C.green,
            fontWeight: 600,
            fontSize: 40,
            lineHeight: 1.2,
          }}
        >
          <span style={{ fontSize: 56 }}>✓</span>
          <span>The article stays fully visible</span>
        </Rise>
      </PanelShell>

      <Captions lines={lines} />
    </AbsoluteFill>
  );
};
