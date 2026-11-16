import { AbsoluteFill } from "remotion";
import { ease } from "../../explainer/anim";
import { C, FONT_MONO } from "../../explainer/theme";
import { Bg, Burst, Ring, Words, lineWords, mix, sprT, useT } from "../kit";
import { AdCard, Article2, BrowserWindow, Logo } from "../parts";
import { E, LINES } from "../tl";

export const Reveal: React.FC = () => {
  const t = useT();
  const hit = E.logoHit;
  const logoIn = sprT(t, hit - 0.05, { damping: 9, stiffness: 170, mass: 0.8 });
  const move = sprT(t, LINES.r2.t - 0.15, { damping: 18, stiffness: 90 });
  const lblIn = ease(t, hit + 0.8, hit + 1.4);
  const win = sprT(t, LINES.r2.t - 0.1, { damping: 17, stiffness: 80 });
  // r3: scan -> highlights -> card on the drop
  const scanA = E.rAbout - 0.1;
  const scanT = ease(t, scanA, scanA + 2.3);
  const beam = scanT * 640 - 100;
  const crete = ease(t, scanA + 0.7, scanA + 1.1);
  const ferry = ease(t, scanA + 1.3, scanA + 1.7);
  const hotel = ease(t, scanA + 1.9, scanA + 2.3);
  const cardP = sprT(t, E.cardHit, { damping: 11, stiffness: 180 });
  // one soft push on the drop that settles exactly to 1 (no ringing)
  const punch = t > E.cardHit && t < E.cardHit + 0.7 ? 0.022 * Math.pow(1 - (t - E.cardHit) / 0.7, 3) : 0;
  const logoX = mix(960 - 450, 110, move);
  const logoY = mix(330, 160, move);
  const logoW = mix(900, 640, move);
  return (
    <AbsoluteFill>
      <Bg mode="warm" />
      <div style={{ position: "absolute", inset: 0 }}>
        <div style={{ position: "absolute", inset: 0, scale: 1 + punch }}>
          {/* logo hit */}
          <div style={{ position: "absolute", left: 960, top: 380 }}>
            <Ring t0={hit} size={2100} dur={1.1} color={C.orange} width={16} />
            <Ring t0={hit + 0.1} size={1500} dur={1.0} color={C.violet} width={8} />
            <Burst t0={hit} count={18} radius={760} />
          </div>
          <div
            style={{
              position: "absolute",
              left: logoX,
              top: logoY,
              scale: mix(0.45, 1, logoIn),
              rotate: `${(1 - logoIn) * -6}deg`,
              opacity: Math.min(1, logoIn * 2.5),
              transformOrigin: "0% 0%",
              filter: "drop-shadow(0 24px 40px rgba(28,21,56,0.25))",
            }}
          >
            <Logo width={logoW} />
          </div>
          <div
            style={{
              position: "absolute",
              left: mix(960 - 296, 118, move),
              top: mix(640, 410, move),
              fontFamily: FONT_MONO,
              fontWeight: 600,
              fontSize: 28,
              letterSpacing: 6,
              color: C.orangeDeep,
              opacity: lblIn,
              translate: `0px ${(1 - lblIn) * 16}px`,
            }}
          >
            ADVERTISING WITHIN CONTENT
          </div>

          {/* tagline in kinetic type */}
          <div style={{ position: "absolute", left: 110, top: 500 }}>
            <Words
              words={lineWords("r2", ["inside", "text", "itself"])}
              size={74}
              align="left"
              width={760}
              color={C.ink}
              gap={0.22}
            />
          </div>

          {/* article window */}
          <div
            style={{
              position: "absolute",
              left: 930,
              top: 255,
              opacity: win,
              translate: `${(1 - win) * 500}px 0px`,
            }}
          >
            <BrowserWindow width={900} height={570}>
              <Article2
                fontSize={34}
                heroH={150}
                pad={40}
                t0={LINES.r2.t}
                crete={crete}
                ferry={ferry}
                hotel={hotel}
                beatHotel={cardP > 0.1}
                hotelOverlay={<AdCard p={cardP} width={500} shift={-130} scale={0.8} />}
              />
              {scanT > 0 && scanT < 1 ? (
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: beam,
                    height: 110,
                    background:
                      "linear-gradient(180deg, rgba(141,120,246,0) 0%, rgba(141,120,246,0.28) 80%, rgba(141,120,246,0.6) 100%)",
                    borderBottom: `4px solid ${C.violet}`,
                  }}
                />
              ) : null}
              <div style={{ position: "absolute", left: 640, top: 330 }}>
                <Ring t0={E.cardHit} size={420} dur={0.8} color={C.orange} width={8} />
              </div>
            </BrowserWindow>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
