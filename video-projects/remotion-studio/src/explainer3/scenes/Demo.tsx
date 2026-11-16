import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C } from "../../explainer/theme";
import { Bg, Camera, clamp01, mix, sprT, useT } from "../kit";
import { AdCard, Article2, BrowserWindow, Pointer, Tag } from "../parts";
import { E, SC } from "../tl";

const WIN = { left: 280, top: 215, w: 1360, h: 590 };
const CHROME = 56;
// the word "hotel" in window-content coordinates: centre and right edge of the word
const HOTEL = { x: 757, y: 412, right: 802 };
const HOTEL_SCREEN = { x: WIN.left + HOTEL.x, y: WIN.top + CHROME + HOTEL.y };

export const Demo: React.FC = () => {
  const t = useT();
  const t0 = SC.demo.start;
  const win = sprT(t, t0 + 0.05, { damping: 17 });
  const glow = ease(t, E.dGlow - 0.35, E.dGlow + 0.35);
  const cardP = sprT(t, E.cardOpen, { damping: 12 });
  // KEYWORD tag sits to the right of the word on the same line (free space after the comma)
  const kw = ease(t, E.dKeyword - 0.1, E.dKeyword + 0.4) * (1 - ease(t, E.dTap - 0.3, E.dTap + 0.1));

  // cursor glides in from the lower right and clicks the word
  const cA = E.dTap - 0.75;
  const cp = ease(t, cA, E.dClick - 0.12);
  const cx = mix(1260, HOTEL.x + 4, cp);
  const cy = mix(560, HOTEL.y + 14, cp) - Math.sin(cp * Math.PI) * 50;
  const cursorO = ease(t, cA - 0.05, cA + 0.2) * (1 - ease(t, E.dClick + 1.6, E.dClick + 2.0));

  const push = { x: 960 - HOTEL_SCREEN.x - 20, y: 560 - HOTEL_SCREEN.y };
  return (
    <AbsoluteFill>
      <Bg mode="light" />
      <Camera
        origin={`${HOTEL_SCREEN.x}px ${HOTEL_SCREEN.y}px`}
        keys={[
          { t: t0, s: 1.0 },
          { t: E.cardOpen + 0.2, s: 1.0 },
          { t: E.cardOpen + 1.3, s: 1.26, ...push },
          { t: E.dCovered - 0.6, s: 1.26, ...push },
          { t: E.dCovered + 0.4, s: 1.0, x: 0, y: 0 },
        ]}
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
              hotelOverlay={<AdCard p={cardP} width={640} shift={-20} />}
            />
            {kw > 0.01 ? (
              <div
                style={{
                  position: "absolute",
                  left: HOTEL.right + 36,
                  top: HOTEL.y - 22,
                  display: "flex",
                  alignItems: "center",
                  opacity: kw,
                  translate: `${(1 - kw) * -10}px 0px`,
                }}
              >
                <div style={{ width: 44, height: 3, background: C.orange, borderRadius: 2 }} />
                <Tag text="KEYWORD" size={24} style={{ marginLeft: 8 }} />
              </div>
            ) : null}
            <Pointer x={cx} y={cy} clickAt={E.dClick} opacity={cursorO} />
          </BrowserWindow>
        </div>
      </Camera>
    </AbsoluteFill>
  );
};
