import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { BedIcon, PersonIcon } from "../../explainer/ui";
import { C, FONT_SANS } from "../../explainer/theme";
import { Bg, Burst, Camera, Chapter, Ring, clamp01, mix, sprT, useT } from "../kit";
import { AdCard, Article2, BrowserWindow, CheckIcon, Pointer, Tag } from "../parts";
import { E, LINES, SC, wt } from "../tl";

const WIN = { left: 280, top: 215, w: 1360, h: 590 };
const CHROME = 56;
// the word "hotel" in window-content coordinates / screen coordinates
const HOTEL = { x: 757, y: 412 };
const HOTEL_SCREEN = { x: WIN.left + HOTEL.x, y: WIN.top + CHROME + HOTEL.y };

export const Demo: React.FC = () => {
  const t = useT();
  const t0 = SC.demo.start;
  const win = sprT(t, t0 + 0.05, { damping: 17, stiffness: 90 });
  const glow = ease(t, E.dGlow - 0.35, E.dGlow + 0.35);
  const cardP = sprT(t, E.cardOpen, { damping: 11, stiffness: 150 });
  const spot = glow * (1 - ease(t, E.dClick, E.dClick + 0.4));
  const bannerT = wt("d1", "banner");
  const ghost = ease(t, bannerT - 0.2, bannerT + 0.3) * (1 - ease(t, bannerT + 1.4, bannerT + 1.9));
  const kw = ease(t, E.dKeyword - 0.1, E.dKeyword + 0.4) * (1 - ease(t, E.dTap - 0.3, E.dTap + 0.1));
  const covered = ease(t, E.dCovered - 0.1, E.dCovered + 0.5);
  const bubble = sprT(t, E.dThinking - 0.2, { damping: 11, stiffness: 140 });

  // cursor path: enters from the lower right, glides to the word, clicks
  const cA = E.dTap - 0.75;
  const cp = ease(t, cA, E.dClick - 0.12);
  const cx = mix(1260, HOTEL.x + 4, cp);
  const cy = mix(560, HOTEL.y + 14, cp) - Math.sin(cp * Math.PI) * 50;
  const cursorO = ease(t, cA - 0.05, cA + 0.2) * (1 - ease(t, E.dClick + 1.6, E.dClick + 2.0));

  return (
    <AbsoluteFill>
      <Bg mode="light" />
      <Camera
        keys={[
          { t: t0, s: 1.0 },
          { t: E.cardOpen + 0.2, s: 1.0 },
          { t: E.cardOpen + 1.3, s: 1.28, x: 960 - HOTEL_SCREEN.x - 20, y: 560 - HOTEL_SCREEN.y },
          { t: E.dCovered - 0.7, s: 1.28, x: 960 - HOTEL_SCREEN.x - 20, y: 560 - HOTEL_SCREEN.y },
          { t: E.dCovered + 0.4, s: 1.0, x: 0, y: 0 },
          { t: SC.demo.end, s: 1.0 },
        ]}
        origin={`${HOTEL_SCREEN.x}px ${HOTEL_SCREEN.y}px`}
      >
        <div
          style={{
            position: "absolute",
            left: WIN.left,
            top: WIN.top,
            opacity: clamp01(win * 1.6),
            scale: mix(0.94, 1, win),
            translate: `0px ${(1 - win) * 80}px`,
          }}
        >
          <BrowserWindow width={WIN.w} height={WIN.h}>
            <Article2
              fontSize={40}
              t0={t0 + 0.3}
              hotel={glow}
              beatHotel={t < E.dClick + 0.2}
              hotelOverlay={<AdCard p={cardP} width={640} shift={-20} />}
            />
            {/* spotlight on the keyword */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: `radial-gradient(circle at ${HOTEL.x}px ${HOTEL.y}px, rgba(0,0,0,0) 210px, rgba(28,21,56,${0.3 * spot}) 620px)`,
                pointerEvents: "none",
              }}
            />
            {/* "no banner" ghost */}
            {ghost > 0.01 ? (
              <div
                style={{
                  position: "absolute",
                  left: 300,
                  top: 130,
                  width: 760,
                  height: 300,
                  borderRadius: 24,
                  border: `5px dashed ${C.red}`,
                  opacity: ghost * 0.9,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  scale: 0.96 + ghost * 0.04,
                }}
              >
                <div style={{ color: C.red, fontFamily: FONT_SANS, fontWeight: 700, fontSize: 70, letterSpacing: -2 }}>
                  no banner
                </div>
                <svg width="760" height="300" style={{ position: "absolute", inset: 0 }}>
                  <path d="M 40 40 L 720 260" stroke={C.red} strokeWidth="9" strokeLinecap="round" opacity="0.8" />
                </svg>
              </div>
            ) : null}
            {/* keyword callout */}
            {kw > 0.01 ? (
              <div style={{ position: "absolute", left: 880, top: 262, opacity: kw, translate: `0px ${(1 - kw) * 16}px` }}>
                <Tag text="KEYWORD" size={30} />
                <div
                  style={{
                    marginTop: 14,
                    fontFamily: FONT_SANS,
                    fontWeight: 500,
                    fontSize: 28,
                    color: C.ink,
                    background: "rgba(255,255,255,0.9)",
                    padding: "12px 22px",
                    borderRadius: 16,
                    width: 420,
                    lineHeight: 1.3,
                    boxShadow: "0 10px 24px rgba(28,21,56,0.12)",
                  }}
                >
                  a word that a business might care about
                </div>
                <svg width="120" height="130" style={{ position: "absolute", left: -110, top: 6 }}>
                  <path d="M 110 12 C 60 12, 20 40, 14 120" stroke={C.orange} strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray="2 11" />
                </svg>
              </div>
            ) : null}
            {/* "nothing is covered" */}
            {covered > 0.01 ? (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: 42,
                    top: 390,
                    width: 1090,
                    height: 150,
                    borderRadius: 20,
                    border: `5px solid ${C.green}`,
                    opacity: covered,
                    boxShadow: "0 0 0 8px rgba(15,157,107,0.12)",
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    left: 1080,
                    top: 360,
                    width: 74,
                    height: 74,
                    borderRadius: 37,
                    background: C.green,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    scale: mix(1.8, 1, covered),
                    opacity: covered,
                  }}
                >
                  <CheckIcon size={44} />
                </div>
              </>
            ) : null}
            <Pointer x={cx} y={cy} clickAt={E.dClick} opacity={cursorO} />
            <div style={{ position: "absolute", left: HOTEL.x, top: HOTEL.y }}>
              <Ring t0={E.cardOpen} size={420} dur={0.9} color={C.orange} width={7} />
              <Burst t0={E.cardOpen} count={10} radius={260} dur={1.0} />
            </div>
          </BrowserWindow>
        </div>
      </Camera>

      {/* reader's thought: a hotel */}
      {bubble > 0.001 ? (
        <>
          <div
            style={{
              position: "absolute",
              left: 70,
              top: 850,
              opacity: bubble,
              scale: bubble,
            }}
          >
            <div
              style={{
                width: 140,
                height: 140,
                borderRadius: 40,
                background: `linear-gradient(135deg, ${C.orangeLight}, ${C.orange})`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 14px 30px rgba(255,106,31,0.3)",
              }}
            >
              <PersonIcon size={80} />
            </div>
          </div>
          <div
            style={{
              position: "absolute",
              left: 230,
              top: 800,
              scale: bubble,
              opacity: bubble,
              transformOrigin: "0% 100%",
            }}
          >
            <div
              style={{
                padding: "20px 34px",
                borderRadius: 60,
                background: C.paper,
                boxShadow: "0 20px 44px rgba(28,21,56,0.16)",
                display: "flex",
                alignItems: "center",
                gap: 18,
                fontFamily: FONT_SANS,
                fontWeight: 600,
                fontSize: 34,
                color: C.ink,
              }}
            >
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 18,
                  background: "linear-gradient(135deg,#FF8C4A,#FF4F8B)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <BedIcon size={38} />
              </div>
              “A hotel…”
            </div>
          </div>
          <div style={{ position: "absolute", left: 200, top: 870, width: 22, height: 22, borderRadius: 11, background: C.paper, opacity: bubble }} />
          <div style={{ position: "absolute", left: 178, top: 900, width: 12, height: 12, borderRadius: 6, background: C.paper, opacity: bubble }} />
        </>
      ) : null}

      <Chapter text="WHAT THE READER SEES" t0={LINES.d1.t + 0.2} t1={E.dKeyword - 0.3} />
    </AbsoluteFill>
  );
};
