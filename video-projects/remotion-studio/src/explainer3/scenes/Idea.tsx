import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_SANS } from "../../explainer/theme";
import { Bg, Words, lineWords, useT } from "../kit";
import { E, LINES } from "../tl";

const DarkKeyword: React.FC<{ amount: number; children: ReactNode; overlay?: ReactNode }> = ({ amount, children, overlay }) => (
  <span
    style={{
      position: "relative",
      display: "inline-block",
      padding: "0 6px",
      margin: "0 -6px",
      borderRadius: 10,
      color: amount > 0.5 ? C.orange : "rgba(255,248,241,0.9)",
      background: `rgba(255,106,31,${0.16 * amount})`,
      boxShadow: `inset 0 -5px 0 rgba(255,106,31,${amount}), 0 0 ${34 * amount}px rgba(255,106,31,${0.4 * amount})`,
    }}
  >
    {children}
    {overlay}
  </span>
);

export const Idea: React.FC = () => {
  const t = useT();
  const i2 = LINES.i2.t;
  const para = ease(t, i2 - 0.3, i2 + 0.6);
  const lit = ease(t, E.iCurious - 0.3, E.iCurious + 0.4);
  return (
    <AbsoluteFill>
      <Bg mode="dark" />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <Words words={lineWords("i1", ["helped"])} size={124} color={C.cream} width={1500} exit={LINES.i1.end + 0.4} />
      </AbsoluteFill>
      <div
        style={{
          position: "absolute",
          left: 310,
          top: 420,
          width: 1300,
          padding: "64px 70px",
          borderRadius: 36,
          boxSizing: "border-box",
          background: "linear-gradient(160deg, rgba(34,16,79,0.9), rgba(24,8,61,0.9))",
          border: "1px solid rgba(196,176,255,0.2)",
          boxShadow: "0 40px 100px rgba(0,0,0,0.5)",
          fontFamily: FONT_SANS,
          fontSize: 56,
          lineHeight: 1.5,
          whiteSpace: "nowrap",
          color: `rgba(255,248,241,${0.92 - lit * 0.45})`,
          opacity: para,
          translate: `0px ${(1 - para) * 60}px`,
        }}
      >
        <div>
          Planning a trip to Crete? Start with a{" "}
          <DarkKeyword amount={lit}>hotel</DarkKeyword>
          ,
        </div>
        <div>then look for ferry tickets to reach the island.</div>
      </div>
    </AbsoluteFill>
  );
};
