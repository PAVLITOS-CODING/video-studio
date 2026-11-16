import { AbsoluteFill, useCurrentFrame } from "remotion";
import { between, ease } from "../anim";
import { C, FONT_MONO, FONT_SANS } from "../theme";
import { Backdrop, CaptionLine, Captions, Rise } from "../ui";

export const SCENE7_FRAMES = 420;

const lines: CaptionLine[] = [
  {
    text: "Add one small line to your website — usually in the footer.",
    from: 10,
    to: 135,
  },
  {
    text: "Create your ads and choose the words they should appear on.",
    from: 145,
    to: 275,
  },
  {
    text: "Switch it on. Your website keeps working as before.",
    from: 285,
    to: 410,
  },
];

const ITEMS = [
  { n: "1", title: "Add a single script", sub: "Usually in the footer of your site", a: 15, b: 150 },
  { n: "2", title: "Create your ads", sub: "Choose the words they appear on", a: 150, b: 290 },
  { n: "3", title: "Switch it on", sub: "Ads appear in relevant articles", a: 290, b: 9999 },
];

const Item: React.FC<{ i: number }> = ({ i }) => {
  const frame = useCurrentFrame();
  const it = ITEMS[i];
  const on = between(frame, it.a, it.b);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 26,
        padding: "26px 30px",
        borderRadius: 26,
        background: C.paper,
        border: `3px solid rgba(255,106,31,${0.7 * on})`,
        boxShadow: `0 ${10 + 14 * on}px ${28 + 24 * on}px rgba(28,21,56,${0.06 + 0.08 * on})`,
        opacity: 0.55 + 0.45 * on,
        fontFamily: FONT_SANS,
        width: 640,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          width: 76,
          height: 76,
          borderRadius: 38,
          flexShrink: 0,
          background: `linear-gradient(135deg, ${C.orangeLight}, ${C.orange})`,
          color: "#fff",
          fontWeight: 700,
          fontSize: 40,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {it.n}
      </div>
      <div>
        <div style={{ fontWeight: 700, fontSize: 44, color: C.ink, letterSpacing: -1 }}>
          {it.title}
        </div>
        <div style={{ fontSize: 26, color: C.soft, marginTop: 4 }}>{it.sub}</div>
      </div>
    </div>
  );
};

const CodeCard: React.FC = () => {
  const frame = useCurrentFrame();
  const reveal = ease(frame, 30, 90, 100, 0);
  return (
    <div
      style={{
        width: 1020,
        height: 160,
        borderRadius: 24,
        background: C.navy,
        overflow: "hidden",
        boxShadow: "0 24px 56px rgba(9,3,22,0.3)",
      }}
    >
      <div
        style={{
          height: 54,
          background: C.navy2,
          display: "flex",
          alignItems: "center",
          padding: "0 28px",
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 20,
          color: "#9FB3CC",
        }}
      >
        footer.html
      </div>
      <div
        style={{
          padding: "38px 48px",
          fontFamily: FONT_MONO,
          fontWeight: 500,
          fontSize: 21,
          whiteSpace: "nowrap",
          color: "#C9D6E8",
          clipPath: `inset(0 ${reveal}% 0 0)`,
        }}
      >
        <span style={{ color: C.violet }}>&lt;script</span>{" "}
        <span style={{ color: C.orangeLight }}>async src</span>=
        <span style={{ color: "#7BE0B0" }}>
          &quot;https://api.adsintxt.com/js/intext.min.js&quot;
        </span>
        <span style={{ color: C.violet }}>&gt;&lt;/script&gt;</span>
      </div>
    </div>
  );
};

const FlowBox: React.FC<{
  title: string;
  sub: string;
  hot?: boolean;
}> = ({ title, sub, hot }) => (
  <div
    style={{
      width: 290,
      height: 130,
      borderRadius: 22,
      boxSizing: "border-box",
      background: hot ? `linear-gradient(135deg, ${C.orangeLight}, ${C.orange})` : C.paper,
      color: hot ? "#fff" : C.ink,
      border: hot ? "none" : `2px solid ${C.hair}`,
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      padding: "0 24px",
      fontFamily: FONT_SANS,
      boxShadow: "0 14px 34px rgba(28,21,56,0.1)",
    }}
  >
    <div style={{ fontWeight: 700, fontSize: 36 }}>{title}</div>
    <div style={{ fontSize: 20, opacity: hot ? 0.9 : 0.75, marginTop: 4 }}>{sub}</div>
  </div>
);

const Arrow: React.FC = () => (
  <svg width="75" height="30" viewBox="0 0 75 30">
    <path d="M4 15h60" stroke={C.orange} strokeWidth="5" strokeLinecap="round" />
    <path d="M54 5l12 10-12 10" stroke={C.orange} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

export const Scene7HowYouStart: React.FC = () => {
  const frame = useCurrentFrame();
  const live = ease(frame, 300, 330);
  return (
    <AbsoluteFill>
      <Backdrop />
      <div
        style={{
          position: "absolute",
          left: 100,
          top: 160,
          display: "flex",
          flexDirection: "column",
          gap: 26,
        }}
      >
        {ITEMS.map((_, i) => (
          <Rise key={i} start={5 + i * 12}>
            <Item i={i} />
          </Rise>
        ))}
      </div>

      <div style={{ position: "absolute", left: 800, top: 160 }}>
        <Rise start={20}>
          <CodeCard />
        </Rise>
        <Rise
          start={160}
          style={{
            marginTop: 50,
            display: "flex",
            alignItems: "center",
            gap: 0,
          }}
        >
          <FlowBox title="Your website" sub="Articles & content" />
          <Arrow />
          <FlowBox title="AdsInTxt" sub="Analysis & matching" hot />
          <Arrow />
          <FlowBox title="Campaigns" sub="Relevant advertisements" />
        </Rise>
        <div
          style={{
            marginTop: 40,
            display: "flex",
            alignItems: "center",
            gap: 22,
            padding: "22px 30px",
            borderRadius: 24,
            background: C.greenBg,
            fontFamily: FONT_SANS,
            width: 1020,
            boxSizing: "border-box",
            opacity: live,
            translate: `0px ${(1 - live) * 20}px`,
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              background: C.green,
              color: "#fff",
              fontSize: 34,
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            ✓
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 36, color: C.green }}>
              Integration active
            </div>
            <div style={{ fontSize: 28, color: C.soft }}>
              Your website continues operating as before
            </div>
          </div>
        </div>
      </div>
      <Captions lines={lines} />
    </AbsoluteFill>
  );
};
