import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { BedIcon } from "../../explainer/ui";
import { C, FONT_MONO, FONT_SANS } from "../../explainer/theme";
import { Bg, Chapter, Pop, Ring, Words, clamp01, lineWords, mix, sprT, useT } from "../kit";
import { AdCard } from "../parts";
import { E, LINES, SC } from "../tl";

const DarkKeyword: React.FC<{ amount: number; overlay?: ReactNode; children: ReactNode }> = ({
  amount,
  overlay,
  children,
}) => {
  return (
    <span
      style={{
        position: "relative",
        display: "inline-block",
        padding: "0 6px",
        margin: "0 -6px",
        borderRadius: 10,
        color: amount > 0.5 ? C.orange : "rgba(255,248,241,0.9)",
        fontWeight: 400,
        background: `rgba(255,106,31,${0.16 * amount})`,
        boxShadow: `inset 0 -5px 0 rgba(255,106,31,${amount}), 0 0 ${34 * amount}px rgba(255,106,31,${0.42 * amount})`,
      }}
    >
      {children}
      {overlay}
    </span>
  );
};

const Struck: React.FC<{ label: string; t0: number; strike: number; x: number }> = ({
  label,
  t0,
  strike,
  x,
}) => {
  const t = useT();
  const p = sprT(t, t0, { damping: 14, stiffness: 150 });
  const s = ease(t, strike, strike + 0.4);
  const out = ease(t, E.iCard - 0.1, E.iCard + 0.5);
  if (p <= 0.001) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: 190,
        opacity: clamp01(p * 1.6) * (1 - out),
        scale: mix(0.7, 1, p),
        translate: `0px ${out * -40}px`,
      }}
    >
      <div
        style={{
          position: "relative",
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize: 50,
          letterSpacing: 3,
          color: "rgba(255,248,241,0.85)",
          padding: "18px 40px",
          borderRadius: 24,
          border: "3px solid rgba(255,248,241,0.35)",
          background: "rgba(255,255,255,0.05)",
        }}
      >
        {label}
        <div
          style={{
            position: "absolute",
            left: -8,
            top: "50%",
            height: 8,
            width: `${s * 108}%`,
            background: C.red,
            borderRadius: 6,
          }}
        />
      </div>
    </div>
  );
};

export const Idea: React.FC = () => {
  const t = useT();
  const t0 = SC.idea.start;
  const i2 = LINES.i2.t;
  const para = ease(t, i2 - 0.3, i2 + 0.5);
  const lit = ease(t, E.iCurious - 0.3, E.iCurious + 0.4);
  const dim = lit * 0.5;
  const q = sprT(t, E.iCurious - 0.1, { damping: 10, stiffness: 160 });
  const cardP = sprT(t, E.iCard, { damping: 12, stiffness: 150 });
  return (
    <AbsoluteFill>
      <Bg mode="dark" />
      <Chapter text="THE IDEA" t0={t0 + 0.6} t1={E.iPopup} dark />
      <AbsoluteFill>
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 80 }}>
          <Words
            words={lineWords("i1", ["help"])}
            size={124}
            color={C.cream}
            width={1500}
            exit={LINES.i1.end + 0.5}
          />
        </AbsoluteFill>

        <div
          style={{
            position: "absolute",
            left: 310,
            top: 470,
            width: 1300,
            padding: "56px 70px",
            borderRadius: 36,
            boxSizing: "border-box",
            background: "linear-gradient(160deg, rgba(34,16,79,0.9), rgba(24,8,61,0.9))",
            border: "2px solid rgba(196,176,255,0.2)",
            boxShadow: "0 40px 100px rgba(0,0,0,0.5)",
            fontFamily: FONT_SANS,
            fontSize: 56,
            lineHeight: 1.5,
            whiteSpace: "nowrap",
            color: `rgba(255,248,241,${0.92 - dim})`,
            opacity: para,
            translate: `0px ${(1 - para) * 70}px`,
          }}
        >
          <div>
            Planning a trip to Crete? Start with a{" "}
            <DarkKeyword
              amount={lit}
              overlay={
                <>
                  <div
                    style={{
                      position: "absolute",
                      left: "50%",
                      bottom: "100%",
                      marginBottom: 8,
                      translate: "-50% 0px",
                      scale: q,
                      opacity: q * (1 - ease(t, E.iCard - 0.3, E.iCard)),
                    }}
                  >
                    <div
                      style={{
                        width: 70,
                        height: 70,
                        borderRadius: 35,
                        background: C.violet,
                        color: "#fff",
                        fontWeight: 700,
                        fontSize: 42,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      ?
                    </div>
                  </div>
                  <AdCard
                    p={cardP}
                    width={520}
                    scale={0.82}
                    shift={-60}
                    icon={<BedIcon color="#fff" size={34} />}
                  />
                </>
              }
            >
              hotel
            </DarkKeyword>
            ,
          </div>
          <div>then look for ferry tickets to reach the island.</div>
          <Ring
            t0={E.iCurious}
            size={520}
            dur={1.0}
            color={C.orange}
            style={{ left: 880, top: 82 }}
          />
        </div>

        <Struck label="POP-UP" t0={E.iPopup - 0.4} strike={E.iPopup + 0.3} x={420} />
        <Struck label="BANNER" t0={E.iBanner - 0.4} strike={E.iBanner + 0.3} x={1020} />

        <Pop t0={E.iText - 0.2} from={0.9} style={{ position: "absolute", left: 0, right: 0, bottom: 150, textAlign: "center" }}>
          <div
            style={{
              display: "inline-block",
              fontFamily: FONT_MONO,
              fontWeight: 600,
              fontSize: 30,
              letterSpacing: 6,
              color: C.orangeLight,
            }}
          >
            ADVERTISING WITHIN CONTENT
          </div>
        </Pop>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
